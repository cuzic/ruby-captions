// What the content script's parts (content.ts, gestures.ts) ask of the player: seeking and the OSD.
import {FROM_ISO, type PlayPost, type SeekPost} from './messages';
import {DISNEY, here, NETFLIX, titleIn} from './sites';

// Netflix seeks through its own player API (setting currentTime breaks playback): main.ts does it in the page
export function seek(to: {toMs: number} | {deltaMs: number}) {
  window.postMessage({source: FROM_ISO, type: 'seek', ...to} satisfies SeekPost, location.origin);
}

export const play = (type: PlayPost['type']) => window.postMessage({source: FROM_ISO, type} satisfies PlayPost, location.origin);

// The line before / after the current one: content.ts knows the lines
let lineHook: ((d: number) => void) | null = null;
export const setLineStep = (f: (d: number) => void) => { lineHook = f; };
export const lineStep = (d: number) => lineHook?.(d);

// The episode before / after this one (across seasons), from Netflix's own metadata; a full page load, as Netflix's own button does
export async function episode(d: number) {
  const btn = d > 0 ? here().next : here().prev;
  if (here() === DISNEY && d > 0) { play('next'); return; }
  if (here() !== NETFLIX) { // a site whose list we do not read: its own button to the next (or previous) one
    const b = btn && document.querySelector<HTMLElement>(btn);
    if (b) b.click(); else osd(d > 0 ? '次のエピソードはありません' : '前のエピソードへは移れません');
    return;
  }
  const id = titleIn(here(), location.pathname);
  if (!id) return;
  try {
    const r = await fetch(`/nq/website/memberapi/release/metadata?movieid=${id}`, {credentials: 'include'});
    const v = (await r.json()).video;
    const eps: string[] = (v.seasons ?? []).flatMap((s: any) => s.episodes ?? []).map((e: any) => String(e.episodeId ?? e.id));
    const to = eps[eps.indexOf(String(v.currentEpisode ?? id)) + d];
    if (eps.length && to && eps.includes(String(v.currentEpisode ?? id))) location.assign(`/watch/${to}`);
    else osd(d > 0 ? '次のエピソードはありません' : '前のエピソードはありません');
  } catch (e) { console.debug('ruby-captions: episode', e); osd('エピソードの一覧を取れませんでした'); }
}

// What a tap (settings tapL ... dblR) or a media key does
export function act(a: string) {
  if (a === 'toggle') play('toggle');
  else if (a === 'back' || a === 'fwd') { seek({deltaMs: a === 'back' ? -10000 : 10000}); osd(a === 'back' ? '−10 秒' : '+10 秒'); }
  else if (a === 'prevLine' || a === 'nextLine') lineStep(a === 'prevLine' ? -1 : 1);
  else if (a === 'prevEp' || a === 'nextEp') { osd(a === 'prevEp' ? '前のエピソード' : '次のエピソード'); episode(a === 'prevEp' ? -1 : 1); }
}

// Media keys: a headset's buttons, the lock screen and notification controls (where the browser shows them).
// Set again on each play: Netflix may set its own handlers, and the last one set wins.
const setKeys = () => {
  const h: [MediaSessionAction, () => void][] = [['play', () => play('play')], ['pause', () => play('pause')],
    // on a watch (settings.watch) its previous / next step through the lines (hear one again), not the episodes
    ['previoustrack', () => act(ours ? 'prevLine' : 'prevEp')], ['nexttrack', () => act(ours ? 'nextLine' : 'nextEp')], ['seekbackward', () => act('back')], ['seekforward', () => act('fwd')]];
  for (const [k, f] of h) try { navigator.mediaSession.setActionHandler(k, f); } catch { /* an action this browser does not know */ }
};
export function mediaKeys() {
  if ('mediaSession' in navigator) document.addEventListener('playing', setKeys, true);
}

// The line now as the page's media title (settings.watch): the phone's media controls, and a watch's music controls (Garmin's through
// Garmin Connect) show it, a long line cut in up to three across the title, artist and album (three rows on the watch). No kana, and a
// black artwork: without one Chrome shows the site's icon, which a watch's small screen gave most of itself to. The page's own metadata
// comes back when it is turned off.
let own: MediaMetadata | null | undefined, ours: MediaMetadata | null = null;
export function nowPlaying(box: HTMLElement | null, on: boolean) {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  if (ms.metadata !== ours) own = ms.metadata; // the page set its own since
  if (!on || !box) { if (ours && ms.metadata === ours) ms.metadata = own ?? null; ours = null; return; }
  const line = [...box.children].map(text).join(' ').replace(/\s+/g, ' ').trim();
  if (!line) return; // between lines: the last one stays
  const [title, artist = '', album = ''] = rows(line, Math.min(3, Math.ceil(line.length / 16)));
  ms.metadata = ours = new MediaMetadata({title, artist, album, artwork: [{src: black(), sizes: '96x96', type: 'image/png'}]});
  setKeys(); // Netflix takes previous / next away just after it starts playing: on a watch they are the lines'
}
let blackUrl = '';
const black = () => blackUrl ||= (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 96, 96);
  return c.toDataURL('image/png');
})();
// A line cut at spaces in n rows of about the same length (a word longer than a row stays whole); no spaces (Japanese): by characters
export function rows(line: string, n: number): string[] {
  if (n <= 1) return [line];
  const spaced = line.includes(' '), parts = spaced ? line.split(' ') : [...line], out: string[] = [], per = line.length / n;
  let cur = '';
  for (const p of parts) {
    const next = cur ? cur + (spaced ? ' ' : '') + p : p;
    if (cur && next.length > per && out.length < n - 1) { out.push(cur); cur = p; } else cur = next;
  }
  return [...out, cur];
}
// A line's words: not their kana, the meanings under them, nor the ナ・ウ cue
const text = (n: Node): string => !(n instanceof Element) ? n.textContent ?? '' : n.matches('rt, .gl') ? '' : [...n.childNodes].map(text).join('');

// The short text over the video (speed, levels); content.ts shows it once its overlay is up.
let show: ((text: string) => void) | null = null;
export const setOsd = (f: (text: string) => void) => { show = f; };
export const osd = (text: string) => show?.(text);
