// Arabic to katakana. Subtitles write no short vowels, so a word's reading comes from a table (assets/ar/ar.txt, built by tools/ar-dict.py from
// Wiktionary's pronunciations via WikiPron plus our own tools/ar-extra.tsv): spelling -> IPA. The way of writing it is in research_notes/kana-ar.md.
// A word is looked up as written (vowel marks and tatweel taken off, hamza as a separate mark joined by NFC), then with a prefix (و ف, ب ل ك س, ال) and a pronoun
// suffix (ك ه ها ...) taken off, which the rules here put back into the IPA, then with hamza/alif maqsura normalized. A word not in the table gets no kana (no guessing).
// cls: ka the throat consonants ʕ ħ x ɣ q (orange), rs the emphatic ones tˤ sˤ dˤ ðˤ ɫ (underline).

export type ArSyllable = {kana: string; level: 1 | 2; cls: '' | 'rs' | 'ka' | 'rs ka'; ipa: string};
export type ArData = {ex: Map<string, string>; norm: Map<string, string>; art: Map<string, string>}; // art: the reading after ال, where it differs

// strong/weak: function words are dim (level 1)
const MARKS = /[\u064B-\u0652\u0670\u0640]/g;
export const normSp = (w: string) => w.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي');
export const WEAK = new Set('في من على إلى عن ما لا يا و هل أن إن هو هي أنا أنت'.split(' ').map(normSp));

// the file: `spelling TAB IPA [TAB IPA after ال]`, in order of the spelling's frequency (then a blank line and the spellings not in the frequency list):
// a normalized spelling reads as the first (most frequent) of its spellings
export function parseArData(t: string): ArData {
  const ex = new Map<string, string>(), norm = new Map<string, string>(), art = new Map<string, string>();
  let main = true; // after the blank line: spellings not in the frequency list, never the target of a normalization
  for (const l of t.split('\n')) {
    const [w, ipa, alt] = l.split('\t');
    if (!w) { main = false; continue; }
    if (!ipa) continue;
    ex.set(w, ipa);
    if (alt) art.set(w, alt);
    const n = normSp(w);
    if (main && !norm.has(n)) norm.set(n, w);
  }
  return {ex, norm, art};
}

const find = (w: string, d: ArData): string | undefined => d.ex.has(w) ? w : d.norm.get(normSp(w));

// ---- lookup: the same order as tools/ar-dict.py (the spellings it keeps are the ones this reads)
// 1. the word whole, as written  2. with an affix taken off, the stem as written (a suffix alone, then a prefix alone, then both)  3. the same with the
// stem's hamza/alif maqsura normalized (to a spelling that is frequent in subtitles). A lone ك is not a prefix (كال only).
const SUFFIX = ['هما', 'كما', 'ها', 'هم', 'هن', 'كم', 'كن', 'نا', 'ني', 'ك', 'ه', 'ي'];
const PREFIX: Record<string, string[]> = {و: ['w', 'a'], ف: ['f', 'a'], ب: ['b', 'i'], ل: ['l', 'i'], ك: ['k', 'a'], س: ['s', 'a']};
const SUN = 'تثدذرزسشصضطظلن';
const PARSES = ['', 'و', 'ف'].flatMap(p1 => ['', 'ب', 'ل', 'ك', 'س'].flatMap(p2 => [false, true].filter(art => art || p2 !== 'ك').map(art => ({p1, p2, art, pre: p1 + p2 + (art ? (p2 === 'ل' ? 'ل' : 'ال') : '')}))))
  .sort((a, b) => a.pre.length - b.pre.length);
const isVowel = (p: string | undefined) => !!p && 'aɑæəɐiɪuʊeɛoɔɒ'.includes(p[0]!);
type Parse = {p1: string; p2: string; art: boolean; pre: string; suf: string; stem: string};
// every way to cut the word w, in the order they are tried
export function arParses(w: string): Parse[] {
  const out: Parse[] = [], none = PARSES[0]!;
  const add = (p: typeof none, suf: string) => {
    const r = w.slice(p.pre.length), stem = suf ? r.slice(0, -suf.length) : r;
    if (w.startsWith(p.pre) && (!suf || r.endsWith(suf)) && stem.length >= 2) out.push({...p, suf, stem});
  };
  for (const s of SUFFIX) add(none, s);
  for (const p of PARSES.slice(1)) add(p, '');
  for (const p of PARSES.slice(1)) for (const s of SUFFIX) add(p, s);
  return out;
}

