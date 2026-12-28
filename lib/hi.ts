// Hindi (Devanagari) to katakana by spelling rules (no dictionary): spelling -> phonemes (schwa deletion) -> syllables -> kana.
// The way of writing it is in research_notes/kana-hi.md. No stress in Hindi: only the weak words (postpositions ...) are dim (level 1).
// cls: rs the retroflex (underline), ka the aspirated (orange), as the Chinese and Korean ones.

export type HiSyllable = {kana: string; level: 1 | 2; cls: '' | 'rs' | 'ka' | 'rs ka'; ipa: string};

export const WEAK = new Set('का के की को में से ने पर है हैं तो भी ही'.split(' '));
// spelling and reading differ (the pronouns)
const EXC: Record<string, string[]> = {यह: ['j', 'eː'], वह: ['ʋ', 'oː']};

// ---- spelling -> phonemes. A phoneme is a string as WikiPron writes it: t̪ d̪ ʈ ɖ ɳ ɽ ʂ ʃ ʋ ɦ, aspirated ʰ ʱ, a nasal vowel with U+0303.
const CONS: Record<string, string> = {
  क: 'k', ख: 'kʰ', ग: 'ɡ', घ: 'ɡʱ', ङ: 'ŋ', च: 't͡ʃ', छ: 't͡ʃʰ', ज: 'd͡ʒ', झ: 'd͡ʒʱ', ञ: 'ɲ', ट: 'ʈ', ठ: 'ʈʰ', ड: 'ɖ', ढ: 'ɖʱ', ण: 'ɳ',
  त: 't̪', थ: 't̪ʰ', द: 'd̪', ध: 'd̪ʱ', न: 'n', प: 'p', फ: 'f', ब: 'b', भ: 'bʱ', म: 'm', य: 'j', र: 'ɾ', ल: 'l', ळ: 'ɭ', व: 'ʋ', श: 'ʃ', ष: 'ʂ', स: 's', ह: 'ɦ',
};
const NUKTA: Record<string, string> = {क: 'q', ख: 'x', ग: 'ɣ', ज: 'z', ड: 'ɽ', ढ: 'ɽʱ', फ: 'f', य: 'j'};
const INDEP: Record<string, [string, boolean]> = {अ: ['ə', false], आ: ['ɑ', true], इ: ['ɪ', false], ई: ['i', true], उ: ['ʊ', false], ऊ: ['u', true],
  ए: ['e', true], ऐ: ['ɛ', true], ओ: ['o', true], औ: ['ɔ', true], ऑ: ['ɔ', false], ऍ: ['ɛ', false]};
const MATRA: Record<string, [string, boolean]> = {'ा': ['ɑ', true], 'ि': ['ɪ', false], 'ी': ['i', true], 'ु': ['ʊ', false], 'ू': ['u', true],
  'े': ['e', true], 'ै': ['ɛ', true], 'ो': ['o', true], 'ौ': ['ɔ', true], 'ॉ': ['ɔ', false], 'ॅ': ['ɛ', false]};
// the nasal an anusvara is before a stop: by the place of that stop
const PLACE = (c: string) => 'कखगघ'.includes(c) ? 'ŋ' : 'चछजझ'.includes(c) ? 'ɲ' : 'टठडढ'.includes(c) ? 'ɳ' : 'तथदधन'.includes(c) ? 'n' : 'm';
const isStop = (c: string | undefined) => !!c && c >= 'क' && c <= 'म';

// anu: the nasal an anusvara made after a long vowel; for schwa deletion it counts with that vowel (हांफते)
type Item = {c: boolean; b: string; long?: boolean; nasal?: boolean; inh?: boolean; anu?: boolean};
const str = (x: Item) => x.c ? x.b : x.b + (x.nasal ? '\u0303' : '') + (x.long ? 'ː' : '');
const NUK = '\u093C', VIR = '्';
const PRE = 'कखगजडढफय'; // U+0958..095F: क़ ख़ ग़ ज़ ड़ ढ़ फ़ य़

