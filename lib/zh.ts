// Chinese: cut the text into words and give each char its pinyin, from CC-CEDICT (assets/cedict/zh.txt, built by tools/zh-dict.ts).
// The words are cut by the cheapest path (a word costs more the lower it ranks in subtitles), simplified and traditional alike.
// Pinyin is as the dictionary writes it, tone digits (5 neutral), ü as v; zhSandhi gives the 一 and 不 that change tone.
export type ZhData = {words: {get(word: string): {rank: number; py: string} | undefined}; ranked: number; max: number}; // a Map (parseZhData) or zh.bin looked up as it is (lib/dict/zh2.ts)

export function parseZhData(text: string) { // words is a Map here (dict-pack compares every key)
  const lines = text.split('\n');
  const [nChars, ranked] = /chars=(\d+) ranked=(\d+)/.exec(lines[0]!)!.slice(1).map(Number) as [number, number];
  const usual = new Map<string, string>(), usualTrad = new Map<string, string>();
  for (const l of lines.slice(1, nChars + 1)) { const [c, py, trad] = l.split('\t') as [string, string, string?]; usual.set(c, py); if (trad) usualTrad.set(c, trad); }
  const words = new Map<string, {rank: number; py: string}>();
  let max = 1;
  for (let i = nChars + 1, rank = 0; i < lines.length; i++, rank++) {
    if (!lines[i]) continue;
    const [head, explicit] = lines[i]!.split('\t') as [string, string?];
    const bar = head.indexOf('|');
    const simp = bar < 0 ? head : head.slice(0, bar);
    const trad = bar < 0 ? [...simp].map(c => usualTrad.get(c) ?? c).join('') : head.slice(bar + 1);
    const e = {rank, py: explicit ?? [...simp].map(c => usual.get(c) ?? '').join('')};
    for (const k of [simp, trad]) if (k) { words.set(k, e); max = Math.max(max, [...k].length); }
  }
  return {words, ranked, max};
}

const HAN = /(\p{Script=Han}+)/u;
const UNKNOWN = 6; // a char the dictionary lacks: dearer than any word, cheaper than giving up
const K = 30;

export function zhSegment(text: string, data: ZhData): string[] {
  const out: string[] = [];
  text.split(HAN).forEach((part, i) => {
    if (!part) return;
    if (i % 2 === 0) { out.push(part); return; }
    const cs = [...part], n = cs.length;
    const cost = new Array<number>(n + 1).fill(Infinity), from = new Array<number>(n + 1).fill(0);
    cost[0] = 0;
    for (let a = 0; a < n; a++) {
      for (let len = 1; len <= Math.min(data.max, n - a); len++) {
        const e = data.words.get(cs.slice(a, a + len).join(''));
        const c = e ? Math.log(Math.min(e.rank, data.ranked) + K) + (e.rank < data.ranked ? 0 : 1) : len === 1 ? Math.log(data.ranked + K) + UNKNOWN : Infinity;
        if (cost[a]! + c < cost[a + len]!) { cost[a + len] = cost[a]! + c; from[a + len] = a; }
      }
    }
    const cut: string[] = [];
    for (let b = n; b > 0; b = from[b]!) cut.push(cs.slice(from[b], b).join(''));
    out.push(...cut.reverse());
  });
  return out;
}

// the pinyin of each char of the word: the word's own entry, else each char's; '' for a char the dictionary lacks
export function zhPinyin(word: string, data: ZhData): string[] {
  const whole = data.words.get(word);
  if (whole) return whole.py.match(/[a-z]+\d/g) ?? [];
  return [...word].map(c => data.words.get(c)?.py ?? '');
}