/** Every dictionary key arLookup can try for a word (lib/wanted.ts): the word, each stem, the stem with ت as ة; with its normSp. */
export function arKeys(word: string): {key: string; norm: string}[] {
  const w = word.normalize('NFC').replace(MARKS, '');
  const keys = new Set<string>([w]);
  for (const {suf, stem} of arParses(w)) { keys.add(stem); if (suf && stem.endsWith('ت')) keys.add(stem.slice(0, -1) + 'ة'); }
  return [...keys].map(key => ({key, norm: normSp(key)}));
}

export type ArLookup = {ph: string[]; how: 'direct' | 'norm' | 'strip'; pre: string; suf: string; key: string; stem: string}; // key: the spelling of the table that was read
const LAST_MARK = /[\u064B-\u0652]+$/;
export function arLookup(word: string, d: ArData): ArLookup | null {
  const nfc = word.normalize('NFC'); // a hamza written as a separate mark joins its alif
  const tanwin = /\u064B\u0627?$/.test(nfc);
  const final = nfc.match(LAST_MARK)?.[0].match(/[\u064E\u064F\u0650\u0652]/)?.[0]; // fatha damma kasra sukun on the last letter
  const w = nfc.replace(MARKS, '');
  const tried = (get: (k: string) => string | undefined): ArLookup | null => {
    for (const {p1, p2, art, pre, suf, stem} of arParses(w)) {
      let key = get(stem), t = false;
      if (!key && suf && stem.endsWith('ت')) { key = get(stem.slice(0, -1) + 'ة'); t = !!key; }
      if (!key) continue;
      let ph = ((art && d.art.get(key)) || d.ex.get(key)!).split(' ');
      if (t) ph = [...(ph[ph.length - 1] === 'h' ? ph.slice(0, -1) : ph), 't']; // سيارة + ك: the ة is ت
      if (!art && (p1 || p2) && stem.startsWith('ال')) ph = ph[0] === 'ʔ' && ph[1] === 'a' ? ph.slice(2) : ph[0] === 'a' ? ph.slice(1) : ph; // wa + الله: the stem's own a goes
      if (art) { const f = ph[0]!; ph = SUN.includes(stem[0]!) && !isVowel(f) ? [f, ...ph] : ['l', ...ph]; if (!p1 && !p2) ph = ['ʔ', 'a', ...ph]; }
      ph = [...(PREFIX[p1] ?? []), ...(PREFIX[p2] ?? []), ...ph];
      if (suf) ph = suffix(suf, ph, stem);
      return {ph: vowelMark(ph, final, tanwin), how: 'strip', pre, suf, key, stem};
    }
    return null;
  };
  const whole = (k: string | undefined): ArLookup | null => k ? {ph: vowelMark(d.ex.get(k)!.split(' '), final, tanwin), how: k === w ? 'direct' : 'norm', pre: '', suf: '', key: k, stem: w} : null;
  return whole(d.ex.has(w) ? w : undefined) ?? tried(k => d.ex.has(k) ? k : undefined) ?? whole(find(w, d)) ?? tried(k => find(k, d));
}

// the vowel mark on the last letter (ـَ ـِ ـُ) replaces a short final vowel, ـْ drops it; tanwin ـً is an unless the reading ends in n
function vowelMark(ph: string[], mark: string | undefined, tanwin: boolean): string[] {
  const last = ph[ph.length - 1]!, short = /^[aiu]$/.test(last);
  if (tanwin && last !== 'n') return [...(isVowel(last) ? ph.slice(0, -1) : ph), 'a', 'n'];
  if (!mark || !short) return ph;
  return mark === '\u0652' ? ph.slice(0, -1) : [...ph.slice(0, -1), mark === '\u064E' ? 'a' : mark === '\u0650' ? 'i' : 'u'];
}

