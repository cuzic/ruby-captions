// Vietnamese (Hanoi) to katakana by spelling rules, one syllable at a time. The way of writing it is in research_notes/kana-vi.md.
// A subtitle writes each syllable apart, so a token is one syllable: onset + vowels + closing consonant, and a tone mark somewhere in it (read from the NFD form, so hoà = hòa).
// cls: rs for a syllable with ơ â ư (underline, the middle vowels). The tone is a line over the kana (kana-khmer docs/tone-notation.md 3.1.1); ngã and nặng also carry ˀ.

export type ViSyllable = {kana: string; level: 1 | 2; cls: '' | 'rs'; ipa: string};

export const WEAK = new Set('là và của thì mà các những có không được này đó cho với một'.split(' '));

// 0 ngang, 1 huyền, 2 sắc, 3 hỏi, 4 ngã, 5 nặng (the order of the marks U+0300 U+0301 U+0309 U+0303 U+0323)
const MARKS = '\u0300\u0301\u0309\u0303\u0323';
const BARS = ['˧', '˨˩', '˧˥', '˧˩˧', '˧˥', '˨˩']; // the line over the kana: made to be told apart by eye
const IPA_TONES = ['˧˧', '˨˩', '˧˦', '˧˩', '˦ˀ˥', '˧˨ʔ']; // Hanoi, as WikiPron writes them (the IPA display)

// the kana with its tone line: U+E000, kana, (ˀ), U+2062 for each kana after the first, (U+2061 for the ˀ), tone letters. ㇷ゚ is one kana (U+309A is no width)
export function viLine(kana: string, tone: number): string {
  const glottal = tone >= 4, n = [...kana].filter(c => c !== '\u309A').length;
  return '\uE000' + kana + (glottal ? 'ˀ' : '') + '\u2062'.repeat(n - 1) + (glottal ? '\u2061' : '') + BARS[tone];
}

const R = (s: string) => s.split(' ');
const ROW: Record<string, string[]> = { // a i u e o
  '': R('ア イ ウ エ オ'), b: R('バ ビ ブ ベ ボ'), p: R('パ ピ プ ペ ポ'), k: R('カ キ ク ケ コ'), ch: R('チャ チ チュ チェ チョ'), z: R('ザ ジ ズ ゼ ゾ'),
  d: R('ダ ディ ドゥ デ ド'), g: R('ガ ギ グ ゲ ゴ'), h: R('ハ ヒ フ ヘ ホ'), l: R('ラ リ ル レ ロ'), m: R('マ ミ ム メ モ'), n: R('ナ ニ ヌ ネ ノ'),
  nh: R('ニャ ニ ニュ ニェ ニョ'), f: R('ファ フィ フ フェ フォ'), s: R('サ シ ス セ ソ'), t: R('タ ティ トゥ テ ト'), v: R('ヴァ ヴィ ヴ ヴェ ヴォ'),
};
const ONSET: Record<string, [string, string]> = { // spelling -> [row, IPA]
  b: ['b', 'ʔɓ'], c: ['k', 'k'], k: ['k', 'k'], q: ['k', 'kw'], kh: ['k', 'x'], ch: ['ch', 't͡ɕ'], tr: ['ch', 't͡ɕ'], d: ['z', 'z'], gi: ['z', 'z'], r: ['z', 'z'], 'đ': ['d', 'ʔɗ'],
  g: ['g', 'ɣ'], gh: ['g', 'ɣ'], ng: ['g', 'ŋ'], ngh: ['g', 'ŋ'], h: ['h', 'h'], l: ['l', 'l'], m: ['m', 'm'], n: ['n', 'n'], nh: ['nh', 'ɲ'], p: ['p', 'p'], ph: ['f', 'f'],
  s: ['s', 's'], x: ['s', 's'], t: ['t', 't'], th: ['t', 'tʰ'], v: ['v', 'v'], '': ['', 'ʔ'],
};
// the vowel letters (and what follows them in the same syllable) -> IPA; the kana is read letter by letter from the first one's column
const VIPA: Record<string, string> = {
  a: 'aː', 'ă': 'a', 'â': 'ə', e: 'ɛ', 'ê': 'e', i: 'i', y: 'i', o: 'ɔ', 'ô': 'o', 'ơ': 'əː', u: 'u', 'ư': 'ɨ',
  oo: 'ɔ', ai: 'aːj', ay: 'aj', ao: 'aːw', au: 'aw', 'âu': 'əw', 'ây': 'əj', eo: 'ɛw', 'êu': 'ew', ia: 'iə', 'iê': 'iə', 'yê': 'iə', ya: 'iə', iu: 'iw', oi: 'ɔj', 'ôi': 'oj', 'ơi': 'əːj',
  oa: 'waː', 'oă': 'wa', oe: 'wɛ', ua: 'uə', 'uâ': 'wə', 'uê': 'we', 'uă': 'wa', ueo: 'wɛw', ue: 'wɛ', 'uô': 'uə', 'uơ': 'wəː', ui: 'uj', uy: 'wi', 'ưa': 'ɨə', 'ưi': 'ɨj', 'ươ': 'ɨə', 'ưu': 'iw',
  oai: 'waːj', oay: 'waj', oeo: 'wɛw', uai: 'waːj', uay: 'waj', 'uây': 'wəj', 'uôi': 'uəj', 'ươi': 'ɨəj', 'ươu': 'iəw', 'iêu': 'iəw', 'yêu': 'iəw', 'uyê': 'wiə', uyu: 'wiw', uya: 'wiə',
};
const COL: Record<string, number> = {};
for (const [col, letters] of ['aăâ', 'iy', 'uư', 'eê', 'oôơ'].entries()) for (const c of letters) COL[c] = col;
const VK = 'アイウエオ';
const CODA: Record<string, string> = {m: 'ム', n: 'ン', ng: 'ン', c: 'ㇰ', t: 'ㇳ', p: 'ㇷ\u309A'};
const SYL = new RegExp(`^(ngh|ng|nh|ph|th|tr|ch|kh|gh|gi|[bcdđghklmnpqrstvx])?(${Object.keys(VIPA).sort((a, b) => b.length - a.length).join('|')})(ng|nh|ch|[mnctp])?$`);

