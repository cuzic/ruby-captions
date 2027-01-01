// Content script (ISOLATED world): playback speed keys and the second subtitle overlay. The state and what drives it.
import {FROM_MAIN, TRACKS, type TracksReply} from './messages';
import {attach, showLines, showOsd, styleBox, type Ui} from './overlay';
import {initPanel, showSpd, syncPanel} from './panel';
import {mediaKeys, nowPlaying, seek, setLineStep, setOsd} from './player';
import * as Settings from './settings';
import * as Source from './source';
import * as Kana from './kana';
import {isReady, type PackStates} from './packs/store';
import {EN, langFor} from './langs';
import type {KanaCtx} from './render';
import {initTranscript, renderTranscript} from './transcript';
import {activeCues, type Cue} from './vtt';
import {textsOf} from './wanted';
import {here, titleIn, videoOf} from './sites';
import {AdGap} from './ads';

let settings = Settings.DEFAULTS;
let movieId: string | null = null, video: HTMLVideoElement | null = null, rateVideo: HTMLVideoElement | null = null; // rateVideo: element the default rate was set on
let cues: Cue[] = [], jaCues: Cue[] = []; // jaCues: Netflix's Japanese subtitle (settings.below 'pair', settings.koHanja, settings.gloss)
let ui: Ui | null = null, visible = true;
let hanjaPack = false, packs: PackStates | undefined; // the language pack ko-hanja can be read; the state of all (lib/packs/)
let ads = new AdGap(), span = 0; // the ads stitched into the video before now, the title's seconds (Prime)
let gap = 0; // Disney+: its <video>'s time less the title's (main.ts measures it)
let lastTracks: string | null = null; // the title of the last track list: the id of a site's play page that has none in its path
let shown: string | null = null, trKey: number | null = null; // what the overlay and the transcript last drew; null: redraw
const site = here();
const demo = location.hash.includes('rc-demo'); // read at load: Netflix rewrites the URL later
// the second subtitle's language with kana on (see langs.ts); the demo uses English
const kanaCtx = (): KanaCtx => {
  const l = settings.kana === 'off' ? null : langFor(settings.second?.lang) ?? (demo ? EN : null);
  return l && (l.on?.(settings) ?? true) ? l : null;
};

// How far the video's time is ahead of the subtitles': the setting, the ads stitched in before now, and a site's own gap
const shift = () => settings.offsetMs / 1000 + (site.ads && video ? ads.get(video.duration, span) : 0) + gap;

// Something the overlay or the transcript shows has changed: both redraw on the next frame.
function invalidate() { shown = null; trKey = null; }

export function install() {
  Settings.load().then(apply, e => console.debug('ruby-captions: settings', e));
  const onPacks = (p: unknown) => {
    packs = p as PackStates | undefined;
    ensureGloss(); // the meanings may be readable now, or gone
    if (hanjaPack === (hanjaPack = isReady('ko-hanja', p as PackStates | undefined))) return; // progress only (the panel shows it itself)
    loadJa(); ensureHanja(); invalidate(); // its Japanese subtitle is wanted now, or its hanja are gone
  };
  chrome.storage.local.get('packs').then(g => onPacks(g.packs), e => console.debug('ruby-captions: packs', e));
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch.settings) apply(Settings.clean(ch.settings.newValue));
    if (area === 'local' && ch.packs) onPacks(ch.packs.newValue); // the hanja pack may be ready now (and its Japanese subtitle wanted)
  });

  // Popup asks for the current movie's languages; only what the popup needs leaves this script.
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.type !== TRACKS) return;
    sendResponse(tracks()); // Chrome ignores a returned Promise here
  });

  window.addEventListener('message', e => {
    const d = e.data;
    if (e.source !== window || !d || d.source !== FROM_MAIN) return;
    if (d.type === 'gap' && Number.isFinite(d.gap)) { gap = d.gap; return; }
    if (d.type !== 'tracks' || !Array.isArray(d.tracks)) return;
    Source.tracksByMovie.set(lastTracks = String(d.movieId), Source.cleanTracks(d.tracks));
    span = Number(d.span) || 0; // the title of the last track list is the one playing (titleIn ''), as for its id
    if (String(d.movieId) === movieId) load();
  });

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || !movieId || !video) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    let rate;
    if (e.key === '[') rate = video.playbackRate - 0.1;
    else if (e.key === ']') rate = video.playbackRate + 0.1;
    else if (e.key === 'r' || e.key === 'R') rate = 1;
    else if (e.key === 'v' || e.key === 'V') { toggleVisible(); osd(visible ? '2 本目の字幕: 表示' : '2 本目の字幕: 非表示'); }
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (rate !== undefined) video.playbackRate = Math.min(3, Math.max(0.25, Math.round(rate * 10) / 10));
  }, true);

  for (const t of ['pointerdown', 'mousemove'])
    window.addEventListener(t, e => {
      if (!movieId || !ui || !ui.host.parentNode || !ui.host.parentNode.contains(e.target as Node)) return;
      if (t === 'pointerdown' && e.target !== ui.host) ui.panel.classList.remove('on'); // a touch outside our panel closes it
      spdOn();
    }, true);

  setOsd(osd); // gestures.ts shows its levels here too
  // a tap or a key for the line before / after: back goes to the start of this line first, unless it just began
  setLineStep(d => {
    if (!video || !cues.length) return;
    const t = video.currentTime - shift(), i = cues.findLastIndex(c => c.start <= t);
    const to = cues[d > 0 ? i + 1 : i >= 0 && t - cues[i]!.start > 1 ? i : i - 1];
    if (to) seek({toMs: Math.round((to.start + shift()) * 1000)});
  });
  mediaKeys();
  requestAnimationFrame(tick);
}

