// Chinese: cut the text into words and give each char its pinyin, from CC-CEDICT (assets/cedict/zh.txt, built by tools/zh-dict.ts).
// The words are cut by the cheapest path (a word costs more the lower it ranks in subtitles), simplified and traditional alike.
// Pinyin is as the dictionary writes it, tone digits (5 neutral), ü as v; zhSandhi gives the 一 and 不 that change tone.
export type ZhData = {words: Map<string, {rank: number; py: string}>; ranked: number; max: number};

export function parseZhData(text: string): ZhData {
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
    if (chars[i] === '一' && s === 'yi1' && next > 0 && next < 5 && !lastOf.has(i) && chars[i - 1] !== '第' && !NUM.has(chars[i - 1] ?? '') && !NUM.has(chars[i + 1] ?? '')) return next === 4 ? 'yi2' : 'yi4';
    return s;
  });
  let k = 0;
  return pys.map(p => p.map(() => out[k++]!));
}
