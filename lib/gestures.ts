// Content script (ISOLATED world): MX Player style touch gestures on the Netflix player. Touch only; mouse is untouched.
//   left half, vertical swipe: brightness   right half, vertical swipe: volume
//   horizontal swipe: seek (up to ±90 s across the width)   tap / double tap on the left, middle, right third: settings tapL ... dblR
//   long press: 2× while held   two fingers: pinch to zoom the video, move together to pan it (zoomed)
// Inside Saya (Android shell) brightness and volume are the device's, through the Saya bridge; elsewhere they are the
// video's own (a CSS filter and video.volume).
// Also, inside Saya: the screen stays on while a video plays (Saya's display.keepOn; desktop Chrome does this itself).
import {SAYA, type SayaReply, type SayaRequest} from './messages';
import {act, osd, seek} from './player';
import * as Settings from './settings';
import {here, titleIn, videoOf} from './sites';
import {NONE, pinchMove, pinchStart, type Pinch, type Zoom} from './zoom';

type Level = 'brightness' | 'volume';
interface Gesture {
  id: number; x: number; y: number; r: DOMRect; kind: Level | 'seek' | 'fast' | null; start: number | null; target: EventTarget;
  timer: number; rate: number; delta: number;
}

const MOVE = 24, LONG_MS = 500, DOUBLE_MS = 300, SEEK_SPAN_S = 90;
let saya: false | null | {saya?: boolean; caps?: string[]} = null; // null: not asked yet; false: plain Chrome; object: the bridge's hello result
let g: Gesture | null = null; // the gesture in progress
let lastTap: {t: number; zone: 'L' | 'C' | 'R'; target: EventTarget; x: number; y: number} | null = null, tapTimer = 0, swallowClick = false;
let cssBrightness = 1, sent = 0;
const pts = new Map<number, {x: number; y: number}>(); // the touches down on the player
let pinch: Pinch | null = null, zoom: Zoom = NONE, zoomed: Element | null = null; // zoomed: the video-canvas the zoom is on
// Netflix centers the <video> with its own transform, so the zoom goes on the boxes around it, through a variable on video-canvas
const zoomCss = Object.assign(document.createElement('style'), {
  textContent: `${here().zoom}{transform:var(--rc-zoom,none)!important;transform-origin:0 0!important}`});
const known: Partial<Record<Level, number>> = {}; // last level read or set, per kind: a swipe starts from it
let enabled = true, taps: Settings.Settings = Settings.DEFAULTS;
const use = (s: Settings.Settings) => { enabled = s.gestures; taps = s; };
Settings.load().then(use, () => {});
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.settings) use(Settings.clean(ch.settings.newValue)); });
const player = () => document.querySelector<HTMLElement>(here().player);
const video = () => videoOf(here());
const pct = (v: number) => `${Math.round(v * 100)}%`;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

const bridge = (op: SayaRequest['op'], args?: object): Promise<unknown> => chrome.runtime.sendMessage({type: SAYA, op, args} satisfies SayaRequest)
  .then((r: SayaReply | undefined) => (r && r.ok ? r.result : Promise.reject(new Error(r ? r.error : 'no answer'))));
bridge('saya.hello').then(r => { const h = r as {saya?: boolean; caps?: string[]} | null; saya = h && h.saya ? h : false; keepOn(); }, () => { saya = false; });
const can = (cap: string) => !!saya && Array.isArray(saya.caps) && saya.caps.includes(cap);

let screenOn = false;
function keepOn() { // the screen stays on while any video plays, and may dim again once it stops
  // any <video> in the page, not only the player's: on a /browse → /watch move Netflix may start it before the player box is up
  const want = document.visibilityState === 'visible' && [...document.querySelectorAll('video')].some(v => !v.paused && !v.ended);
  if (want === screenOn || !can('display.keepOn')) return;
  screenOn = want;
  bridge('display.keepOn', {value: want}).catch(e => { screenOn = !want; console.debug('ruby-captions: bridge display.keepOn', e); }); // retried on the next event
}
// timeupdate too: a few times a second while playing, so a missed or early 'playing' is made up within a moment (cheap: no change, no call)
for (const t of ['playing', 'timeupdate', 'pause', 'ended', 'emptied']) document.addEventListener(t, keepOn, true); // media events do not bubble: capture
document.addEventListener('visibilitychange', keepOn);
window.addEventListener('pagehide', () => { if (screenOn) { screenOn = false; bridge('display.keepOn', {value: false}).catch(() => {}); } });

