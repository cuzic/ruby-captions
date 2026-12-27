// Portrait: the lines around now, under the video. Rebuilt when the current line changes.
import {keepTouches, look} from './overlay';
import {cueLines, type KanaCtx} from './render';
import type {Settings} from './settings';
import {overlapText, type Cue} from './vtt';

export function renderTranscript(tr: HTMLElement, cues: Cue[], i: number, now: Cue[], jaCues: Cue[], s: Settings, k: KanaCtx) {
  tr.classList.toggle('on', s.transcript);
  tr.classList.toggle('k', !!k);
  tr.classList.toggle('flat', !s.rhythm);
  tr.style.setProperty('--scale', String(s.fontScale / 100));
  tr.style.setProperty('--kscale', String(s.kanaScale / 100));
  look(tr, s, false);
  const big = s.below === 'big', from = big ? i : Math.max(0, i - 1);
  tr.classList.toggle('big', big);
  tr.replaceChildren(...cues.slice(from, big ? i + 1 : i + 40).map((c, j) => {
    const div = document.createElement('div');
    div.className = now.includes(c) ? 'cue cur' : 'cue';
    div.dataset.i = String(from + j);
    div.append(...cueLines(c, s, k));
    const ja = s.below === 'pair' && overlapText(jaCues, c);
    if (ja) div.append(Object.assign(document.createElement('div'), {className: 'ja', textContent: ja}));
    return div;
  }));
  tr.scrollTop = 0; // scrolled ahead to peek: back to now when the line changes
}

// Tap a line: jump to it. Swipe left: the next line; right: back to the start of the line showing, or the one before it.
export function initTranscript(tr: HTMLElement, current: () => number | null, seek: (i: number) => void) {
  let downX = 0; // .tr has touch-action:pan-y: a sideways swipe ends in pointerup; scrolling ends in pointercancel, so it is no tap
  tr.addEventListener('pointerdown', e => { downX = e.clientX; });
  tr.addEventListener('pointerup', e => {
    const dx = e.clientX - downX, cur = current();
    if (Math.abs(dx) < 40) seek(Number((e.target as Element).closest<HTMLElement>('.cue')?.dataset.i));
    else if (cur !== null) seek(dx < 0 ? cur + 1 : tr.querySelector('.cue.cur') ? cur - 1 : cur);
  });
  keepTouches(tr);
}