export function viKana(token: string, tone = true): ViSyllable[] {
  if (token.includes('-')) { // e-mail: one token, ruby only when every part reads
    const ps = token.split('-').map(p => viKana(p, tone));
    return ps.every(p => p.length) ? ps.flat() : [];
  }
  const nfd = token.normalize('NFD');
  const marks = [...nfd].filter(c => MARKS.includes(c));
  if (marks.length > 1) return [];
  const t = marks.length ? MARKS.indexOf(marks[0]!) + 1 : 0;
  const w = nfd.replace(/[\u0300\u0301\u0303\u0309\u0323]/, '').normalize('NFC').toLowerCase();
  const m = SYL.exec(w);
  if (!m) return [];
  let on = m[1] ?? '';
  let v = m[2]!;
  const co = m[3] ?? '';
  const rest = /^[eêiy]/.test(v), front = /^[eêi]/.test(v);
  if (on === 'k' ? !rest : on === 'c' ? rest : on === 'q' ? v.length < 2 || v[0] !== 'u' : on === 'gh' || on === 'ngh' ? !front : on === 'g' ? /^[eê]/.test(v) : on === 'ng' ? front : false) return [];
  if (/^[ctp]|ch/.test(co) && t !== 2 && t !== 5) return []; // a closing stop only with the sắc and nặng tones
  if ((co === 'nh' || co === 'ch') && !/[aêiy]$/.test(v)) return [];
  if (on === 'g' && v[0] === 'i') on = 'gi'; // gì: gi is the onset, the i is the vowel
  if (on === 'gi' && (v === 'ê' || v === 'êu')) v = 'i' + v; // giêng giễu: the i is part of iê iêu
  const [row, ons] = ONSET[on]!;
  const last = v.at(-1)!;
  const closing = co === 'nh' ? (/[iyê]/.test(last) ? 'ン' : 'イン') : co === 'ch' ? (/[iyê]/.test(last) ? 'ㇰ' : 'イㇰ') : CODA[co] ?? '';
  const kv = ({'uyê': 'uê', 'ưu': 'iu', 'ươu': 'iêu', oo: 'o'} as Record<string, string>)[v] ?? v; // Nguyễn グエン (the y is not written); ưu ươu read with i (Hanoi); boong ボン
  const kana = ROW[row]![COL[kv[0]!]!] + [...kv].slice(1).map(c => VK[COL[c]!]).join('') + closing;
  const quo = on === 'q' && v === 'uô'; // quốc: WikiPron keeps the u (k u ə k̚)
  let nuc = on === 'q' && !quo ? VIPA[v.slice(1)] ?? VIPA[v]! : VIPA[v]!; // qu is kw: the u is not a vowel of its own
  let cIpa = co === 'ng' ? 'ŋ' : co === 'c' ? 'k\u031A' : co ? co + (co === 'n' || co === 'm' ? '' : '\u031A') : '';
  if (co === 'nh' || co === 'ch') { // a is short before nh ch and gets a j after it; ê reads ə j; i reads ï (inh has the plain ŋ)
    nuc = nuc.replace(/aː$/, 'a').replace(/e$/, 'əj').replace(/i$/, 'ï');
    if (/a$/.test(nuc)) nuc += 'j';
    cIpa = co === 'ch' ? 'k\u031F\u031A' : v === 'i' ? 'ŋ' : 'ŋ\u031F';
  } else if ((co === 'ng' || co === 'c') && /^[oôu]$/.test(v)) { // ong ông ung / oc ôc uc: a w, ə w, ʊ w and the labial-velar ending
    nuc = {o: 'aw', 'ô': 'əw', u: 'ʊw'}[v]!;
    cIpa = co === 'ng' ? 'ŋ\u0361m' : 'k\u0361p\u031A';
  }
  const ipa = (quo ? 'k' : ons) + nuc + cIpa + IPA_TONES[t];
  return [{kana: tone ? viLine(kana, t) : kana, level: WEAK.has(token.normalize('NFC').toLowerCase()) ? 1 : 2, cls: v === 'ưu' || v === 'ươu' ? '' : /[âơư]/.test(w) ? 'rs' : '', ipa}];
}