// brightness / volume: read the start value, then set start + delta while the finger moves
const LEVELS: Record<Level, {label: string; get: () => Promise<number>; set: (v: number) => void}> = {
  brightness: {
    label: '明るさ',
    get: () => (can('display.brightness') ? bridge('display.brightness').then(Number) : Promise.resolve(cssBrightness / 1.5)),
    set: (v: number) => {
      if (can('display.brightness')) return throttled('display.brightness', v);
      cssBrightness = Math.max(0.1, v * 1.5); // 0.1..1.5: brighter than the source too; never fully black
      const el = video();
      if (el) el.style.filter = Math.abs(cssBrightness - 1) < 0.02 ? '' : `brightness(${cssBrightness})`;
    },
  },
  volume: {
    label: '音量',
    get: () => (can('audio.volume') ? bridge('audio.volume').then(Number) : Promise.resolve(video()?.volume ?? 1)),
    set: (v: number) => {
      if (can('audio.volume')) return throttled('audio.volume', v);
      const el = video();
      if (el) { el.volume = v; el.muted = v === 0; }
    },
  },
};
let pending: {op: SayaRequest['op']; value: number} | null = null;
function throttled(op: SayaRequest['op'], value: number) { // at most one bridge call per 80 ms, the last value always goes out
  pending = {op, value};
  if (Date.now() - sent < 80) { setTimeout(flush, 80); return; }
  flush();
}
function flush() {
  if (!pending) return;
  const {op, value} = pending;
  pending = null;
  sent = Date.now();
  bridge(op, {value}).catch(e => console.debug('ruby-captions: bridge', op, e));
}

const seekBy = (s: number) => seek({deltaMs: Math.round(s * 1000)});
const fmt = (s: number) => `${s < 0 ? '−' : '+'}${Math.abs(Math.round(s))} 秒`;

// our speed button and panel live in the overlay host: touches there are not gestures
const inPlayer = (e: PointerEvent) => e.pointerType === 'touch' && titleIn(here(), location.pathname) !== null && !!player()?.contains(e.target as Node) && !(e.target as Element).closest?.('[data-ruby-captions]');

// the one around what the zoom transforms: the variable reaches only its descendants (canvas may name boxes beside it too)
const canvas = () => [...document.querySelectorAll<HTMLElement>(here().canvas)].find(c => c.querySelector(here().zoom)) ?? null;
const two = () => [...pts.values()] as [{x: number; y: number}, {x: number; y: number}];
function setZoom(z: Zoom) {
  zoom = z;
  if (!zoomCss.isConnected) document.head.append(zoomCss);
  const c = canvas();
  c?.style.setProperty('--rc-zoom', z === NONE ? 'none' : `translate(${z.x}px,${z.y}px) scale(${z.s})`);
  c?.toggleAttribute('data-rc-zoomed', z !== NONE); // with the side column, the zoomed video gets the whole screen, under the column too
}

window.addEventListener('pointerdown', e => {
  if (!enabled || !inPlayer(e)) return;
  pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pts.size === 2) { // a second finger: whatever the first one started becomes a pinch
    if (g) {
      clearTimeout(g.timer);
      if (g.kind === 'fast') { const v = video(); if (v) v.playbackRate = g.rate; }
      g = null;
    }
    const c = canvas();
    if (!c) return;
    if (zoomed !== c) { zoomed = c; zoom = NONE; } // a new video: the old zoom went with the old element
    pinch = pinchStart(zoom, c.getBoundingClientRect(), ...two());
    swallowClick = true;
    return;
  }
  if (g || pts.size > 2) return;
  swallowClick = false;
  player()!.style.touchAction = 'none'; // keep Chrome from turning the swipe into a scroll or a pinch
  const r = player()!.getBoundingClientRect();
  g = {id: e.pointerId, x: e.clientX, y: e.clientY, r, kind: null, start: null, target: e.target!, timer: 0, rate: 1, delta: 0};
  // read both levels now: the first bridge call wakes two service workers and can outlast a quick swipe
  for (const k of ['brightness', 'volume'] as const) LEVELS[k].get().then(v => { if (Number.isFinite(v)) known[k] = clamp(v); }, () => {});
  g.timer = window.setTimeout(() => {
    const v = video();
    if (!g || g.kind || !v) return;
    g.kind = 'fast';
    g.rate = v.playbackRate;
    v.playbackRate = 2;
    osd('2× 押している間');
  }, LONG_MS);
}, true);

