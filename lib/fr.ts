// French to katakana: a word's IPA, then the IPA in kana (frIpaKana below); the way of writing is in research_notes/kana-fr.md.
// The IPA comes from a model learned from Wiktionary's pronunciations (WikiPron) of the most frequent subtitle words
// (assets/fr-ipa/fr.txt, built by tools/fr-dict.py and tools/fr-model.ts), as lib/de.ts's: the word is cut into spelling units
// and a context trie says each unit's phones from its neighbours; a word the trie says wrong has an entry. So every word of
// the list comes out as Wiktionary says it (as kana and stress) and any other word as the trie guesses. No liaison: each
// word is read by itself. WikiPron has no stress marks: the last syllable that is not a schwa gets level 2.
import {entryIpa, makeToUnits, parseModel, R, type ModelData} from './ipa-model.ts';

// level 2: the stressed syllable; um: y ø œ (kana has no letter for them); na: a nasal vowel (ン; the same kana as an n); ipa: the syllable in IPA
export type FrSyllable = {kana: string; level: 1 | 2; cls: '' | 'um' | 'na'; ipa: string};
export type FrData = ModelData;
export const parseFrData = parseModel;

// short words said weak in a sentence (level 1 throughout)
export const WEAK = new Set(('le la les de du des un une et à a je tu il elle on ce que qui ne pas en y se me te ma mon mes ta ton tes sa son ses '
  + "ces cet au aux ou où nous vous ils elles lui leur est es ai as c'est n'est qu'il qu'elle qu'on").split(' '));

export const UNITS = ['eau', 'ou', 'ai', 'ei', 'au', 'eu', 'œu', 'oi', 'ch', 'ph', 'gn', 'qu', 'gu', 'th', 'll', 'ss', 'tt', 'nn', 'mm', 'rr',
  'ff', 'pp', 'cc', 'dd', 'bb', 'gg', 'zz'];
export const toUnits = makeToUnits(UNITS);

// The entry: the exact form, then lower case, then capitalized (ALL CAPS is a shout: lower case)
function lookup(word: string, data: FrData): string | undefined {
  const lower = word.toLowerCase(), cap = word[0]!.toUpperCase() + word.slice(1).toLowerCase();
  return [word, lower, cap].find(k => data.ex.has(k));
}
// the word's IPA (no apostrophe or hyphen handling: frKana does that)
export function frIpa(word: string, data: FrData): string {
  const key = lookup(word, data) ?? word.toLowerCase();
  return entryIpa(data, toUnits, key, data.ex.get(key));
}

// l'homme, j'ai: the consonant joins the next word's first syllable
const ELISION: Record<string, string> = {l: 'l', j: 'ʒ', c: 's', d: 'd', qu: 'k', n: 'n', s: 's', m: 'm', t: 't',
  jusqu: 'ʒysk', lorsqu: 'lɔʁsk', puisqu: 'pɥisk', quoiqu: 'kwak', quelqu: 'kɛlk'};

export function frKana(word: string, data?: FrData | null): FrSyllable[] {
  if (!data || !word) return []; // no kana until the model is loaded
  const w = word.replace(/’/g, "'");
  // a-t-il: the t joins the next part like an elided consonant (a-t'il)
  if (w.includes('-')) return w.replace(/-t-/gi, "-t'").split('-').filter(Boolean).flatMap(p => frKana(p, data));
  const lower = w.toLowerCase(), at = lower.indexOf("'");
  let ipa: string, rest = lower;
  if (at > 0 && at < lower.length - 1 && !lookup(w, data) && ELISION[lower.slice(0, at)]) { rest = lower.slice(at + 1); ipa = ELISION[lower.slice(0, at)] + frIpa(rest, data); }
  else ipa = frIpa(w, data);
  const out = frIpaKana(ipa);
  if (WEAK.has(lower) || WEAK.has(rest)) for (const x of out) x.level = 1;
  return out;
}

// ---- from IPA (WikiPron's broad transcription without stress; a nasal vowel is a letter and U+0303)

const VOWELS = 'aɑeɛəioɔuyøœ';
const GLIDE = 'jwɥ';
const AFFRICATE = new Set(['tʃ', 'dʒ', 'dz']);
const isV = (p: string) => VOWELS.includes(p[0]!);
function phones(ipa: string): string[] {
  const out: string[] = [];
  for (const ch of ipa) {
    if (ch === '\u0303' || ch === 'ː') { if (ch === '\u0303' && out.length) out[out.length - 1] += ch; }
    else if (AFFRICATE.has(out[out.length - 1] + ch)) out[out.length - 1] += ch; // match tʃ, jazz dʒ, pizza dz: one sound
    else out.push(ch);
  }
  return out;
}
type Syl = {on: string[]; v: string; co: string[]};
const cluster = (a: string, b: string) => 'pbtdkɡfv'.includes(a) && (b === 'ʁ' || b === 'l');

function syllables(ph: string[]): Syl[] {
  const out: Syl[] = [];
  let cs: string[] = [];
  for (const p of ph) {
    if (!isV(p)) { cs.push(p); continue; }
    const prev = out[out.length - 1];
    let n = cs.length; // how many of the consonants since the last vowel start this syllable
    if (prev) {
      const gl = cs.length && GLIDE.includes(cs[cs.length - 1]!) ? 1 : 0, core = cs.length - gl;
      n = gl + (core >= 2 && cluster(cs[core - 2]!, cs[core - 1]!) ? 2 : Math.min(1, core));
      prev.co = cs.slice(0, cs.length - n);
    }
    out.push({on: cs.slice(cs.length - n), v: p, co: []});
    cs = [];
  }
  if (out.length) out[out.length - 1]!.co = cs;
  return out;
}