// a pronoun suffix put after the phonemes `ph` of a stem: hu becomes hi after i, iː, j; ي is iː (it takes the place of a short final vowel: ʕinda + ي = ʕindiː),
// but ja after a long vowel; after a consonant every pronoun but ي has the linking u (kitaːb + ka = kitaːbuka), except after the particles من عن (minka, minniː)
// إن أن لكن double the n: ʔinna + hu (ʔinnahu), ʔinnanii, ʔinniː
const PARTICLES = new Set(['من', 'عن']), INNA = {has: (s: string) => /^[وف]?(ان|لكن)$/.test(s)};
function suffix(s: string, ph: string[], stem: string): string[] {
  if (INNA.has(normSp(stem)) && ph[ph.length - 1] === 'n') ph = [...ph, 'n', ...(s === 'ي' ? [] : ['a'])];
  const last = ph[ph.length - 1]!, prev = ph[ph.length - 2];
  const glide = (last === 'j' || last === 'w') && prev === 'a'; // aj aw: ʕalaj + ka
  if (s !== 'ي' && !isVowel(last) && !glide && !PARTICLES.has(stem) && !INNA.has(normSp(stem))) ph = [...ph, 'u'];
  const l = ph[ph.length - 1]!, h = /^[iɪ]|^j$/.test(l) ? 'i' : 'u';
  const add = (...x: string[]) => [...ph, ...x];
  switch (s) {
    case 'ك': return add('k', 'a');
    case 'ه': return add('h', h);
    case 'ها': return add('h', 'aː');
    case 'هم': return add('h', h, 'm');
    case 'هن': return add('h', h, 'n', 'n', 'a');
    case 'كم': return add('k', 'u', 'm');
    case 'كن': return add('k', 'u', 'n', 'n', 'a');
    case 'نا': return add('n', 'aː');
    case 'ني': return add('n', 'iː');
    case 'ي':
      if (PARTICLES.has(stem)) return add('n', 'iː'); // منّي عنّي
      if (INNA.has(normSp(stem))) return add('iː'); // إنّي
      if (l.endsWith('ː')) return add('j', 'a');
      if (/^[aiu]$/.test(l)) return [...ph.slice(0, -1), 'iː'];
      return l === 'n' && prev === 'i' && /^[^ا]{1,2}ا/.test(stem) ? [...ph.slice(0, -2), 'iː'] : add('iː'); // ماض maːdˤin + ي = maːdˤiː (the فاعل shape: not لكن)
    case 'هما': return add('h', h, 'm', 'aː');
    default: return add('k', 'u', 'm', 'aː'); // كما
  }
}

// ---- phonemes -> syllables -> kana. Rows: a i u e o
const R = (s: string) => s.split(' ');
const ROW: Record<string, string[]> = {
  '': R('ア イ ウ エ オ'), k: R('カ キ ク ケ コ'), ɡ: R('ガ ギ グ ゲ ゴ'), t: R('タ ティ トゥ テ ト'), d: R('ダ ディ ドゥ デ ド'), p: R('パ ピ プ ペ ポ'), b: R('バ ビ ブ ベ ボ'),
  n: R('ナ ニ ヌ ネ ノ'), m: R('マ ミ ム メ モ'), r: R('ラ リ ル レ ロ'), s: R('サ スィ ス セ ソ'), z: R('ザ ズィ ズ ゼ ゾ'), ʃ: R('シャ シ シュ シェ ショ'),
  'd͡ʒ': R('ジャ ジ ジュ ジェ ジョ'), f: R('ファ フィ フ フェ フォ'), v: R('ヴァ ヴィ ヴ ヴェ ヴォ'), h: R('ハ ヒ フ ヘ ホ'), w: R('ワ ウィ ウ ウェ ウォ'), j: R('ヤ イ ユ イェ ヨ'),
};
// the phoneme to its row, and the class it gets
const ALIAS: Record<string, [string, string]> = {
  l: ['r', ''], ɫ: ['r', 'rs'], 'lˤ': ['r', 'rs'], q: ['k', 'ka'], x: ['h', 'ka'], ħ: ['h', 'ka'], ɣ: ['ɡ', 'ka'], ʕ: ['', 'ka'], ʔ: ['', ''],
  θ: ['s', ''], ð: ['z', ''], 'tˤ': ['t', 'rs'], 'sˤ': ['s', 'rs'], 'dˤ': ['d', 'rs'], 'ðˤ': ['z', 'rs'], 'd͡z': ['z', ''], ɾ: ['r', ''],
};
const alias = (c: string): [string, string] => ALIAS[c] ?? [c, ''];
const LONE: Record<string, string> = {b: 'ブ', t: 'ト', d: 'ド', k: 'ク', ɡ: 'グ', p: 'プ', f: 'フ', v: 'ヴ', m: 'ム', n: 'ン', r: 'ル', s: 'ス', z: 'ズ', ʃ: 'シュ', 'd͡ʒ': 'ジュ', h: 'フ', w: 'ウ', j: 'イ'};
const VI = (v: string) => 'aɑæəɐ'.includes(v[0]!) ? 0 : 'iɪ'.includes(v[0]!) ? 1 : 'uʊ'.includes(v[0]!) ? 2 : 'eɛ'.includes(v[0]!) ? 3 : 'oɔɒ'.includes(v[0]!) ? 4 : -1;
const SMALL = ['ャ', '', 'ュ', 'ェ', 'ョ'];

