// Indonesian to katakana by spelling rules. The way of writing it is in research_notes/kana-id.md.
// Spelling -> phonemes -> syllables -> kana. Only the reading of the letter e (ə or e/ɛ) is not in the spelling: a small table (assets/id/e.txt, built by
// tools/id-dict.py from WikiPron) says it for the frequent words that read an e as e/ɛ; a word that is not there is looked up with its affixes taken off
// (kebebasan = ke + bebas + an); anything else reads ə. Until the table has arrived every e reads ə.
// cls: rs the ə (underline, a weak vowel). No stress: only function words are dim (level 1).

export type IdSyllable = {kana: string; level: 1 | 2; cls: '' | 'rs'; ipa: string};
export type IdData = Map<string, string>; // word -> one char per letter e: 1 = e/ɛ, 0 = ə

export const WEAK = new Set('di ke dari yang dan itu ini ya akan untuk dengan pada'.split(' '));

export function parseIdData(t: string): IdData {
  const m: IdData = new Map();
  for (const l of t.split('\n')) { const [w, p] = l.split('\t'); if (w && p) m.set(w, p); }
  return m;
}

// ---- the letter e: table, then the word without its affixes. A prefix e is ə. men mem meny pen pem peny before a vowel stand for a root that lost its first letter
// (menulis = men + tulis, memetik = mem + petik, penyanyi = peny + sanyi): only the restored root is tried, and men/pen before t are not taken off (menteri). meng peng: both ways.
// tools/id-dict.py has the same cut; keep the two in step.
const PREFIX: [string, string][] = [['meny', 's'], ['meng', 'k'], ['mem', 'p'], ['men', 't'], ['me', ''], ['peny', 's'], ['peng', 'k'], ['pem', 'p'], ['pen', 't'], ['pe', ''],
  ['ber', ''], ['be', ''], ['ter', ''], ['te', ''], ['per', ''], ['ke', ''], ['se', ''], ['di', '']];
const SUFFIX = ['kan', 'an', 'i', 'nya', 'lah', 'kah', 'pun', 'ku', 'mu'];
const count = (s: string) => s.split('e').length - 1;
const LOST = new Set(['meny', 'mem', 'men', 'peny', 'pem', 'pen']);
function cuts(p: string, repl: string, rest: string): string[] {
  if (!LOST.has(p)) return repl ? [rest, repl + rest] : [rest];
  if ('aiueo'.includes(rest[0] ?? '')) return [repl + rest];
  return (p === 'men' || p === 'pen') && rest[0] === 't' ? [] : [rest];
}
function root(w: string, d: IdData, depth: number): string | null {
  const hit = d.get(w);
  if (hit) return hit;
  if (!depth) return null;
  for (const s of SUFFIX) if (w.endsWith(s) && w.length - s.length >= 4) { const r = root(w.slice(0, -s.length), d, depth - 1); if (r) return r; }
  for (const [p, repl] of PREFIX) if (w.startsWith(p)) {
    const rest = w.slice(p.length);
    for (const c of cuts(p, repl, rest)) if (c.length >= 4) { const r = root(c, d, depth - 1); if (r) return '0'.repeat(count(p)) + r; }
  }
  return null;
}
export const ePattern = (w: string, d: IdData | null): string => {
  const r = d && root(w, d, 3);
  return r && r.length === count(w) ? r : '0'.repeat(count(w));
};

// ---- spelling -> phonemes. a i u o e ə; N ŋ  Y ɲ  S ʃ  X x  C t͡ʃ  J d͡ʒ  y j; the rest as written. null: a letter that is not a-z.
const DIGRAPH: Record<string, string> = {ng: 'N', ny: 'Y', sy: 'S', kh: 'X'};
export function idPhones(word: string, d: IdData | null): string[] | null {
  const w = word.toLowerCase();
  if (!/^[a-z]+$/.test(w)) return null;
  const pat = ePattern(w, d);
  const out: string[] = [];
  let k = 0;
  for (let i = 0; i < w.length; i++) {
    const c = w[i]!, two = DIGRAPH[w.slice(i, i + 2)];
    if (two) { out.push(two); i++; }
    else if (c === 'e') out.push(pat[k++] === '1' ? 'e' : 'ə');
    else if (c === 'c') out.push('C');
    else if (c === 'j') out.push('J');
    else if (c === 'q') out.push('k');
    else if (c === 'x') out.push('k', 's');
    else out.push(c);
  }
  return out;
}