// consonant -> kana row [a, i, u, e, o, ü]
const ROWS: Record<string, string[]> = {
  '': R('ア イ ウ エ オ ユ'), k: R('カ キ ク ケ コ キュ'), ɡ: R('ガ ギ グ ゲ ゴ ギュ'), t: R('タ ティ トゥ テ ト テュ'), d: R('ダ ディ ドゥ デ ド デュ'),
  p: R('パ ピ プ ペ ポ ピュ'), b: R('バ ビ ブ ベ ボ ビュ'), f: R('ファ フィ フ フェ フォ フュ'), v: R('ヴァ ヴィ ヴ ヴェ ヴォ ヴュ'),
  z: R('ザ ズィ ズ ゼ ゾ ズュ'), s: R('サ スィ ス セ ソ スュ'), ʃ: R('シャ シ シュ シェ ショ シュ'), ʒ: R('ジャ ジ ジュ ジェ ジョ ジュ'),
  j: R('ヤ イ ユ イェ ヨ ユ'), l: R('ラ リ ル レ ロ リュ'), ʁ: R('ラ リ ル レ ロ リュ'), m: R('マ ミ ム メ モ ミュ'), n: R('ナ ニ ヌ ネ ノ ニュ'),
  ɲ: R('ニャ ニ ニュ ニェ ニョ ニュ'), tʃ: R('チャ チ チュ チェ チョ チュ'), dʒ: R('ジャ ジ ジュ ジェ ジョ ジュ'), dz: R('ッツァ ッツィ ッツ ッツェ ッツォ ッツュ'),
};
const LONE: Record<string, string> = {p: 'プ', b: 'ブ', t: 'ト', d: 'ド', k: 'ク', ɡ: 'グ', f: 'フ', v: 'ヴ', s: 'ス', z: 'ズ', ʃ: 'シュ', ʒ: 'ジュ',
  m: 'ム', n: 'ヌ', ɲ: 'ニュ', tʃ: 'チ', dʒ: 'ジュ', dz: 'ズ', l: 'ル', ʁ: 'ル', ŋ: 'ング', j: 'イユ', w: 'ウ', ɥ: 'ユ'};
const IDX: Record<string, number> = {a: 0, ɑ: 0, i: 1, u: 2, ə: 2, ø: 2, œ: 2, e: 3, ɛ: 3, o: 4, ɔ: 4, y: 5};
const PLAIN = ['ア', 'イ', 'ウ', 'エ', 'オ', 'ユ']; // a vowel after a glide, by its row index
const HOLD = ['p', 't', 'k', 'tʃ']; // take ッ after a short vowel at the end of a word (sec セック)
const LONGER = 'ʁvzʒɲ'; // after the last vowel they make it ー (mère メール, montagne モンターニュ)

function sylKana(x: Syl, last: boolean): string {
  const nasal = x.v.endsWith('\u0303'), b = x.v[0]!, vi = nasal ? (b === 'ɔ' ? 4 : 0) : IDX[b]!;
  const on = [...x.on], gl = on.length && GLIDE.includes(on[on.length - 1]!) ? on.pop()! : '', base = on.pop() ?? '';
  const lead = on.map(c => LONE[c] ?? '').join('');
  const row = ROWS[base] ?? ROWS['']!, tail = nasal ? 'ン' : '';
  let k: string;
  if (gl === 'j') k = base ? (vi === 5 || vi === 2 && b !== 'u' ? row[5]! : row[1]! + (nasal || vi !== 2 ? PLAIN[vi] : 'ウ')) : ROWS['j']![vi]!;
  else if (gl === 'w') {
    if (vi === 0) k = row[4]! + 'ワ'; // moi モワ, trois トロワ, moins モワン
    else if (!base) k = vi === 1 ? 'ウイ' : vi === 3 ? 'ウェ' : vi === 4 ? 'ウォ' : 'ウ';
    else k = row[2]! + PLAIN[vi === 5 ? 1 : vi]!; // Louis ルイ
    if (!base && vi === 0) k = 'ワ';
  }
  else if (gl === 'ɥ') k = (base ? row[5]! : 'ユ') + (vi === 5 ? 'イ' : PLAIN[vi]!); // nuit ニュイ, huit ユイ, duel デュエ
  else k = row[vi]!;
  k = lead + k + tail;
  if (!last) return k + x.co.map(c => LONE[c] ?? '').join('');
  const co = x.co;
  // ー after a vowel and a lone r (mère メール) or v z ʒ ɲ; not before more consonants (porte ポルト) or in loans with dʒ (jazz ジャズ)
  if (!nasal && co.length && LONGER.includes(co[0]!) && (co[0] !== 'ʁ' || co.length === 1) && base !== 'dʒ') k += 'ー';
  else if (!nasal && co.length === 1 && HOLD.includes(co[0]!)) k += 'ッ';
  return k + co.map((c, j) => {
    if (c === 'n' && co.length === 1 && 'aɑɛɔo'.includes(b) && !nasal) return 'ンヌ'; // bonne ボンヌ, Cannes カンヌ
    if (c === 'j' && !j && b === 'i') return 'ーユ'; // famille ファミーユ
    return LONE[c] ?? '';
  }).join('');
}

export function frIpaKana(ipa: string): FrSyllable[] {
  const s = syllables(phones(ipa));
  let at = s.length - 1;
  while (at > 0 && s[at]!.v === 'ə') at--;
  return s.map((x, i) => ({kana: sylKana(x, i === s.length - 1), level: i === at ? 2 : 1, cls: x.v.endsWith('\u0303') ? 'na' : /^[yøœ]$/.test(x.v) ? 'um' : '',
    ipa: x.on.join('') + x.v + x.co.join('')}));
}
