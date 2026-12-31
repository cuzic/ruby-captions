// Where the second subtitle comes from: the tracks main.ts finds in Netflix's manifest, the CDN, or #rc-demo.
import {glossPack, type Second, type Settings} from './settings';
import {parseVtt, repeatCues, type Cue} from './vtt';
import {parseTtml} from './ttml';
import {hlsSegments, joinCues} from './hls';
import type {Fmt} from './main';
import {SITES} from './sites';

export interface Track { lang: string; label: string; cc: boolean; forced: boolean; none: boolean; fmt: Fmt; urls: string[] }
const FMTS: readonly Fmt[] = ['vtt', 'ttml', 'hls', 'dash'];
const cdn = (u: string) => SITES.some(s => s.cdn.test(u));
const usable = (t: Track) => !t.forced && !t.none && t.fmt !== 'dash' && t.urls.length > 0; // shortcut: no DASH until its reader comes
// A track's cues. HLS: its urls are the rendition's playlist, whose segments are read as one subtitle
async function read(t: Track): Promise<Cue[]> {
  const text = await fetchFirst(t.urls);
  if (t.fmt === 'ttml') return parseTtml(text);
  if (t.fmt !== 'hls') return parseVtt(text);
  return joinCues(await Promise.all(hlsSegments(text, t.urls[0]!).filter(cdn).map(u => fetchFirst([u]))));
}

export const tracksByMovie = new Map<string, Track[]>();
let loadedFor: string | null = null, jaFor: string | null = null, gen = 0;
export let failed = false; // every CDN URL of the current pick failed; shown in the popup

// A new movie or another pick: answers still on their way are dropped.
export function reset() { loadedFor = null; jaFor = null; gen++; failed = false; }

// The page can post anything to the content script: keep only well-typed fields and CDN URLs.
export const cleanTracks = (raw: unknown[]): Track[] => raw.filter((t): t is Record<string, unknown> => !!t && typeof t === 'object').map(t => ({
  lang: String(t.lang || ''), label: String(t.label || ''), cc: !!t.cc, forced: !!t.forced, none: !!t.none,
  fmt: FMTS.find(f => f === t.fmt) ?? 'vtt',
  urls: Array.isArray(t.urls) ? t.urls.filter((u): u is string => typeof u === 'string' && cdn(u)) : [],
}));

// What the popup lists: one entry per language and cc.
export function popupTracks(movieId: string | null) {
  const seen = new Set<string>();
  return (tracksByMovie.get(movieId ?? '') || []).filter(usable)
    .filter(t => { const k = t.lang + (t.cc ? ':cc' : ''); return !seen.has(k) && !!seen.add(k); })
    .map(t => ({lang: t.lang, cc: t.cc, label: t.label}));
}

// The chosen second subtitle; null when there is none yet (a later manifest may bring it), it is loaded already, or it is stale.
export async function loadSecond(movieId: string, want: Second | null, demo: boolean): Promise<Cue[] | null> {
  if (loadedFor === movieId) return null;
  if (demo) return loadDemo(movieId);
  const pick = want && (tracksByMovie.get(movieId) || []).find(t => t.lang === want.lang && t.cc === want.cc && usable(t));
  if (!pick) return null;
  loadedFor = movieId;
  const myGen = gen;
  try {
    const cues = await read(pick);
    if (myGen !== gen) return null;
    failed = false;
    console.debug('ruby-captions: second subtitle', pick.lang, pick.label, cues.length, 'cues');
    return cues;
  } catch { if (myGen === gen) { loadedFor = null; failed = true; } return null; }
}

// Netflix's Japanese subtitle, read without Netflix showing it: under each line below the video (settings.below 'pair'), and what the hanja of a Korean
// second subtitle are checked against (settings.koHanja, only once the pack is there: hanjaPack), and what picks the sense of a meaning (settings.gloss).
// Not with #rc-demo. A title without one: null, no hanja, and the first sense of each meaning.
const wantsJa = (s: Settings, hanjaPack: boolean) => s.below === 'pair' || hanjaPack && s.koHanja && /^ko\b/.test(s.second?.lang ?? '') || s.gloss && !!glossPack(s.second);
export async function loadJa(movieId: string | null, s: Settings, demo: boolean, hanjaPack: boolean): Promise<Cue[] | null> {
  if (!wantsJa(s, hanjaPack) || demo || !movieId || jaFor === movieId) return null;
  const ja = (tracksByMovie.get(movieId) || []).filter(t => /^ja\b/.test(t.lang) && usable(t)).sort((a, b) => Number(a.cc) - Number(b.cc))[0];
  if (!ja) return null; // a later manifest may bring it
  jaFor = movieId;
  const myGen = gen;
  try {
    const cues = await read(ja);
    return myGen === gen ? cues : null;
  } catch { if (myGen === gen) jaFor = null; return null; }
}

// The first CDN URL that answers; throws when none does.
async function fetchFirst(urls: string[]) {
  for (const url of urls) {
    try {
      const res = await fetch(url, {credentials: 'omit'});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      console.debug('ruby-captions: subtitle fetch failed, trying next CDN', err);
    }
  }
  throw new Error('no CDN answered');
}

// #rc-demo: the bundled English test subtitle instead of Netflix's, looped over 4 hours
async function loadDemo(movieId: string) {
  loadedFor = movieId;
  const myGen = gen;
  try {
    const text = await (await fetch(chrome.runtime.getURL('demo.vtt'))).text();
    return myGen === gen ? repeatCues(parseVtt(text), 40, 4 * 3600) : null;
  } catch (err) { console.debug('ruby-captions: demo subtitle', err); if (myGen === gen) loadedFor = null; return null; }
}
