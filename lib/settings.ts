// Settings shared by the popup and the content script, stored as "settings" in storage.local.
import {PACKS} from './packs/catalog';

// What a tap does (player.ts act); 'controls': Netflix's own tap (shows its buttons)
const TAP = [['controls', '操作ボタン', 'サイトの操作ボタンを出す'], ['toggle', '停止/再開', '停止・再開'], ['back', '−10 秒', '10 秒戻る'],
  ['fwd', '+10 秒', '10 秒進む'], ['prevLine', '前の行', '前の字幕の行へ'], ['nextLine', '次の行', '次の字幕の行へ'],
  ['prevEp', '前の話', '前のエピソード'], ['nextEp', '次の話', '次のエピソード'], ['none', 'なし', 'なにもしない']] as const;

// The settings picked from a list: [value, short label (the settings form's buttons), long label (a list's options)]. The settings form (form.ts) is built from these.
export const CHOICES = {
  kana: [['kana', 'カナ', 'カナ（英語は三省堂式）'], ['ipa', 'IPA', '詳しい読みは IPA で（発音記号。英語・ドイツ語・スペイン語・フランス語・イタリア語・ポルトガル語・インドネシア語・ヒンディー語・アラビア語・ベトナム語・タイ語）'], ['off', 'なし', '付けない']],
  enAccent: [['us', 'アメリカ', 'アメリカ英語（既定）'], ['uk', 'イギリス', 'イギリス英語（RP）'], ['au', 'オーストラリア', 'オーストラリア英語（General Australian）'], ['in', 'インド', 'インド英語（General Indian English）']],
  skip: [[0, '全部に付ける', 'なし（全部に付ける）'], [1, '弱い語', '弱く読む語（the, a, to など）'], [500, '+基本 500', '弱く読む語＋基本語 500'],
    [1000, '+基本 1000', '弱く読む語＋基本語 1000'], [2000, '+基本 2000', '弱く読む語＋基本語 2000']],
  position: [['top', '上', '上'], ['bottom', '下', '下']], // the second subtitle's
  zhRuby: [['pinyin', '拼音', '拼音'], ['kana', 'カナ', 'カナ']],
  below: [['lines', '前後の行', '前後の行'], ['pair', '日本語つき', '日本語つき'], ['big', '今の行を大きく', '今の行を大きく']],
  edge: [['stroke', 'くっきり', 'くっきり（黒い線）'], ['shadow', 'ぼかし', 'ぼかし（影）']],
  subBg: [['none', 'なし', 'なし'], ['kana', 'カナだけ', 'カナだけ暗い帯'], ['line', '行ごと', '行ごと暗い帯']],
  kanaColor: [['yellow', '黄', '黄'], ['white', '白', '白'], ['cyan', '水色', '水色']],
  // the CEFR level from which words get their meaning, per subtitle language (a word not in the lists counts as above C2). English's are CEFR-J's:
  // A1+A2 is about junior high school's words, B1 high school's
  glossLevel: [['a2', 'A2 から', 'A2 以上（英語なら中学で習う程度から）'], ['b1', 'B1 から', 'B1 以上（英語なら高校で習う程度から）'], ['b2', 'B2 から', 'B2 以上（英語なら高校までの範囲より上）'],
    ['c1', 'C1 から', 'C1 以上'], ['c2', 'C2 から', 'C2 以上と、リストにない語']],
  hanjaGlyph: [['jp', '日本', '日本の新字体（学・会）'], ['hans', '簡体字', '簡体字（学・会）'], ['hant', '繁体字', '台湾の繁体字（學・會）']],
  side: [['right', '右', '動画の右'], ['left', '左', '動画の左'], ['off', 'なし', '出さない']],
  tapL: TAP, tapC: TAP, tapR: TAP, dblL: TAP, dblC: TAP, dblR: TAP, // a tap / double tap on the left, middle, right third of the player
} as const;
export type Choice = keyof typeof CHOICES;
type Of<K extends Choice> = (typeof CHOICES)[K][number][0];
const values = <K extends Choice>(k: K) => CHOICES[k].map(c => c[0]) as Of<K>[];

export interface Second { lang: string; cc: boolean }
// Whose kana rules the settings UIs show: the second subtitle's language; none chosen yet (or the demo) shows English's
// Languages with settings items of their own (elements with that class in the panel and popup); kept here, not in langs.ts, so the popup doesn't bundle the renderers
export const RULE_LANGS = ['en', 'ko', 'es', 'fr', 'zh', 'it', 'pt', 'hi', 'ar', 'id', 'vi', 'th', 'ja'];
export const RULE_SELECTOR = RULE_LANGS.map(c => '.' + c).join(', ');
export const rulesFor = (second: Second | null): string | null =>
  !second ? 'en' : RULE_LANGS.find(c => new RegExp(`^${c}\\b`).test(second.lang)) ?? null; // German has none of its own
