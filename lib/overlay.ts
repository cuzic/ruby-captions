// The overlay on Netflix's player: a shadow root with the second subtitle, the lines below, the OSD, the settings button and panel.
import css from './overlay.css?inline';
import formCss from './form.css?inline';
import {cueLines, squeeze, type KanaCtx} from './render';
import type {Settings} from './settings';
import type {Cue} from './vtt';
import {here} from './sites';

export interface Ui {
  host: HTMLDivElement; box: HTMLDivElement; osd: HTMLDivElement; spd: HTMLButtonElement; panel: HTMLDivElement;
  tr: HTMLDivElement; shade: HTMLDivElement;
}
const div = (className: string) => Object.assign(document.createElement('div'), {className});
const pinTop = document.createElement('style'); // page-level: moves Netflix's own video, outside our shadow root
let osdTimer = 0;

// Keep our taps from Netflix (it would pause or show its controls) and from gestures.ts;
// touchmove too: Netflix's mobile player calls preventDefault on it, which stops the panel from scrolling.
export function keepTouches(el: HTMLElement) {
  for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchmove', 'touchend', 'dblclick'])
    el.addEventListener(t, e => e.stopPropagation());
}

export function attach(player: Element): Ui {
  // a previous copy of this script (before an extension update) leaves its overlay behind
  for (const old of player.querySelectorAll(':scope > [data-ruby-captions]')) old.remove();
  const host = document.createElement('div');
  host.dataset.rubyCaptions = '';
  host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:10'; // above Netflix's controls: only our button and panel take touches
  const root = host.attachShadow({mode: 'open'});
  const style = document.createElement('style');
  style.textContent = css + formCss;
  const spd = Object.assign(document.createElement('button'), {className: 'spd'});
  spd.setAttribute('aria-label', '画面の設定');
  const ui = {host, box: div('sub'), osd: div('osd'), spd, panel: div('panel'), tr: div('tr'), shade: div('shade')};
  const wrap = div('wrap');
  wrap.append(ui.shade, ui.box, ui.tr, ui.osd, spd, ui.panel); // panel last: it covers the transcript
  root.append(style, wrap);
  player.append(host);
  return ui;
}

export function styleBox({box, shade, tr}: Ui, s: Settings) {
  box.classList.toggle('bottom', s.position === 'bottom');
  box.classList.toggle('flat', !s.rhythm);
  box.style.setProperty('--scale', String(s.fontScale / 100));
  box.style.setProperty('--kscale', String(s.kanaScale / 100));
  box.style.setProperty('--lh', String(s.lineHeight / 100));
  box.classList.toggle('out', s.outside);
  shade.classList.toggle('bottom', s.position === 'bottom');
  shade.classList.toggle('out', s.outside);
  // portrait with the transcript: pin Netflix's video to the top so the lines below get the rest of the screen
  const top = s.transcript && !s.outside, side = s.transcript && s.side !== 'off' ? s.side : null;
  const wrap = box.parentElement!;
  wrap.classList.toggle('top', top);
  // wide landscape (over 21:10, as phones are): the video to one side, the lines around now in the room left over.
  // Netflix's video-canvas has left:0 and width:100% (no right): narrowing it keeps it on the left
  wrap.classList.toggle('side-right', side === 'right');
  wrap.classList.toggle('side-left', side === 'left');
  wrap.style.setProperty('--sidew', `${s.sideWidth}cqw`);
  const cv = `:is(${here().canvas})`, fix = here().inPage ? `${here().player}{position:fixed!important;inset:0!important;margin:0!important;z-index:2147483000!important;background:#000!important}` : '';
  pinTop.textContent = (top ? `@media (orientation:portrait){${fix}${cv}{bottom:auto!important;height:56.25vw!important}}` : '') +
    (side ? `@media (min-aspect-ratio:21/10){${fix}${cv}{${side === 'right' ? '' : 'left:auto!important;right:0!important;'}width:calc(100vh * 16 / 9)!important}
      ${cv}[data-rc-zoomed]{width:100vw!important;overflow:hidden!important}}` : ''); // zoomed: the whole screen, the lines over it
  if (!pinTop.isConnected) document.head.append(pinTop);
  look(box, s, true);
  look(tr, s, false);
}

// The legibility settings both the overlay and the transcript follow.
export function look(el: HTMLElement, s: Settings, isBox: boolean) {
  el.classList.toggle('stroke', s.edge === 'stroke');
  el.classList.toggle('bgline', s.subBg === 'line' && isBox); // the transcript has its own black
  el.classList.toggle('bgkana', s.subBg === 'kana');
  for (const c of ['white', 'cyan']) el.classList.toggle(`kc-${c}`, s.kanaColor === c);
  el.classList.toggle('kbold', s.kanaBold);
}

// The lines showing now, on the video.
export function showLines({box, shade}: Ui, now: Cue[], s: Settings, k: KanaCtx) {
  box.classList.toggle('k', !!k);
  box.replaceChildren(...now.flatMap(c => cueLines(c, s, k)));
  shade.classList.toggle('on', s.shade && now.length > 0);
  if (k || s.gloss) squeeze(box); // the meanings under the words too
}

export function showOsd({osd}: Ui, text: string) {
  osd.textContent = text;
  osd.classList.add('on');
  clearTimeout(osdTimer);
  osdTimer = window.setTimeout(() => osd.classList.remove('on'), 1000);
}