// a doubled consonant WikiPron writes with ː (bː) is two; every token must be known
function clean(ph: string[]): string[] | null {
  const out: string[] = [];
  for (const t of ph) {
    if (t === '‿') continue;
    if (VI(t) >= 0) { out.push(t); continue; }
    const c = t.replace(/ː$/, '');
    if (!(c in ROW) && !(c in ALIAS)) return null;
    out.push(c);
    if (c !== t) out.push(c);
  }
  return out;
}

type Syl = {on: string[]; v: string; co: string[]};
function syllables(ph: string[]): Syl[] {
  const vs = ph.flatMap((p, i) => VI(p) >= 0 ? [i] : []);
  if (!vs.length) return [];
  const syl: Syl[] = vs.map(i => ({on: [], v: ph[i]!, co: []}));
  syl[0]!.on = ph.slice(0, vs[0]);
  vs.forEach((vi, k) => {
    const gap = ph.slice(vi + 1, vs[k + 1] ?? ph.length);
    if (k + 1 === vs.length) { syl[k]!.co = gap; return; }
    syl[k]!.co = gap.slice(0, Math.max(0, gap.length - 1)); // the last consonant starts the next syllable
    syl[k + 1]!.on = gap.slice(-1);
  });
  return syl;
}

const lead = (c: string) => LONE[alias(c)[0]] ?? ''; // a consonant before another in an onset: the u-row kana
function sylKana(x: Syl, next?: Syl): string {
  const vi = VI(x.v), n = x.on.length;
  const head = (ROW[n ? alias(x.on[n - 1]!)[0] : ''] ?? ROW['']!)[vi]! + (x.v.endsWith('ː') ? 'ー' : '');
  const nx = next?.on[0];
  const co = x.co.map((c, i) => {
    const b = alias(c)[0], after = i + 1 < x.co.length ? x.co[i + 1] : nx;
    const ab = after && alias(after)[0];
    if (b === 'm') return ab && 'bm'.includes(ab) ? 'ン' : 'ム';
    if (after === c && c !== 'ʕ') return b === 'n' ? 'ン' : b === 'j' || b === 'w' ? LONE[b]! : 'ッ'; // a doubled consonant: ッ (nasals ン; the glides just twice)
    if (c === 'ʔ') return 'ッ';
    if (c === 'ʕ') { // ʕ closing a syllable: the vowel again after a short vowel, ア after a long vowel or a consonant; small at the end of the word
      const a = i === 0 && !x.v.endsWith('ː') ? vi : 0;
      return !next && i === x.co.length - 1 ? 'ァィゥェォ'[a]! : 'アイウエオ'[a]!;
    }
    return LONE[b] ?? '';
  }).join('');
  return x.on.slice(0, -1).map(lead).join('') + head + co;
}

const ipaOf = (x: Syl) => x.on.join('') + x.v + x.co.join('');
export const arIpaKana = (ph: string[]): string => { const s = syllables(clean(ph) ?? []); return s.map((x, i) => sylKana(x, s[i + 1])).join(''); };

export function arKana(word: string, data?: ArData | null): ArSyllable[] {
  if (!data || !word) return []; // no kana until the table is loaded
  const f = arLookup(word, data);
  const ph = f && clean(f.ph);
  if (!ph) return [];
  const weak = WEAK.has(normSp(word.normalize('NFC').replace(MARKS, '')));
  const sy = syllables(ph);
  return sy.map((x, i) => {
    const all = [...x.on, ...x.co];
    const cls = [all.some(c => alias(c)[1] === 'rs') && 'rs', all.some(c => alias(c)[1] === 'ka') && 'ka'].filter(Boolean).join(' ') as ArSyllable['cls'];
    return {kana: sylKana(x, sy[i + 1]), level: weak ? 1 : 2, cls, ipa: ipaOf(x)};
  });
}