// ---- phonemes -> syllables -> kana. Rows: a i u e o (ə uses the u column)
const R = (s: string) => s.split(' ');
const ROW: Record<string, string[]> = {
  '': R('ア イ ウ エ オ'), k: R('カ キ ク ケ コ'), g: R('ガ ギ グ ゲ ゴ'), C: R('チャ チ チュ チェ チョ'), J: R('ジャ ジ ジュ ジェ ジョ'),
  t: R('タ ティ トゥ テ ト'), d: R('ダ ディ ドゥ デ ド'), p: R('パ ピ プ ペ ポ'), b: R('バ ビ ブ ベ ボ'), n: R('ナ ニ ヌ ネ ノ'), m: R('マ ミ ム メ モ'),
  y: R('ヤ イ ユ イェ ヨ'), r: R('ラ リ ル レ ロ'), l: R('ラ リ ル レ ロ'), w: R('ワ ウィ ウ ウェ ウォ'), S: R('シャ シ シュ シェ ショ'), s: R('サ シ ス セ ソ'),
  h: R('ハ ヒ フ ヘ ホ'), X: R('ハ ヒ フ ヘ ホ'), z: R('ザ ジ ズ ゼ ゾ'), f: R('ファ フィ フ フェ フォ'), v: R('ヴァ ヴィ ヴ ヴェ ヴォ'),
  N: R('ンガ ンギ ング ンゲ ンゴ'), Y: R('ニャ ニ ニュ ニェ ニョ'),
};
// a consonant before a syllable's own onset or after the vowel: the u-column kana (n, ng, ny: ン)
const CODA: Record<string, string> = {k: 'ク', g: 'グ', t: 'ト', d: 'ド', p: 'プ', b: 'ブ', n: 'ン', N: 'ン', Y: 'ン', m: 'ム', r: 'ル', l: 'ル', s: 'ス', S: 'シュ',
  X: 'フ', h: 'フ', f: 'フ', v: 'ヴ', z: 'ズ', C: 'チ', J: 'ジ', w: 'ウ', y: 'イ'};
const GEM = 'kgtdpbsfzCJ'; // a doubled consonant of these: ッ before it
const IPA: Record<string, string> = {N: 'ŋ', Y: 'ɲ', S: 'ʃ', X: 'x', C: 't͡ʃ', J: 'd͡ʒ', y: 'j', g: 'ɡ'};
const VOWEL = 'aiueoə';
const VI = (v: string) => v === 'ə' ? 2 : 'aiueo'.indexOf(v);

type Syl = {on: string[]; v: string; co: string[]};
function syllables(ph: string[]): Syl[] {
  const vs = ph.flatMap((p, i) => VOWEL.includes(p) ? [i] : []);
  if (!vs.length) return [];
  const syl: Syl[] = vs.map(i => ({on: [], v: ph[i]!, co: []}));
  syl[0]!.on = ph.slice(0, vs[0]);
  vs.forEach((vi, k) => {
    const gap = ph.slice(vi + 1, vs[k + 1] ?? ph.length);
    if (k + 1 === vs.length) { syl[k]!.co = gap; return; }
    const n = Math.min(1, gap.length); // between vowels: one consonant opens the next syllable, the rest close this one
    syl[k]!.co = gap.slice(0, gap.length - n);
    syl[k + 1]!.on = gap.slice(gap.length - n);
  });
  return syl;
}

// the kana of the onset + vowel, and of the closing consonants (the word's last k is ッ, its last h is not written, m before b p m f is ン)
function parts(x: Syl, next: Syl | undefined, last: boolean): [string, string] {
  const n = x.on.length, row = ROW[x.on[n - 1] ?? ''] ?? ROW['']!;
  const head = x.on.slice(0, -1).map(c => CODA[c] ?? '').join('') + row[VI(x.v)];
  const co = x.co.map((c, i) => {
    const after = i + 1 < x.co.length ? x.co[i + 1] : next?.on[0];
    if (last && i === x.co.length - 1) return c === 'k' ? 'ッ' : c === 'h' ? '' : CODA[c] ?? '';
    if (c === after && GEM.includes(c)) return 'ッ'; // takkan タッカン, anakku アナック
    if (c === 'm') return after && 'pbmf'.includes(after) ? 'ン' : 'ム';
    return CODA[c] ?? '';
  }).join('');
  return [head, co];
}
const ipaOf = (x: Syl) => [...x.on, x.v, ...x.co].map(p => IPA[p] ?? p).join('');

// phonemes -> kana (tools/id-check.ts runs WikiPron's reading through this too)
export const idPhonesKana = (ph: string[]): string => { const s = syllables(ph); return s.map((x, i) => parts(x, s[i + 1], i === s.length - 1).join('')).join(''); };

export function idKana(word: string, d: IdData | null): IdSyllable[] {
  const out: IdSyllable[] = [];
  for (const part of word.split('-')) {
    const ph = idPhones(part, d);
    if (!ph) return [];
    const sy = syllables(ph);
    if (!sy.length) continue; // a stuttered start without a vowel (s-saya): no kana for it
    if (out.length) out.push({kana: ' ', level: 2, cls: '', ipa: ' '});
    const level = WEAK.has(part.toLowerCase()) ? 1 : 2;
    sy.forEach((x, i) => {
      const [head, co] = parts(x, sy[i + 1], i === sy.length - 1);
      if (x.v !== 'ə') out.push({kana: head + co, level, cls: '', ipa: ipaOf(x)});
      else { // only the ə itself is underlined; its closing consonants are plain
        out.push({kana: head, level, cls: 'rs', ipa: [...x.on, 'ə'].map(p => IPA[p] ?? p).join('')});
        if (co) out.push({kana: co, level, cls: '', ipa: x.co.map(p => IPA[p] ?? p).join('')});
      }
    });
  }
  return out;
}
