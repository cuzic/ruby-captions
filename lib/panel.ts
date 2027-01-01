// The settings button (MX Player style) and its panel on the player: speed, episodes, and the settings form (form.ts).
import {keepTouches, type Ui} from './overlay';
import {episode} from './player';
import type {Settings} from './settings';
import {FORM_HTML, fillTracks, initForm, trackNote, type FormHooks} from './form';
import type {TracksReply} from './messages';

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
let spdTimer = 0, syncForm = (_: Settings) => {};

export interface PanelHooks extends FormHooks { setRate(r: number): void; toggleVisible(): void; sync(): void; tracks(): TracksReply }

export function initPanel({spd, panel}: Ui, h: PanelHooks) {
  // the settings form (the popup's too), after what only the playing page can do
  panel.innerHTML = `<div class="head"><b>ruby-captions</b><button data-close>閉じる</button></div>
    <section><h2>再生中</h2>
    <h3 class="rate"></h3><div class="row">${RATES.map(r => `<button data-r="${r}">${r}×</button>`).join('')}</div>
    <input class="rate" type="range" min="0.25" max="3" step="0.05" aria-label="再生速度">
    <div class="row"><button data-ep="-1">前のエピソード</button><button data-ep="1">次のエピソード</button><button data-show aria-pressed="true">2 本目を表示</button></div></section>
    ${FORM_HTML}`;
  panel.classList.add('form');
  syncForm = initForm(panel, h, 'pointerup');
  spd.addEventListener('pointerup', () => {
    panel.classList.toggle('on');
    const info = h.tracks();
    fillTracks(panel, info, trackNote(info, h.settings()));
    h.sync(); showSpd(spd, panel, h.settings(), h.sync);
  });
  panel.addEventListener('pointerup', e => {
    const d = (e.target as Element).closest('button')?.dataset;
    if (!d) return;
    if ('close' in d) panel.classList.remove('on');
    else if (d.r) h.setRate(Number(d.r));
    else if (d.ep) episode(Number(d.ep));
    else if ('show' in d) h.toggleVisible();
  });
  input(panel, 'rate').addEventListener('input', e => h.setRate(Number((e.target as HTMLInputElement).value)));
  keepTouches(spd);
  keepTouches(panel);
}

const input = (panel: HTMLElement, cls: string) => panel.querySelector<HTMLInputElement>(`input.${cls}`)!;

export function syncPanel({spd, panel}: Ui, s: Settings, r: number, visible: boolean) {
  spd.textContent = `⚙ ${r}×`;
  panel.querySelector('h3.rate')!.textContent = `再生速度 ${r}×`;
  input(panel, 'rate').value = String(r);
  for (const b of panel.querySelectorAll<HTMLElement>('button[data-r]')) b.classList.toggle('cur', Number(b.dataset.r) === r);
  panel.querySelector('button[data-show]')!.setAttribute('aria-pressed', String(visible));
  syncForm(s);
}

// Shows the button for a few seconds after the player is touched (or the mouse moves over it); not while the panel is open.
export function showSpd(spd: HTMLElement, panel: HTMLElement, s: Settings, sync: () => void) {
  if (!s.speedButton) { spd.classList.remove('on'); panel.classList.remove('on'); return; }
  sync();
  spd.classList.add('on');
  clearTimeout(spdTimer);
  spdTimer = window.setTimeout(function hide() {
    if (panel.classList.contains('on')) { spdTimer = window.setTimeout(hide, 3000); return; }
    spd.classList.remove('on');
  }, 3000);
}