export function hiPhones(word: string): string[] | null {
  const w = word.replace(/[\u200C\u200D]/g, '').replace(/[\u0958-\u095F]/g, c => PRE[c.charCodeAt(0) - 0x958]! + NUK); // the nukta letters in one piece or as letter + nukta
  if (EXC[w]) return EXC[w]!;
  const it: Item[] = [];
  let host = false; // the last item is a consonant still waiting for a vowel
  const flush = () => { if (host) it.push({c: false, b: 'ə', inh: true}); host = false; };
  const cons = (b: string) => { flush(); it.push({c: true, b}); host = true; };
  const nasalize = () => { flush(); const v = it[it.length - 1]; if (!v || v.c) return false; v.nasal = true; v.inh = false; return true; };
  for (let i = 0; i < w.length; i++) {
    const ch = w[i]!, nx = w[i + 1];
    if (ch === 'ज' && nx === VIR && w[i + 2] === 'ञ') { cons('ɡ'); host = false; cons('j'); i += 2; }
    else if (CONS[ch]) { if (nx === NUK) { if (!NUKTA[ch]) return null; cons(NUKTA[ch]!); i++; } else cons(ch === 'व' && w[i - 1] === VIR ? 'w' : CONS[ch]!); } // w: a व written in a conjunct (स्व), which kana writes with the wa row
    else if (INDEP[ch]) { flush(); it.push({c: false, b: INDEP[ch]![0], long: INDEP[ch]![1]}); }
    else if (MATRA[ch]) { if (!host) return null; host = false; it.push({c: false, b: MATRA[ch]![0], long: MATRA[ch]![1]}); }
    else if (ch === 'ऋ') { cons('ɾ'); host = false; it.push({c: false, b: 'ɪ'}); }
    else if (ch === 'ृ') { if (!host) return null; host = false; it.push({c: true, b: 'ɾ'}, {c: false, b: 'ɪ'}); } // the vowel sign of ऋ: कृपया krɪpjɑː
    else if (ch === VIR) { if (!host) return null; host = false; }
    else if (ch === 'ं') { if (isStop(nx)) { flush(); const pv = it[it.length - 1]; it.push({c: true, b: PLACE(nx!), anu: !!pv && !pv.c && !!pv.long}); } else if (!nasalize()) return null; }
    else if (ch === 'ँ') { if (!nasalize()) return null; }
    else if (ch === 'ः') { flush(); it.push({c: true, b: 'ɦ'}); }
    else return null; // digits, punctuation, other scripts: no kana
  }
  // an ə left hanging (a word ending in a virama keeps no vowel)
  flush();
  if (!it.some(x => !x.c)) return null;
  // schwa deletion, from the right. final: dropped (WikiPron writes ᵊ, a very weak a), but kept after a conjunct that ends in y r v (सत्य, पुत्र, विश्व); not after धर्म, दोस्त. inside: V C ə C V loses the ə.
  const vow = (y: Item | undefined) => !!y && (!y.c || !!y.anu);
  for (let i = it.length - 1; i >= 0; i--) {
    const x = it[i]!;
    if (!x.inh) continue;
    const fin = i === it.length - 1;
    const drop = fin ? it.some((y, j) => j !== i && !y.c) && !(it[i - 2]?.c && /^[jɾʋw]/.test(it[i - 1]!.b))
      : vow(it[i - 2]) && it[i + 1]!.c && it[i + 2] !== undefined && !it[i + 2]!.c;
    if (drop) it.splice(i, 1);
  }
  return it.map(str);
}

// ---- phonemes -> syllables -> kana. Rows: a i u e o
const R = (s: string) => s.split(' ');
const ROW: Record<string, string[]> = {
  '': R('ア イ ウ エ オ'), k: R('カ キ ク ケ コ'), ɡ: R('ガ ギ グ ゲ ゴ'), 't͡ʃ': R('チャ チ チュ チェ チョ'), 'd͡ʒ': R('ジャ ジ ジュ ジェ ジョ'),
  t: R('タ ティ トゥ テ ト'), d: R('ダ ディ ドゥ デ ド'), p: R('パ ピ プ ペ ポ'), b: R('バ ビ ブ ベ ボ'), n: R('ナ ニ ヌ ネ ノ'), m: R('マ ミ ム メ モ'),
  j: R('ヤ イ ユ イェ ヨ'), ɾ: R('ラ リ ル レ ロ'), ʋ: R('ヴァ ヴィ ヴ ヴェ ヴォ'), w: R('ワ ウィ ウ ウェ ウォ'), ʃ: R('シャ シ シュ シェ ショ'),
  s: R('サ スィ ス セ ソ'), ɦ: R('ハ ヒ フ ヘ ホ'), z: R('ザ ズィ ズ ゼ ゾ'), f: R('ファ フィ フ フェ フォ'),
};
// the phoneme without its aspiration, to a row
const ALIAS: Record<string, string> = {q: 'k', ɣ: 'ɡ', ʒ: 'd͡ʒ', 't̪': 't', ʈ: 't', 'd̪': 'd', ɖ: 'd', ŋ: 'n', ɲ: 'n', ɳ: 'n', l: 'ɾ', ɭ: 'ɾ', ɽ: 'ɾ', ʂ: 'ʃ', x: 'ɦ'};
const LONE: Record<string, string> = {k: 'ク', ɡ: 'グ', 't͡ʃ': 'チュ', 'd͡ʒ': 'ジュ', t: 'ト', d: 'ド', p: 'プ', b: 'ブ', n: 'ン', m: 'ム', j: 'イ', ɾ: 'ル',
  ʋ: 'ヴ', ʃ: 'シュ', s: 'ス', ɦ: 'フ', z: 'ズ', f: 'フ'};