export interface Settings {
  second: Second | null; position: 'top' | 'bottom'; fontScale: number; offsetMs: number; defaultRate: number;
  kana: Of<'kana'>; kanaScale: number; prep: boolean; rhythm: boolean; gestures: boolean; transcript: boolean;
  below: Of<'below'>; side: Of<'side'>; sideWidth: number; speedButton: boolean; edge: Of<'edge'>; subBg: Of<'subBg'>;
  kanaColor: Of<'kanaColor'>; kanaBold: boolean; shade: boolean; watch: boolean; skip: Of<'skip'>; outside: boolean; link: boolean; enCasualT: boolean; enAccent: Of<'enAccent'>; koSmall: boolean; koHanja: boolean; hanjaGlyph: Of<'hanjaGlyph'>; esTrill: boolean; frNasal: boolean; ptNasal: boolean; hiAsp: boolean; idSchwa: boolean; viTone: boolean; thTone: boolean; arThroat: boolean; itVoiced: boolean; zhTone: boolean; zhRuby: Of<'zhRuby'>; jaAccent: boolean; gloss: boolean; glossLevel: Partial<Record<string, Of<'glossLevel'>>>; lineHeight: number;
  tapL: Of<'tapL'>; tapC: Of<'tapC'>; tapR: Of<'tapR'>; dblL: Of<'dblL'>; dblC: Of<'dblC'>; dblR: Of<'dblR'>;
}

export const DEFAULTS: Settings = {second: null, position: 'top', fontScale: 100, offsetMs: 0, defaultRate: 1, kana: 'kana', kanaScale: 100, prep: true, rhythm: true, gestures: true, speedButton: true, transcript: true,
  edge: 'stroke', subBg: 'none', kanaColor: 'yellow', kanaBold: false, shade: false, watch: false, outside: false, skip: 500, link: true, enCasualT: true, enAccent: 'us', below: 'lines', side: 'right', sideWidth: 40, koSmall: false, koHanja: false, hanjaGlyph: 'jp', esTrill: true, frNasal: true, ptNasal: true, hiAsp: true, idSchwa: true, viTone: true, thTone: true, arThroat: true, itVoiced: true, zhTone: true, zhRuby: 'pinyin', jaAccent: false, gloss: false, glossLevel: {}, lineHeight: 80,
  tapL: 'controls', tapC: 'toggle', tapR: 'controls', dblL: 'back', dblC: 'none', dblR: 'fwd'};
const pick = <T>(v: unknown, ok: readonly T[], d: T): T => ok.includes(v as T) ? v as T : d;

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

