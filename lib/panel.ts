// The settings button (MX Player style) and its panel on the player: speed, kana, legibility.
import {keepTouches, type Ui} from './overlay';
import {episode} from './player';
import {CHOICES, GLOSS_LANGS, RULE_SELECTOR, glossLang, glossPack, levelOf, packFor, packsOn, rulesFor, type Choice, type Settings} from './settings';
import {askPack, packPress, watchPacks} from './packs/ui';

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
let spdTimer = 0, paintPacks = () => {};

export interface PanelHooks {
  settings(): Settings; setRate(r: number): void; toggleVisible(): void; change(part: Partial<Settings>): void; sync(): void;
}

export function initPanel({spd, panel}: Ui, h: PanelHooks) {
  const choice = (key: Choice) => CHOICES[key].map(([v, l]) => `<button data-c="${key}" data-v="${v}">${l}</button>`).join('');
  const toggle = (key: string, label: string, cls = '') => `<button data-t="${key}" aria-pressed="false" class="${cls}">${label}</button>`;
  panel.innerHTML = `<div class="head"><b>ruby-captions</b><button data-close>閉じる</button></div>
    <h3>カナ</h3><div class="row">${choice('kana')}</div>
    <h3 class="en">英語の発音</h3><div class="row en">${choice('enAccent')}</div>
    <h3 class="en">カナを付けない語</h3><div class="row en">${choice('skip')}</div>
    <h3 class="${GLOSS_LANGS.join(' ')}">語の意味を出すレベル（CEFR。辞書をダウンロード）</h3><div class="row ${GLOSS_LANGS.join(' ')}">${toggle('gloss', '意味を出す')}${choice('glossLevel')}</div>
    <p class="${GLOSS_LANGS.join(' ')} pack gl-pack"></p>
    <h3>表示と操作</h3><div class="row">${toggle('link', 'リエゾン', 'en')}${toggle('enCasualT', 'くだけた発音（tree→チュィー、twenty→ㇳウェニ、button→バッン）', 'en')}${toggle('rhythm', '文のリズム')}${toggle('prep', '口の準備（ナ・ウ）', 'en')}${toggle('koSmall', '終わりの子音を小さく（ㇰ）', 'ko')}${toggle('esTrill', '巻き舌の r を色で示す', 'es')}${toggle('frNasal', '鼻母音（ン）を色で示す', 'fr')}${toggle('ptNasal', '鼻母音（ン）を色で示す', 'pt')}${toggle('hiAsp', '有気音を色で示す', 'hi')}${toggle('idSchwa', 'ə に下線', 'id')}${toggle('viTone', '声調の線', 'vi')}${toggle('thTone', '声調の線', 'th')}${toggle('arThroat', '喉の音を色で示す', 'ar')}${toggle('itVoiced', '母音の間の s をザ行で', 'it')}${toggle('zhTone', '声調ごとに色を分ける', 'zh')}${toggle('gestures', 'ジェスチャ')}${toggle('transcript', '前後の字幕（縦向き）')}</div>
    <h3 class="ko">漢字語を漢字で（学校에서。辞書をダウンロード）</h3><div class="row ko">${toggle('koHanja', '漢字で表示')}${choice('hanjaGlyph')}</div>
    <p class="ko pack" data-pack="ko-hanja"></p>
    <h3 class="ja">日本語</h3><div class="row ja">${toggle('jaAccent', '読みと高低アクセントの線')}</div>
    <p class="ja pack" data-pack="ja-accent"></p>
    <h3 class="zh">中国語のルビ</h3><div class="row zh">${choice('zhRuby')}</div>
    <h3>下の欄</h3><div class="row">${choice('below')}</div>
    <h3>横長の画面で前後の字幕</h3><div class="row">${choice('side')}</div>
    <h3 class="sw"></h3><input class="sw" type="range" min="20" max="60" step="5" aria-label="横の欄の幅">
    <h3 class="fs"></h3><input class="fs" type="range" min="50" max="200" step="10" aria-label="文字の大きさ">
    <h3 class="rate"></h3><div class="row">${RATES.map(r => `<button data-r="${r}">${r}×</button>`).join('')}</div>
    <input class="rate" type="range" min="0.25" max="3" step="0.05" aria-label="再生速度">
    <h3>エピソード</h3><div class="row"><button data-ep="-1">前のエピソード</button><button data-ep="1">次のエピソード</button></div>
    <h3>2 本目の字幕</h3><div class="row"><button data-show aria-pressed="true">表示する</button></div>
    <h3 class="ks"></h3><input class="ks" type="range" min="50" max="250" step="10" aria-label="カナの大きさ">
    <h3 class="lh"></h3><input class="lh" type="range" min="50" max="150" step="5" aria-label="行間">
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
    else if (d.ep) episode(Number(d.ep));
    else if ('show' in d) h.toggleVisible();
    else if (d.c === 'glossLevel') { const s = h.settings(); h.change({glossLevel: {...s.glossLevel, [glossLang(s.second)]: d.v as never}}); } // the subtitle language's level
    else if (d.c) h.change({[d.c]: d.c === 'skip' ? Number(d.v) : d.v}); // Settings.clean checks the value
    else if (d.op) packPress(e.target as Element);
    else if (d.t) {
      const on = !h.settings()[d.t as keyof Settings], pack = packFor(d.t, h.settings());
      h.change({[d.t]: on});
      if (on && pack) askPack('install', pack); // nothing to download when it is there; turning it off keeps it
    }
  });
  input(panel, 'rate').addEventListener('input', e => h.setRate(Number((e.target as HTMLInputElement).value)));
  input(panel, 'ks').addEventListener('input', e => h.change({kanaScale: Number((e.target as HTMLInputElement).value)}));
  input(panel, 'lh').addEventListener('input', e => h.change({lineHeight: Number((e.target as HTMLInputElement).value)}));
  input(panel, 'sw').addEventListener('input', e => h.change({sideWidth: Number((e.target as HTMLInputElement).value)}));
  input(panel, 'fs').addEventListener('input', e => h.change({fontScale: Number((e.target as HTMLInputElement).value)}));
  paintPacks = watchPacks(panel, id => packsOn(h.settings()).includes(id));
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
  panel.querySelector('h3.lh')!.textContent = `行間 ${s.lineHeight}%`;
  input(panel, 'lh').value = String(s.lineHeight);
  panel.querySelector('h3.sw')!.textContent = `横の欄の幅 ${s.sideWidth}%`;
  input(panel, 'sw').value = String(s.sideWidth);
  panel.querySelector('h3.fs')!.textContent = `文字の大きさ ${s.fontScale}%`;
  input(panel, 'fs').value = String(s.fontScale);
  const all = (sel: string) => panel.querySelectorAll<HTMLButtonElement>(sel);
  for (const b of all('button[data-r]')) b.classList.toggle('cur', Number(b.dataset.r) === r);
  for (const b of all('button[data-c]')) b.classList.toggle('cur', (b.dataset.c === 'glossLevel' ? levelOf(s, glossLang(s.second)) : String(s[b.dataset.c as Choice])) === b.dataset.v);
  panel.querySelector<HTMLElement>('.gl-pack')!.dataset.pack = glossPack(s.second) ?? ''; // the line of the subtitle language's meanings pack
  for (const b of all('button[data-t]')) b.setAttribute('aria-pressed', String(!!s[b.dataset.t as keyof Settings]));
  panel.querySelector('button[data-show]')!.setAttribute('aria-pressed', String(visible));
  paintPacks();
  const rules = rulesFor(s.second); // only the second subtitle's language's kana rules
  for (const e of panel.querySelectorAll<HTMLElement>(RULE_SELECTOR)) e.hidden = !e.classList.contains(rules ?? '-');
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
