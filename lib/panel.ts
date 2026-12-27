// The settings button (MX Player style) and its panel on the player: speed, kana, legibility.
import {keepTouches, type Ui} from './overlay';
import type {Settings} from './settings';

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const KANA = [['full', '詳細'], ['lite', '簡易'], ['off', 'なし']];
const SKIP = [[0, '全部に付ける'], [1, '弱い語'], [500, '+基本 500'], [1000, '+基本 1000'], [2000, '+基本 2000']];
const CHOICES: Record<string, string[][]> = {edge: [['shadow', 'ぼかし'], ['stroke', 'くっきり']], subBg: [['none', 'なし'], ['kana', 'カナだけ'], ['line', '行ごと']],
  kanaColor: [['yellow', '黄'], ['white', '白'], ['cyan', '水色']], below: [['lines', '前後の行'], ['pair', '日本語つき'], ['big', '今の行を大きく']]};
let spdTimer = 0;

export interface PanelHooks {
  settings(): Settings; setRate(r: number): void; toggleVisible(): void; change(part: Partial<Settings>): void; sync(): void;
}

export function initPanel({spd, panel}: Ui, h: PanelHooks) {
  const choice = (key: string) => CHOICES[key]!.map(([v, l]) => `<button data-c="${key}" data-v="${v}">${l}</button>`).join('');
  const toggle = (key: string, label: string) => `<button data-t="${key}" aria-pressed="false">${label}</button>`;
  panel.innerHTML = `<div class="head"><b>ruby-captions</b><button data-close>閉じる</button></div>
    <h3>英語のカナ</h3><div class="row">${KANA.map(([v, l]) => `<button data-kana="${v}">${l}</button>`).join('')}</div>
    <h3>カナを付けない語</h3><div class="row">${SKIP.map(([v, l]) => `<button data-skip="${v}">${l}</button>`).join('')}</div>
    <h3>表示と操作</h3><div class="row">${toggle('link', 'リエゾン')}${toggle('rhythm', '文のリズム')}${toggle('prep', '口の準備（ナ・ウ）')}${toggle('gestures', 'ジェスチャ')}${toggle('transcript', '前後の字幕（縦向き）')}</div>
    <h3>下の欄</h3><div class="row">${choice('below')}</div>
    <h3 class="rate"></h3><div class="row">${RATES.map(r => `<button data-r="${r}">${r}×</button>`).join('')}</div>
    <input class="rate" type="range" min="0.25" max="3" step="0.05" aria-label="再生速度">
    <h3>2 本目の字幕</h3><div class="row"><button data-show aria-pressed="true">表示する</button></div>
    <h3 class="ks"></h3><input class="ks" type="range" min="50" max="250" step="10" aria-label="カナの大きさ">
    <h3>縁取り</h3><div class="row">${choice('edge')}</div>
    <h3>字幕の背景</h3><div class="row">${choice('subBg')}</div>
    <h3>カナの色</h3><div class="row">${choice('kanaColor')}</div>
    <h3>見やすさ</h3><div class="row">${toggle('kanaBold', 'カナを太字')}${toggle('shade', '映像を暗く')}${toggle('outside', '縦向きは動画の上に')}</div>`;
  // pointerup, not click: Netflix cancels the touch, so a tap never becomes a click
  spd.addEventListener('pointerup', () => { panel.classList.toggle('on'); h.sync(); showSpd(spd, panel, h.settings(), h.sync); });
  panel.addEventListener('pointerup', e => {
    const d = (e.target as Element).closest('button')?.dataset;
    if (!d) return;
    if ('close' in d) panel.classList.remove('on');
    else if (d.r) h.setRate(Number(d.r));
    else if ('show' in d) h.toggleVisible();
    else if (d.kana) h.change({kana: d.kana as Settings['kana']});
    else if (d.c) h.change({[d.c]: d.v});
    else if (d.skip) h.change({skip: Number(d.skip)});
    else if (d.t) h.change({[d.t]: !h.settings()[d.t as keyof Settings]});
  });
  input(panel, 'rate').addEventListener('input', e => h.setRate(Number((e.target as HTMLInputElement).value)));
  input(panel, 'ks').addEventListener('input', e => h.change({kanaScale: Number((e.target as HTMLInputElement).value)}));
  keepTouches(spd);
  keepTouches(panel);
}

const input = (panel: HTMLElement, cls: string) => panel.querySelector<HTMLInputElement>(`input.${cls}`)!;

export function syncPanel({spd, panel}: Ui, s: Settings, r: number, visible: boolean) {
  spd.textContent = `⚙ ${r}×`;
  panel.querySelector('h3.rate')!.textContent = `再生速度 ${r}×`;
  input(panel, 'rate').value = String(r);
  panel.querySelector('h3.ks')!.textContent = `カナの大きさ ${s.kanaScale}%`;
  input(panel, 'ks').value = String(s.kanaScale);
  const all = (sel: string) => panel.querySelectorAll<HTMLButtonElement>(sel);
  for (const b of all('button[data-r]')) b.classList.toggle('cur', Number(b.dataset.r) === r);
  for (const b of all('button[data-kana]')) b.classList.toggle('cur', b.dataset.kana === s.kana);
  for (const b of all('button[data-skip]')) b.classList.toggle('cur', Number(b.dataset.skip) === s.skip);
  for (const b of all('button[data-c]')) b.classList.toggle('cur', s[b.dataset.c as keyof Settings] === b.dataset.v);
  for (const b of all('button[data-t]')) b.setAttribute('aria-pressed', String(!!s[b.dataset.t as keyof Settings]));
  panel.querySelector('button[data-show]')!.setAttribute('aria-pressed', String(visible));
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
