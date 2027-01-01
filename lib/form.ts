// The settings form: one markup, state and event handling for both settings UIs, the popup and the panel on the player.
// The panel is this form plus what only the playing page can do (speed now, episodes, hiding the second subtitle).
import type {TracksReply} from './messages';
import {askPack, packPress, watchPacks} from './packs/ui';
import {CHOICES, RULE_SELECTOR, glossLang, glossPack, levelOf, packFor, packsOn, rulesFor, type Choice, type Second, type Settings} from './settings';

export interface FormHooks { settings(): Settings; change(part: Partial<Settings>): void; reload(): void }

const choice = (key: Choice) => `<div class="row">${CHOICES[key].map(([v, l]) => `<button type="button" data-c="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
const toggle = (key: keyof Settings, label: string, cls = '') => `<button type="button" data-t="${key}" aria-pressed="false" class="${cls}">${label}</button>`;
const slider = (key: keyof Settings, label: string, min: number, max: number, step: number, unit: string) =>
  `<h3>${label} <output data-o="${key}" data-u="${unit}"></output></h3><input type="range" data-n="${key}" min="${min}" max="${max}" step="${step}" aria-label="${label}">`;
const h = (text: string, cls = '') => `<h3 class="${cls}">${text}</h3>`;
const hint = (text: string, cls = '') => `<p class="hint ${cls}">${text}</p>`;
const tapSel = (k: string, label: string) => `<select data-s="${k}" aria-label="${label}">${CHOICES.tapL.map(([v, , l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;

export const FORM_HTML = `
<section><h2>2 本目の字幕</h2>
  <div class="row tracks"></div><p class="note" role="status"></p>
  <div class="row"><button type="button" data-reload>ページを再読み込み</button></div>
  ${hint('一覧が出ない・字幕が出ないときは再読み込みしてください。選んだ言語は覚えています')}
  ${h('位置')}${choice('position')}
  ${slider('offsetMs', '表示のずれ（+ で遅く）', -2000, 2000, 100, ' ms')}</section>
<section><h2>読み</h2>
  ${h('ルビ')}${choice('kana')}${hint('IPA: 英・独・西・仏・伊・葡・インドネシア・ヒンディー・アラビア・ベトナム・タイ語')}
  ${slider('kanaScale', 'カナの大きさ', 50, 250, 10, '%')}
  ${h('英語の発音', 'en')}<div class="en">${choice('enAccent')}</div>
  ${h('カナを付けない語', 'en')}<div class="en">${choice('skip')}</div>
  ${h('中国語のルビ', 'zh')}<div class="zh">${choice('zhRuby')}</div>
  ${h('韓国語の漢字語を漢字で（学校에서。日本語字幕のある作品）', 'ko')}<div class="row ko">${toggle('koHanja', '漢字で表示')}</div>
  <div class="ko">${choice('hanjaGlyph')}</div><p class="ko pack" data-pack="ko-hanja"></p>
  ${h('日本語', 'ja')}<div class="row ja">${toggle('jaAccent', '読みと高低アクセントの線')}</div><p class="ja pack" data-pack="ja-accent"></p>
  ${h('発音の手がかり')}<div class="row">${toggle('rhythm', '文のリズム（強い音を太く）')}${toggle('link', 'リエゾン', 'en')}
    ${toggle('enCasualT', 'くだけた発音（twenty→ㇳウェニ）', 'en')}${toggle('prep', '語頭の l・r に口の準備（ナ・ウ）', 'en')}
    ${toggle('koSmall', '終わりの子音を小さく（マㇽ）', 'ko')}${toggle('esTrill', '巻き舌の r を色で', 'es')}${toggle('frNasal', '鼻母音（ン）を色で', 'fr')}
    ${toggle('ptNasal', '鼻母音（ン）を色で', 'pt')}${toggle('hiAsp', '有気音を色で', 'hi')}${toggle('idSchwa', 'ə に下線', 'id')}
    ${toggle('viTone', '声調の線', 'vi')}${toggle('thTone', '声調の線', 'th')}${toggle('arThroat', '喉の音を色で', 'ar')}
    ${toggle('itVoiced', '母音の間の s をザ行で', 'it')}${toggle('zhTone', '声調ごとに色', 'zh')}</div></section>
<section class="gl"><h2>意味</h2>
  <div class="row">${toggle('gloss', '難しい語の下に日本語の意味')}</div>
  ${h('意味を出す語のレベル（CEFR。B1 は英語なら高校程度）')}${choice('glossLevel')}<p class="pack gl-pack"></p></section>
<section><h2>見た目</h2>
  ${slider('fontScale', '文字の大きさ', 50, 200, 10, '%')}
  ${slider('lineHeight', '行間', 50, 150, 5, '%')}
  ${h('縁取り')}${choice('edge')}
  ${h('字幕の背景')}${choice('subBg')}
  ${h('カナの色')}${choice('kanaColor')}
  <div class="row">${toggle('kanaBold', 'カナを太字')}${toggle('shade', '字幕の下の映像を暗く')}</div></section>
<section><h2>画面の配置</h2>
  ${h('縦向き')}<div class="row">${toggle('transcript', '動画の下に前後の字幕')}${toggle('outside', '字幕を動画の上の余白に')}</div>
  ${h('動画の下の欄')}${choice('below')}
  ${h('腕時計')}<div class="row">${toggle('watch', '今の字幕を腕時計に（メディアの曲名にする。Garmin などの音楽コントロールに出る）')}</div>
  ${h('横長の画面（21:10 より横長）で前後の字幕を出す位置')}${choice('side')}
  ${slider('sideWidth', '横の欄の幅（画面幅。動画に重なってもよい）', 20, 60, 5, '%')}</section>