// Storage is a trust boundary (other code or old versions may have written it): always clean.
export function clean(raw: unknown): Settings {
  const s: Record<string, any> = raw && typeof raw === 'object' ? raw : {};
  const sec = s.second;
  return {
    second: sec && typeof sec.lang === 'string' && sec.lang ? {lang: sec.lang, cc: !!sec.cc} : null,
    position: s.position === 'bottom' ? 'bottom' : 'top',
    fontScale: Math.round(num(s.fontScale, 50, 200, DEFAULTS.fontScale)),
    offsetMs: Math.round(num(s.offsetMs, -2000, 2000, DEFAULTS.offsetMs)),
    defaultRate: Math.round(num(s.defaultRate, 0.25, 3, DEFAULTS.defaultRate) * 100) / 100,
    kana: s.kana === 'full' || s.kana === 'lite' ? 'kana' : pick(s.kana, values('kana'), DEFAULTS.kana), // katakana ruby on an English, Korean or German second subtitle; 'full' and 'lite' (the old English notations, dropped) read as kana
    kanaScale: Math.round(num(s.kanaScale, 50, 250, DEFAULTS.kanaScale)), // ruby size, % of the default
    lineHeight: Math.round(num(s.lineHeight, 50, 150, DEFAULTS.lineHeight)), // line spacing, % of the first one (which left wide gaps with kana)
    prep: s.prep !== false, // silent ナ-row / ウ cue before word-initial l / r
    rhythm: s.rhythm !== false, // color by sentence stress (weak dimmer, strong bold white); off: all alike
    gestures: s.gestures !== false, // touch gestures on the player (gestures.ts)
    transcript: s.transcript !== false, // portrait: lines around now under the video
    below: pick(s.below, values('below'), DEFAULTS.below), // what the lines under the video show: around now / each with its Japanese / only now, big
    side: pick(s.side, values('side'), DEFAULTS.side), // wide landscape: video to one side, the lines around now beside it
    sideWidth: Math.round(num(s.sideWidth, 20, 60, DEFAULTS.sideWidth)), // % of the screen width; past the room beside the video it covers the video
    speedButton: s.speedButton !== false, // the settings button (speed, kana, rhythm ...) on the player
    edge: pick(s.edge, values('edge'), DEFAULTS.edge), // shadow: soft glow; stroke: a hard black outline
    subBg: pick(s.subBg, values('subBg'), DEFAULTS.subBg), // dark box behind the kana or whole lines
    kanaColor: pick(s.kanaColor, values('kanaColor'), DEFAULTS.kanaColor),
    kanaBold: s.kanaBold === true,
    shade: s.shade === true, // darken the video under the subtitles
    watch: s.watch === true, // the line now as the media's title (player.ts nowPlaying): a watch's music controls show it
    skip: pick(s.skip, values('skip'), DEFAULTS.skip), // no ruby: 0 none, 1 weak words, N weak words + the N most basic words
    outside: s.outside === true, // portrait: subtitles in the black band above the video
    link: s.link !== false, // liaison across words in the kana
    enCasualT: s.enCasualT !== false, // casual English t: twenty ㇳウェニ, button バッン
    enAccent: pick(s.enAccent, values('enAccent'), DEFAULTS.enAccent), // English pronunciation: American (default), British (RP), Australian or Indian; the kana, the IPA and the casual t follow
    ...Object.fromEntries((['tapL', 'tapC', 'tapR', 'dblL', 'dblC', 'dblR'] as const).map(k => [k, pick(s[k], values(k), DEFAULTS[k])])) as Pick<Settings, 'tapL' | 'tapC' | 'tapR' | 'dblL' | 'dblC' | 'dblR'>,
    zhRuby: pick(s.zhRuby, values('zhRuby'), DEFAULTS.zhRuby), // Chinese ruby: pinyin, or kana with tone lines
    zhTone: s.zhTone !== false, // Chinese pinyin colored by tone
    gloss: s.gloss === true, // a short Japanese meaning under the hard words (gloss.ts); off by default, its dictionary (one per subtitle language) is a download (packFor)
    glossLevel: Object.fromEntries(Object.entries(s.glossLevel && typeof s.glossLevel === 'object' ? s.glossLevel : {}) // language -> meanings from this CEFR level up
      .filter(([k, v]) => /^[a-z]{2,3}$/.test(k) && values('glossLevel').includes(v as never))) as Settings['glossLevel'],
    jaAccent: s.jaAccent === true, // Japanese: the reading and the pitch line (ja.ts); off by default, its dictionary is a download (PACK_OF)
    itVoiced: s.itVoiced !== false, // Italian s between vowels as ザ行 (dictionary style); off: サ行
    frNasal: s.frNasal !== false, // French nasal vowels (ン) in their own color
    hiAsp: s.hiAsp !== false, // Hindi aspirated consonants (ख घ ...) in their own color
    idSchwa: s.idSchwa !== false, // Indonesian ə (the weak e) underlined
    viTone: s.viTone !== false, // Vietnamese tone line over the kana
    thTone: s.thTone !== false, // Thai tone line over the kana
    arThroat: s.arThroat !== false, // Arabic throat consonants (ع ح خ غ ق) in their own color
    ptNasal: s.ptNasal !== false, // Portuguese nasal vowels (ン) in their own color
    esTrill: s.esTrill !== false, // Spanish trilled r (rr, initial r) in its own color
    koSmall: s.koSmall === true, // Korean finals as small kana (ㇰㇷ゚ㇽㇺ); off: クプルム, the usual Japanese spelling
    koHanja: s.koHanja === true, // Korean Sino-Korean words in hanja (the language pack ko-hanja, and a Japanese subtitle of the title)
    hanjaGlyph: pick(s.hanjaGlyph, values('hanjaGlyph'), DEFAULTS.hanjaGlyph), // the form of those hanja: Japanese shinjitai, simplified, Taiwan's traditional
  };
}

// a setting whose feature needs a language pack (lib/packs/): turning it on asks for the pack, and the settings UIs show the pack's line
const PACK_OF: Partial<Record<keyof Settings, string>> = {koHanja: 'ko-hanja', jaAccent: 'ja-accent'};

// Meanings (settings.gloss): one pack per pair of the subtitle's language and the meanings' (Japanese for now), gloss-<from>-ja.
/** The language a second subtitle's meanings are looked up in (en for none, as the demo). */
export const glossLang = (second: Second | null) => second ? second.lang.split('-')[0]!.toLowerCase() : 'en';
/** The meanings' pack for that subtitle; null: no meanings for its language yet. */
export const glossPack = (second: Second | null) => { const id = `gloss-${glossLang(second)}-ja`; return PACKS[id] ? id : null; };
/** The languages with a meanings pack (the class of their settings items). */
export const GLOSS_LANGS = Object.keys(PACKS).flatMap(id => id.match(/^gloss-([a-z]+)-ja$/)?.[1] ?? []);
export const levelOf = (s: Settings, lang: string) => s.glossLevel[lang] ?? 'b2';
/** The pack a setting needs with these settings (the meanings': the one of the second subtitle's language). */
export const packFor = (key: string, s: Settings) => key === 'gloss' ? glossPack(s.second) : PACK_OF[key as keyof Settings] ?? null;
/** The packs whose features are on. */
export const packsOn = (s: Settings) => [...Object.keys(PACK_OF), 'gloss'].flatMap(k => s[k as keyof Settings] && packFor(k, s) || []);

export const load = async () => clean((await chrome.storage.local.get('settings')).settings);
export const save = (s: unknown) => chrome.storage.local.set({settings: clean(s)});