window.addEventListener('pointermove', e => {
  if (pts.has(e.pointerId)) pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pinch && pts.size === 2) {
    e.preventDefault();
    const c = canvas();
    if (c) { setZoom(pinchMove(pinch, c.getBoundingClientRect(), ...two())); osd(zoom === NONE ? '拡大なし' : `拡大 ${Math.round(zoom.s * 100)}%`); }
    return;
  }
  if (!g || e.pointerId !== g.id) return;
  const dx = e.clientX - g.x, dy = e.clientY - g.y;
  if (!g.kind) {
    if (Math.hypot(dx, dy) > 8) clearTimeout(g.timer); // a slow swipe is not a long press
    if (Math.hypot(dx, dy) < MOVE) return;
    if (Math.abs(dy) > Math.abs(dx)) {
      g.kind = g.x < g.r.left + g.r.width / 2 ? 'brightness' : 'volume';
      g.start = known[g.kind] ?? null;
      if (g.start === null) { const kind = g.kind; LEVELS[kind].get().then(v => { if (g && g.kind === kind) g.start = clamp(Number.isFinite(v) ? v : 0.5); }, () => { if (g) g.start = 0.5; }); }
    } else g.kind = 'seek';
  }
  e.preventDefault();
  if (g.kind === 'seek') { g.delta = dx / g.r.width * SEEK_SPAN_S; osd(fmt(g.delta)); }
  else if ((g.kind === 'brightness' || g.kind === 'volume') && g.start !== null) {
    const v = clamp(g.start - dy / (g.r.height * 0.7)); // a swipe over 70% of the height goes end to end
    LEVELS[g.kind].set(v);
    known[g.kind] = v;
    osd(`${LEVELS[g.kind].label} ${pct(v)}`);
  }
}, {capture: true, passive: false});

const end = (e: PointerEvent) => {
  pts.delete(e.pointerId);
  if (pinch) { if (pts.size < 2) { pinch = null; swallowClick = true; } return; }
  if (!g || e.pointerId !== g.id) return;
  clearTimeout(g.timer);
  const done = g;
  g = null;
  if (done.kind === 'fast') { const v = video(); if (v) v.playbackRate = done.rate; osd(`${done.rate}×`); }
  if (done.kind === 'seek' && e.type === 'pointerup' && Math.abs(done.delta || 0) >= 1) seekBy(done.delta);
  if (done.kind) { swallowClick = true; return; }
  if (e.type !== 'pointerup') return;
  // a tap: Netflix's own buttons keep it; elsewhere the third's action (settings), after waiting for a second tap if it has one
  if ((done.target as Element).closest?.('button,a,input,[role="button"],[role="slider"]')) { lastTap = null; return; }
  const third = (done.x - done.r.left) / done.r.width;
  const zone = third < 1 / 3 ? 'L' : third > 2 / 3 ? 'R' : 'C';
  const one = taps[`tap${zone}`], two = taps[`dbl${zone}`];
  // 'controls': replay the tap for Netflix (shows its buttons, as a tap normally does)
  const run = (a: string, t: {target: EventTarget; x: number; y: number}) => a === 'controls'
    ? t.target.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, clientX: t.x, clientY: t.y, view: window})) : act(a);
  swallowClick = true;
  if (lastTap && Date.now() - lastTap.t < DOUBLE_MS && zone === lastTap.zone) {
    clearTimeout(tapTimer);
    const first = lastTap;
    lastTap = null;
    run(two, first);
    return;
  }
  const tap = {t: Date.now(), zone, target: done.target, x: e.clientX, y: e.clientY} as const;
  if (two === 'none') { // no double tap here: at once
    lastTap = null;
    if (one === 'controls') swallowClick = false; else run(one, tap);
    return;
  }
  lastTap = tap;
  tapTimer = window.setTimeout(() => { if (lastTap === tap) { lastTap = null; run(one, tap); } }, DOUBLE_MS);
};
window.addEventListener('pointerup', end, true);
window.addEventListener('pointercancel', end, true);

window.addEventListener('click', e => {
  if (!swallowClick || !e.isTrusted) return;
  swallowClick = false;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