<section><h2>操作</h2>
  ${slider('defaultRate', '既定の再生速度', 0.25, 3, 0.05, '×')}
  <div class="row">${toggle('speedButton', '画面の設定ボタン')}${toggle('gestures', 'ジェスチャ（明るさ・音量・移動・長押しで 2 倍速・2 本指で拡大）')}</div>
  ${h('画面をタップしたときの動作（ジェスチャがオンのとき）')}
  <table class="taps"><tr><th></th><th>1 回</th><th>2 回</th></tr>
  ${[['L', '左'], ['C', '中央'], ['R', '右']].map(([k, l]) => `<tr><th>${l}</th><td>${tapSel('tap' + k, l + 'を 1 回')}</td><td>${tapSel('dbl' + k, l + 'を 2 回')}</td></tr>`).join('')}</table>
  ${hint('2 回の動作が「なにもしない」の場所は、1 回のタップがすぐ効きます。サイトのボタンの上のタップはサイトのままです。')}
  ${hint('キー: [ ] 速度 ±0.1 / R 1.0 倍 / V 2 本目の表示切替')}</section>`;

const key = (t: Second) => t.lang + (t.cc ? ':cc' : '');

/** What the second subtitle's note says for the player page's reply (null or no movie: the page has not seen the title's tracks). */
export function trackNote(info: TracksReply | null, s: Settings): string {
  if (!info || !info.movieId) return 'ページを再読み込みしてください';
  if (!info.tracks.length) return info.listed ? 'この動画には読める字幕がありません（映像に焼き込まれた字幕は読めません）' : '字幕の一覧を取れていません。ページを再読み込みしてください';
  if (info.failed) return '2 本目の字幕を取得できませんでした。ページを再読み込みしてください';
  if (s.second && !info.tracks.some(t => key(t) === key(s.second!))) return `この動画には前回の言語（${s.second.lang}${s.second.cc ? ' CC' : ''}）がないので、2 本目はオフです`;
  return '';
}

/** The track list as buttons ("オフ" first), and the note. */
export function fillTracks(root: ParentNode, info: TracksReply | null, note: string) {
  const tracks = [...info?.tracks ?? []].sort((a, b) => a.label.localeCompare(b.label));
  root.querySelector('.tracks')!.replaceChildren(...[['', 'オフ'], ...tracks.map(t => [key(t), (t.label || t.lang) + (t.cc ? ' (CC)' : '')])].map(([v, l]) => {
    const b = Object.assign(document.createElement('button'), {type: 'button', textContent: l});
    Object.assign(b.dataset, {c: 'second', v});
    return b;
  }));
  root.querySelector('.note')!.textContent = note;
}

/** Wires the form under root: presses, sliders and lists save through h.change; returns the sync that shows s. */
export function initForm(root: HTMLElement, h: FormHooks, press: 'click' | 'pointerup'): (s: Settings) => void {
  const paintPacks = watchPacks(root, id => packsOn(h.settings()).includes(id));
  // the panel listens for pointerup: Netflix cancels the touch, so a tap never becomes a click
  root.addEventListener(press, e => {
    const b = (e.target as Element).closest('button'), d = b?.dataset;
    if (!d || !root.contains(b)) return;
    const s = h.settings();
    if ('reload' in d) h.reload();
    else if (d.c === 'second') h.change({second: d.v ? {lang: d.v.replace(/:cc$/, ''), cc: d.v.endsWith(':cc')} : null});
    else if (d.c === 'glossLevel') h.change({glossLevel: {...s.glossLevel, [glossLang(s.second)]: d.v as never}}); // the subtitle language's level
    else if (d.c) h.change({[d.c]: d.c === 'skip' ? Number(d.v) : d.v}); // Settings.clean checks the value
    else if (d.op) packPress(b);
    else if (d.t) {
      const on = !s[d.t as keyof Settings], pack = packFor(d.t, s);
      h.change({[d.t]: on});
      if (on && pack) askPack('install', pack); // nothing to download when it is there; turning it off keeps it
    }
  });
  root.addEventListener('input', e => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.n) h.change({[t.dataset.n]: Number(t.value)});
    else if (t.dataset.s) h.change({[t.dataset.s]: t.value});
  });
  return s => {
    const all = (sel: string) => root.querySelectorAll<HTMLElement>(sel);
    for (const b of all('button[data-c]')) b.classList.toggle('cur', b.dataset.v === (
      b.dataset.c === 'second' ? (s.second ? key(s.second) : '') : b.dataset.c === 'glossLevel' ? levelOf(s, glossLang(s.second)) : String(s[b.dataset.c as Choice])));
    for (const b of all('button[data-t]')) b.setAttribute('aria-pressed', String(!!s[b.dataset.t as keyof Settings]));
    for (const i of root.querySelectorAll<HTMLInputElement>('input[data-n]')) if (i !== document.activeElement) i.value = String(s[i.dataset.n as keyof Settings]);
    for (const o of all('output[data-o]')) o.textContent = s[o.dataset.o as keyof Settings] + o.dataset.u!;
    for (const i of root.querySelectorAll<HTMLSelectElement>('select[data-s]')) i.value = String(s[i.dataset.s as keyof Settings]);
    // only the second subtitle's language's items; the meanings for a language with a meanings pack
    const rules = rulesFor(s.second), pack = glossPack(s.second);
    for (const e of all(RULE_SELECTOR)) e.hidden = !e.classList.contains(rules ?? '-');
    for (const e of all('.gl')) e.hidden = !pack;
    root.querySelector<HTMLElement>('.gl-pack')!.dataset.pack = pack ?? '';
    paintPacks();
  };
}