function apply(s: Settings.Settings) {
  const old = settings.second;
  settings = s;
  if (ui) styleBox(ui, s);
  if (!s.watch) nowPlaying(null, false); // the page's own title back
  invalidate(); // kana mode or cue may have changed
  ensureDict();
  syncSpeed();
  if (JSON.stringify(old) !== JSON.stringify(s.second)) { reset(); if (movieId) load(); }
  loadJa();
}

function tick() {
  requestAnimationFrame(tick);
  const p = titleIn(site, location.pathname), id = p === '' ? lastTracks : p;
  if (id !== movieId) { movieId = id; video = null; ads = new AdGap(); reset(); if (id) load(); }
  if (!id) return;
  if (!ui || !ui.host.isConnected) attachUi();
  if (!video || !video.isConnected) findVideo();
  if (!video || !ui) return;
  // a new movie or a replaced <video> starts at 1.0, so set the default rate again
  if (rateVideo !== video && video.readyState >= 1) { rateVideo = video; video.playbackRate = settings.defaultRate; }
  if (site.ads) ads.see(document.querySelector(`${site.player} ${site.ads}`)?.getAttribute('aria-valuetext') ?? '', video.currentTime, video.duration);
  const t = video.currentTime - shift();
  const now = visible ? activeCues(cues, t) : [];
  const key = now.map(c => c.start).join();
  if (key !== shown) { shown = key; trKey = null; showLines(ui, now, settings, kanaCtx()); nowPlaying(ui.box, settings.watch); }
  if (settings.transcript && cues.length) {
    const i = Math.max(0, cues.findLastIndex(c => c.start <= t));
    if (i !== trKey) { trKey = i; renderTranscript(ui.tr, cues, i, now, jaCues, settings, kanaCtx()); }
  } else if (ui.tr.childElementCount) ui.tr.replaceChildren();
}

function attachUi() {
  const player = document.querySelector(site.player);
  if (!player) return;
  ui = attach(player);
  initPanel(ui, {settings: () => settings, setRate, toggleVisible, change, sync: syncSpeed, tracks, reload: () => location.reload()});
  initTranscript(ui.tr, () => trKey, i => {
    const c = cues[i];
    if (c) seek({toMs: Math.round((c.start + shift()) * 1000)});
  });
  styleBox(ui, settings);
  invalidate();
}

function findVideo() {
  video = videoOf(site);
  if (video) video.addEventListener('ratechange', onRate); // same function: re-adding is a no-op
}

function onRate(e: Event) { osd(`${(e.target as HTMLVideoElement).playbackRate}×`); syncSpeed(); }
function tracks(): TracksReply { return {movieId, tracks: Source.popupTracks(movieId), failed: Source.failed, listed: Source.tracksByMovie.has(movieId ?? '')}; }
function osd(text: string) { if (ui) showOsd(ui, text); }
function toggleVisible() { visible = !visible; invalidate(); syncSpeed(); }
// saved like the popup does; storage.onChanged then applies it here and in gestures.ts
function change(part: Partial<Settings.Settings>) { Settings.save({...settings, ...part}).catch(e => console.debug('ruby-captions: save', e)); }
function setRate(r: number) { if (video) video.playbackRate = Math.min(3, Math.max(0.25, Math.round(r * 100) / 100)); }
function syncSpeed() { if (ui) syncPanel(ui, settings, video ? video.playbackRate : 1, visible); }
function spdOn() { if (ui) showSpd(ui.spd, ui.panel, settings, syncSpeed); }

function ensureDict() { kanaCtx()?.ensure?.(invalidate, textsOf(cues)); ensureHanja(); ensureGloss(); }
// a second subtitle with settings.gloss and its language's pack: the meanings of its hard words, with kana off too. The pack deleted: none.
function ensureGloss() {
  const id = Settings.glossPack(settings.second), on = settings.gloss && !!id && isReady(id, packs);
  if (!on && Kana.gloss) invalidate();
  Kana.ensureGloss(invalidate, Settings.glossLang(settings.second), on ? cues : [], jaCues);
}
// a Korean second subtitle with settings.koHanja and the pack: its hanja, once the Japanese subtitle is in too (none for a title without one);
// with kana off too (render.ts shows them without the kana). The pack deleted: the Hangul again.
function ensureHanja() { Kana.ensureKoHanja(invalidate, settings.koHanja && hanjaPack && langFor(settings.second?.lang)?.code === 'ko' ? cues : [], jaCues); }

function reset() { Source.reset(); cues = []; jaCues = []; invalidate(); }

async function load() {
  loadJa();
  if (!movieId) return;
  const c = await Source.loadSecond(movieId, settings.second, demo);
  if (c) { cues = c; ensureDict(); invalidate(); }
}

function loadJa() { Source.loadJa(movieId, settings, demo, hanjaPack).then(c => { if (c) { jaCues = c; ensureHanja(); ensureGloss(); invalidate(); } }); }
