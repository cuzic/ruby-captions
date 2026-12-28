// Content script (ISOLATED world): playback speed keys and the second subtitle overlay. The state and what drives it.
import * as Kana from './kana';
import {FROM_MAIN, TRACKS, type TracksReply} from './messages';
import {attach, showLines, showOsd, styleBox, type Ui} from './overlay';
import {initPanel, showSpd, syncPanel} from './panel';
import {mediaKeys, seek, setLineStep, setOsd} from './player';
import * as Settings from './settings';
import * as Source from './source';
import type {KanaCtx} from './render';
import {initTranscript, renderTranscript} from './transcript';
import {activeCues, type Cue} from './vtt';

let settings = Settings.DEFAULTS;
let movieId: string | null = null, video: HTMLVideoElement | null = null, rateVideo: HTMLVideoElement | null = null; // rateVideo: element the default rate was set on
let cues: Cue[] = [], jaCues: Cue[] = []; // jaCues: settings.below 'pair', Netflix's Japanese subtitle
let ui: Ui | null = null, visible = true;
let shown: string | null = null, trKey: number | null = null; // what the overlay and the transcript last drew; null: redraw
const demo = location.hash.includes('rc-demo'); // read at load: Netflix rewrites the URL later
// English or Korean second subtitle with kana on; Korean needs no dictionary
const korean = () => !!settings.second && /^ko\b/.test(settings.second.lang);
const kanaOn = () => settings.kana !== 'off' && (demo || !!settings.second && /^(en|ko)\b/.test(settings.second.lang));
const kanaCtx = (): KanaCtx => !kanaOn() ? null : korean() ? 'ko' : Kana.dict ? {dict: Kana.dict, ranks: Kana.ranks} : null;

// Something the overlay or the transcript shows has changed: both redraw on the next frame.
function invalidate() { shown = null; trKey = null; }

export function install() {
  Settings.load().then(apply, e => console.debug('ruby-captions: settings', e));
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.settings) apply(Settings.clean(ch.settings.newValue)); });

  // Popup asks for the current movie's languages; only what the popup needs leaves this script.
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || msg.type !== TRACKS) return;
    sendResponse({movieId, tracks: Source.popupTracks(movieId), failed: Source.failed} satisfies TracksReply); // Chrome ignores a returned Promise here
  });

  window.addEventListener('message', e => {
    const d = e.data;
    if (e.source !== window || !d || d.source !== FROM_MAIN || d.type !== 'tracks' || !Array.isArray(d.tracks)) return;
    Source.tracksByMovie.set(String(d.movieId), Source.cleanTracks(d.tracks));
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
    const t = video.currentTime - settings.offsetMs / 1000, i = cues.findLastIndex(c => c.start <= t);
    const to = cues[d > 0 ? i + 1 : i >= 0 && t - cues[i]!.start > 1 ? i : i - 1];
    if (to) seek({toMs: Math.round(to.start * 1000 + settings.offsetMs)});
  });
  mediaKeys();
  requestAnimationFrame(tick);
}

function apply(s: Settings.Settings) {
  const old = settings.second;
  settings = s;
  if (ui) styleBox(ui, s);
  invalidate(); // kana mode or cue may have changed
  ensureDict();
  syncSpeed();
  if (JSON.stringify(old) !== JSON.stringify(s.second)) { reset(); if (movieId) load(); }
  loadJa();
}

function tick() {
  requestAnimationFrame(tick);
  const id = location.pathname.match(/^\/watch\/(\d+)/)?.[1] ?? null;
  if (id !== movieId) { movieId = id; video = null; reset(); if (id) load(); }
  if (!id) return;
  if (!ui || !ui.host.isConnected) attachUi();
  if (!video || !video.isConnected) findVideo();
  if (!video || !ui) return;
  // a new movie or a replaced <video> starts at 1.0, so set the default rate again
  if (rateVideo !== video && video.readyState >= 1) { rateVideo = video; video.playbackRate = settings.defaultRate; }
  const t = video.currentTime - settings.offsetMs / 1000;
  const now = visible ? activeCues(cues, t) : [];
  const key = now.map(c => c.start).join();
  if (key !== shown) { shown = key; trKey = null; showLines(ui, now, settings, kanaCtx()); }
  if (settings.transcript && cues.length) {
    const i = Math.max(0, cues.findLastIndex(c => c.start <= t));
    if (i !== trKey) { trKey = i; renderTranscript(ui.tr, cues, i, now, jaCues, settings, kanaCtx()); }
  } else if (ui.tr.childElementCount) ui.tr.replaceChildren();
}

function attachUi() {
  const player = document.querySelector('[data-uia="player"]');
  if (!player) return;
  ui = attach(player);
  initPanel(ui, {settings: () => settings, setRate, toggleVisible, change, sync: syncSpeed});
  initTranscript(ui.tr, () => trKey, i => {
    const c = cues[i];
    if (c) seek({toMs: Math.round(c.start * 1000 + settings.offsetMs)});
  });
  styleBox(ui, settings);
  invalidate();
}

function findVideo() {
  video = document.querySelector<HTMLVideoElement>('[data-uia="player"] video') || document.querySelector('video');
  if (video) video.addEventListener('ratechange', onRate); // same function: re-adding is a no-op
}

function onRate(e: Event) { osd(`${(e.target as HTMLVideoElement).playbackRate}×`); syncSpeed(); }
function osd(text: string) { if (ui) showOsd(ui, text); }
function toggleVisible() { visible = !visible; invalidate(); syncSpeed(); }
// saved like the popup does; storage.onChanged then applies it here and in gestures.ts
function change(part: Partial<Settings.Settings>) { Settings.save({...settings, ...part}).catch(e => console.debug('ruby-captions: save', e)); }
function setRate(r: number) { if (video) video.playbackRate = Math.min(3, Math.max(0.25, Math.round(r * 100) / 100)); }
function syncSpeed() { if (ui) syncPanel(ui, settings, video ? video.playbackRate : 1, visible); }
function spdOn() { if (ui) showSpd(ui.spd, ui.panel, settings, syncSpeed); }

// shortcut: Korean needs only the font but this loads the English dictionary too; split ensure() if the load ever shows
function ensureDict() { if (kanaOn()) Kana.ensure(invalidate); }

function reset() { Source.reset(); cues = []; jaCues = []; invalidate(); }

async function load() {
  loadJa();
  if (!movieId) return;
  const c = await Source.loadSecond(movieId, settings.second, demo);
  if (c) { cues = c; ensureDict(); invalidate(); }
}

function loadJa() { Source.loadJa(movieId, settings, demo).then(c => { if (c) { jaCues = c; invalidate(); } }); }