const base = (p: string) => { const b = p.replace(/[ʰʱᵊ]/g, '').replace('w', 'ʋ'); return ALIAS[b] ?? b; };
const VI = (v: string) => 'əɑaɪiʊuɛeæoɔ'.indexOf(v[0]!) < 0 ? -1 : ({ə: 0, ɑ: 0, a: 0, ɪ: 1, i: 1, ʊ: 2, u: 2, ɛ: 3, e: 3, æ: 3, o: 4, ɔ: 4} as Record<string, number>)[v[0]!]!;
const SMALL = ['ャ', '', 'ュ', 'ェ', 'ョ'], BIG = ['ヤ', '', 'ユ', 'イェ', 'ヨ'];
// a consonant alone in a syllable's onset: ヌ (not ン) for n, as LONE for the rest
const LEAD = (c: string) => base(c) === 'n' ? 'ヌ' : LONE[base(c)] ?? '';
const isV = (p: string) => VI(p) >= 0;

type Syl = {on: string[]; v: string; co: string[]};
function syllables(ph: string[]): Syl[] {
  const vs = ph.flatMap((p, i) => isV(p) ? [i] : []);
  const syl: Syl[] = vs.map(i => ({on: [], v: ph[i]!, co: []}));
  if (!vs.length) return [];
  syl[0]!.on = ph.slice(0, vs[0]);
  vs.forEach((vi, k) => {
    const gap = ph.slice(vi + 1, vs[k + 1] ?? ph.length);
    if (k + 1 === vs.length) { syl[k]!.co = gap; return; }
    // the next onset: the last consonant, with the one before it when that is y or v (क्या, स्व); the rest is this syllable's coda
    const n = gap.length > 1 && /^[jʋw]/.test(gap[gap.length - 1]!) ? 2 : Math.min(1, gap.length);
    syl[k]!.co = gap.slice(0, gap.length - n);
    syl[k + 1]!.on = gap.slice(gap.length - n);
  });
  return syl;
}

function sylKana(x: Syl, next?: Syl): string {
  const vi = VI(x.v), n = x.on.length, last = x.on[n - 1];
  let lead: string, head: string;
  if (!n) { lead = ''; head = ROW['']![vi]!; }
  else if (n > 1 && last === 'w') { lead = x.on.slice(0, -1).map(LEAD).join(''); head = ROW.w![vi]!; } // स्व スワ
  else if (n > 1 && base(last!) === 'j') { // क्या キャ
    lead = x.on.slice(0, -2).map(LEAD).join('');
    const i1 = (ROW[base(x.on[n - 2]!)] ?? ROW['']!)[1]!;
    head = i1 + (i1.length === 1 ? SMALL : BIG)[vi]; // only a one-kana イ row takes a small ャュョ (キャ), the others a big one (ディヤ)
  } else { lead = x.on.slice(0, -1).map(LEAD).join(''); head = (ROW[base(last!)] ?? ROW['']!)[vi]!; }
  if (x.v.includes('ː')) head += 'ー';
  if (x.v.includes('\u0303')) head += 'ン';
  const nx = next?.on[0] && base(next.on[0]);
  const co = x.co.map((c, i) => {
    const b = base(c), after = i + 1 < x.co.length ? base(x.co[i + 1]!) : nx;
    if (b === 'm') return after && 'pbmf'.includes(after) ? 'ン' : 'ム';
    if (i === x.co.length - 1 && after === b) return 'nmŋɲɳ'.includes(b) ? 'ン' : 'ッ'; // a double consonant: ッ (nasals: ン)
    return LONE[b] ?? '';
  }).join('');
  return lead + head + co;
}

const ipaOf = (x: Syl) => (x.on.join('') + x.v + x.co.join('')).replace(/w/g, 'ʋ');
export const hiIpa = (ph: string[]): string => syllables(ph).map(ipaOf).join('');
export const hiIpaKana = (ph: string[]): string => { const s = syllables(ph); return s.map((x, i) => sylKana(x, s[i + 1])).join(''); };

export function hiKana(word: string): HiSyllable[] {
  const ph = hiPhones(word);
  if (!ph) return [];
  const weak = WEAK.has(word.replace(/[\u200C\u200D]/g, ''));
  const sy = syllables(ph);
  return sy.map((x, i) => {
    const all = [...x.on, ...x.co].join('');
    const cls = [/[ʈɖɳɽʂ]/.test(all) && 'rs', /[ʰʱ]/.test(all) && 'ka'].filter(Boolean).join(' ') as HiSyllable['cls'];
    return {kana: sylKana(x, sy[i + 1]), level: weak ? 1 : 2, cls, ipa: ipaOf(x)};
  });
}