const MARKS: Record<string, string> = {a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', v: 'ǖǘǚǜ'};
export const toneOf = (syl: string): number => +(/\d$/.exec(syl)?.[0] ?? 0);

// ni3 -> nǐ: the mark goes on a or e, else on the o of ou, else on the last vowel
export function markTone(syl: string): string {
  const tone = toneOf(syl), base = syl.replace(/\d$/, '');
  if (tone < 1 || tone > 4) return base.replace(/v/g, 'ü');
  const at = /[ae]/.exec(base)?.index ?? (base.includes('ou') ? base.indexOf('o') : base.search(/[iouv][^iouv]*$/));
  if (at < 0) return base;
  return (base.slice(0, at) + MARKS[base[at]!]![tone - 1] + base.slice(at + 1)).replace(/v/g, 'ü');
}

const NUM = new Set([...'〇零一二三四五六七八九十百千万亿两']);
const DIGIT = new Set([...'〇零一二三四五六七八九十']); // a digit after 一 keeps it yi1 (一一, 一十); 一百 一万 一两 still change
const DATE = new Set([...'月号楼层']); // 一月 一号 一楼 一层: yi1 (a date or a number, not "one")
// 不 and 一 as they are said before the next char's tone (3rd tone runs stay as the dictionary has them)
// a neutral-tone next char (一个 yi1 ge5) counts by its own tone (个 ge4: yí ge), as textbooks write it
export function zhSandhi(words: string[], pys: string[][], data?: ZhData): string[][] {
  const chars = words.flatMap(w => [...w]), flat = pys.flat();
  const lastOf = new Set<number>(); // 一 ending a word of 2+ chars (统一) is said yi1
  let at = 0;
  for (const w of words) { const n = [...w].length; if (n > 1) lastOf.add(at + n - 1); at += n; }
  const out = flat.map((s, i) => {
    let next = toneOf(flat[i + 1] ?? '');
    if (next === 5 && data) next = toneOf(data.words.get(chars[i + 1]!)?.py ?? '');
    if (chars[i] === '不' && s === 'bu4' && next === 4) return 'bu2';
    if (chars[i] === '一' && s === 'yi1' && !lastOf.has(i) && chars[i - 1] !== '第' && !NUM.has(chars[i - 1] ?? '') && !DIGIT.has(chars[i + 1] ?? '') && !DATE.has(chars[i + 1] ?? '')) {
      if (i > 0 && chars[i - 1] === chars[i + 1]) return 'yi5'; // 看一看: neutral
      if (next > 0 && next < 5) return next === 4 ? 'yi2' : 'yi4';
    }
    return s;
  });
  let k = 0;
  return pys.map(p => p.map(() => out[k++]!));
}

// Kana for a pinyin syllable (research_notes/kana-zh.md). Row of an initial: [a, i, u, e (e-row), o, the final e]
const ROWS: Record<string, string> = {
  b: 'バ ビ ブ ベ ボ ボ', p: 'パ ピ プ ペ ポ ポ', m: 'マ ミ ム メ モ メ', f: 'ファ フィ フ フェ フォ フォ',
  d: 'ダ ディ ドゥ デ ド デ', t: 'タ ティ トゥ テ ト テ', n: 'ナ ニ ヌ ネ ノ ネ', l: 'ラ リ ル レ ロ レ',
  g: 'ガ ギ グ ゲ ゴ ゴ', k: 'カ キ ク ケ コ コ', h: 'ハ ヒ フ ヘ ホ ホ',
  j: 'ジャ ジ ジュ ジェ ジョ ジョ', q: 'チャ チ チュ チェ チョ チョ', x: 'シャ シ シュ シェ ショ ショ',
  zh: 'ジャ ジ ジュ ジェ ジョ ジョ', ch: 'チャ チ チュ チェ チョ チョ', sh: 'シャ シ シュ シェ ショ ショ', r: 'ラ リ ル レ ロ ロ',
  z: 'ザ ズ ズ ゼ ゾ ゾ', c: 'ツァ ツ ツ ツェ ツォ ツォ', s: 'サ ス ス セ ソ ソ',
};
// final -> [index in the row, what follows]; -n and -ng are both ン
const FINALS: Record<string, [number, string]> = {
  a: [0, ''], o: [4, ''], e: [5, ''], ai: [0, 'イ'], ei: [3, 'イ'], ao: [0, 'オ'], ou: [4, 'ウ'], an: [0, 'ン'], en: [3, 'ン'], ang: [0, 'ン'], eng: [3, 'ン'], ong: [4, 'ン'],
  i: [1, ''], ia: [1, 'ア'], ie: [1, 'エ'], iao: [1, 'アオ'], iu: [1, 'ウ'], ian: [1, 'エン'], in: [1, 'ン'], iang: [1, 'アン'], ing: [1, 'ン'], iong: [1, 'オン'],
  u: [2, ''], ua: [2, 'ア'], uo: [2, 'オ'], uai: [2, 'アイ'], ui: [2, 'イ'], uan: [2, 'アン'], un: [2, 'ン'], uang: [2, 'アン'],
  v: [2, ''], ve: [2, 'エ'], van: [2, 'エン'], vn: [2, 'ン'], // ü (j q x write it u)
};
// no initial, y, w
const ZERO: Record<string, string> = Object.fromEntries(([
  ['ア', 'a'], ['アイ', 'ai'], ['アン', 'an ang'], ['アオ', 'ao'], ['オ', 'e o'], ['エイ', 'ei ê eh'], ['エン', 'en eng'], ['アル', 'er r'], ['オウ', 'ou'], ['ン', 'n ng hng'], ['ム', 'm hm'],
  ['ヤ', 'ya'], ['ヤイ', 'yai'], ['ヤオ', 'yao'], ['イエ', 'ye'], ['イエン', 'yan'], ['ヤン', 'yang'], ['イ', 'yi'], ['イン', 'yin ying'], ['ヨ', 'yo'], ['ヨン', 'yong'], ['ヨウ', 'you'], ['ユ', 'yu'], ['ユエ', 'yue'], ['ユエン', 'yuan'], ['ユン', 'yun'],
  ['ワ', 'wa'], ['ワイ', 'wai'], ['ワン', 'wan wang'], ['ウェイ', 'wei'], ['ウェン', 'wen'], ['ウォン', 'weng'], ['ウォ', 'wo'], ['ウ', 'wu'],
] as [string, string][]).flatMap(([k, v]) => v.split(' ').map(s => [s, k])));

// the syllable without its tone: ni3 -> ニ; '' if there is nothing to write; cls rs for the retroflex initials zh ch sh r
export function zhKanaBase(syl: string): {kana: string; cls: string} {
  const b = syl.replace(/\d$/, ''), m = ZERO[b] ? null : /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])(.+)$/.exec(b);
  if (!m) return {kana: ZERO[b] ?? '', cls: ''};
  const ini = m[1]!, ue = /^[ln]$/.test(ini) && /^(v|ue|ve)$/.test(m[2]!); // lü nü lüe nüe
  const rest = /^[jqx]$/.test(ini) || ue ? m[2]!.replace(/^u/, 'v') : m[2]!;
  const f = FINALS[rest];
  const head = ue ? (ini === 'l' ? 'リュ' : 'ニュ') : f && ROWS[ini]!.split(' ')[f[0]];
  if (rest === 'iao' && /^[bpmnljqx]$/.test(ini)) return {kana: head + 'ャオ', cls: ''}; // 小 シャオ, not シアオ
  return {kana: f && head ? head + f[1] : '', cls: /^(zh|ch|sh|r)$/.test(ini) ? 'rs' : ''};
}

const BARS = ['', '˥', '˧˥', '˨˩˦', '˥˩'];
// with the tone line of kana-khmer (docs/tone-notation.md 3.1.1): U+E000, the kana, U+2062 for each kana after the first, the tone letters; none for the neutral tone
// suffix: the erhua ル of a following 儿 (r5). A one-beat syllable (small ァィゥェォャュョヮ are no beat) with tone 1-4 gets ー (ニー, シャー); neutral, 2+ beats (ハオ, アル), ン-final do not
export function zhKana(syl: string, suffix = ''): {kana: string; cls: string} {
  const b = zhKanaBase(syl), t = toneOf(syl), cls = b.cls;
  let kana = b.kana && b.kana + suffix;
  if (kana && t >= 1 && t <= 4 && [...kana].filter(c => !'ァィゥェォャュョヮ'.includes(c)).length === 1) kana += 'ー';
  return {kana: kana && BARS[t] ? '\uE000' + kana + '\u2062'.repeat([...kana].length - 1) + BARS[t] : kana, cls};
}
