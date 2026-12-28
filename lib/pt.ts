// Brazilian Portuguese to katakana: a word's IPA, then the IPA in kana (ptIpaKana below); the way of writing is in research_notes/kana-pt.md.
// The IPA comes from a model learned from Wiktionary's pronunciations (WikiPron) of the most frequent subtitle words
// (assets/pt-ipa/pt.txt, built by tools/pt-dict.py and tools/pt-model.ts), as lib/fr.ts's. WikiPron has no stress marks, so the stress
// is the spelling's: an accent mark, else the second-to-last syllable for words ending in a e o (+s) am em ens, else the last.
// The spelling's syllables are matched to the IPA's vowels from the back (stressAt). No liaison: each word is read by itself.
import {entryIpa, makeToUnits, parseModel, R, type ModelData} from './ipa-model.ts';

// level 2: the stressed syllable; na: a nasal vowel (ン); ipa: the syllable in IPA
export type PtSyllable = {kana: string; level: 1 | 2; cls: '' | 'na'; ipa: string};
export type PtData = ModelData;
export const parsePtData = parseModel;

// short words said weak in a sentence (level 1 throughout)
export const WEAK = new Set(('o a os as um uma uns umas de do da dos das em no na nos nas e que se me te lhe lhes ao aos à às com por pelo pela pelos pelas '
  + 'para pra pro mas ou lo la los las vos pros pras num numa dum duma porque').split(' '));

export const UNITS = ['ão', 'ãe', 'õe', 'ch', 'lh', 'nh', 'rr', 'ss', 'qu', 'gu', 'sc', 'sç', 'xc'];
export const toUnits = makeToUnits(UNITS);

// The entry: the exact form, then lower case, then capitalized (ALL CAPS is a shout: lower case)
function lookup(word: string, data: PtData): string | undefined {
  const lower = word.toLowerCase(), cap = word[0]!.toUpperCase() + word.slice(1).toLowerCase();
  return [word, lower, cap].find(k => data.ex.has(k));
}
// the word's IPA (no hyphen handling: ptKana does that)
export function ptIpa(word: string, data: PtData): string {
  const key = lookup(word, data) ?? word.toLowerCase();
  return entryIpa(data, toUnits, key, data.ex.get(key));
}

export function ptKana(word: string, data?: PtData | null): PtSyllable[] {
  if (!data || !word) return []; // no kana until the model is loaded
  // shortcut: a word with an apostrophe (d'água) goes to the model whole and is guessed, not split at the apostrophe; split it if real subtitles show many
  const w = word.replace(/’/g, "'");
  if (w.includes('-')) return w.split('-').filter(Boolean).flatMap(p => ptKana(p, data));
  return ptWord(w, ptIpa(w, data));
}

// a word's syllables: its IPA as kana, the stressed one (by the spelling) level 2, all level 1 for a weak word
export function ptWord(word: string, ipa: string): PtSyllable[] {
  const out = ptIpaKana(ipa), lower = word.toLowerCase();
  // a loan said with an i added after its final consonant (rock ʁɔ.ki, internet ... t͡ʃi): that i is no syllable of the spelling
  const n = out.length - (out.length > 1 && /[bcdgkpt]$/.test(lower) && out.at(-1)!.ipa.endsWith('i') ? 1 : 0);
  const at = WEAK.has(lower) ? -1 : stressAt(lower, out.slice(0, n).map(x => x.ipa.normalize('NFD').replace(/[^aɐeɛioɔuj]|j(?![aɐeɛioɔu])/g, '').replace(/^(j?[aɐeɛioɔu]).*/, '$1')));
  for (const [i, x] of out.entries()) x.level = i === at ? 2 : 1;
  return out;
}

// ---- the stress, from the spelling

const VOW = 'aeiouáàâãéêíóôõúü';
const ACCENT = 'áàâãéêíóôõú';
// the spelling's syllable nuclei (vowel groups): ão ãe õe, and a vowel with i or u after it (ai eu), or an i or u before one (ia ue), are one; two of a e o are two;
// an accented í ú after a vowel is its own; u after q or g (qu gu) is no nucleus
function nuclei(w: string): string[] {
  const out: string[] = [];
  let run = '';
  const end = () => { if (run) out.push(run); run = ''; };
  for (let i = 0; i < w.length; i++) {
    const c = w[i]!;
    if (!VOW.includes(c) || c === 'u' && 'qg'.includes(w[i - 1] ?? ' ') && VOW.includes(w[i + 1] ?? ' ')) { end(); continue; }
    const x = run.at(-1);
    if (x && !(('ãõ'.includes(x) && 'eo'.includes(c)) || 'iu'.includes(c) || 'iu'.includes(x) && 'aeoáéóâêô'.includes(c))) end();
    run += c;
  }
  end();
  return out;
}
// the IPA vowels a spelled vowel may be said as
const SAY: Record<string, string> = {a: 'aɐ', á: 'aɐ', à: 'a', â: 'ɐa', ã: 'ɐa', e: 'eɛi', é: 'eɛ', ê: 'eɛ', i: 'i', í: 'i', o: 'oɔu', ó: 'oɔ', ô: 'oɔ', õ: 'o', u: 'u', ú: 'u', ü: 'u'};
const fit = (letters: string, v: string | undefined) => !!v && [...letters].some(c => SAY[c]?.includes(v.slice(-1)));
const hasAcc = (x: string) => [...x].some(c => ACCENT.includes(c));
// the index of the stressed IPA syllable; v: the vowel of each IPA syllable (a j before it if the syllable starts with the glide: lju). The spelling's groups are matched to the IPA's vowels from the
// back, so an IPA syllable the spelling has no group for (an i in apto a.pi.tu, a hiatus split família) does not move the stress, and a hiatus
// the IPA says as one syllable (lju) or a group it has two for (li.a) is read from the IPA (a glide before the vowel: one syllable).
function stressAt(w: string, v: string[]): number {
  const g = nuclei(w), units: {at: number; acc: boolean}[] = []; // units: from the end
  let pos = v.length - 1;
  for (let i = g.length - 1; i >= 0 && pos >= 0; i--) {
    const x = g[i]!, spare = Math.max(0, pos - i); // the IPA syllables the groups before can do without
    if (pos < i && !fit(x, v[pos]) && fit(g[i - 1]!, v[pos])) continue; // two groups said as one syllable (e o in lju): this one has none
    const h = [...x].findIndex((c, j, a) => 'iu'.includes(c) && 'aeoáéóâêô'.includes(a[j + 1] ?? ' '));
    if (h >= 0 && spare && !v[pos]!.startsWith('j') && fit(x.slice(h + 1), v[pos]) && fit(x.slice(0, h + 1), v[pos - 1])) { // i or u + vowel as two syllables
      units.push({at: pos, acc: hasAcc(x.slice(h + 1))}, {at: pos - 1, acc: hasAcc(x.slice(0, h + 1))});
      pos -= 2;
      continue;
    }
    let p = pos;
    for (let q = pos; q >= pos - spare; q--) if (fit(x, v[q])) { p = q; break; }
    units.push({at: p, acc: hasAcc(x)});
    pos = p - 1;
  }
  return units.filter(u => u.acc).at(-1)?.at ?? // the first accent in the word (units run from the end): sótão ó
    units[/(?:[aeo]|[ae]s|os|am|em|ens)$/.test(w) ? 1 : 0]?.at ?? 0;
}

// ---- from IPA (the model's: no stress; a nasal vowel is a letter and U+0303; t͡ʃ d͡ʒ are one phone with a tie)

const GLIDE = ['j', 'w', 'j\u0303', 'w\u0303'];
const isV = (p: string) => 'aɐeɛioɔu'.includes(p[0]!) && !GLIDE.includes(p);
function phones(ipa: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < ipa.length; i++) {
    const ch = ipa[i]!;
    if (ch === '\u0303' || ch === 'ː') { if (ch === '\u0303' && out.length) out[out.length - 1] += ch; }
    else if (ch === '\u0361') out[out.length - 1] += ch + ipa[++i];
    else out.push(ch);
  }
  return out;
}
type Syl = {on: string[]; v: string; co: string[]};
const cluster = (a: string, b: string) => 'pbtdkɡfv'.includes(a) && b === 'ɾ' || 'pbkɡf'.includes(a) && b === 'l';

function syllables(ph: string[]): Syl[] {
  const out: Syl[] = [];
  let cs: string[] = [];
  for (const p of ph) {
    if (!isV(p)) { cs.push(p); continue; }
    const prev = out[out.length - 1];
    let n = cs.length; // how many of the consonants since the last vowel start this syllable
    if (prev) {
      const lead = GLIDE.includes(cs[0]!) ? 1 : 0; // V j V (maio), V w C (pauta): the glide ends the syllable before
      const rest = cs.slice(lead), gl = rest.length && GLIDE.includes(rest[rest.length - 1]!) ? 1 : 0, core = rest.length - gl;
      n = gl + (core >= 2 && cluster(rest[core - 2]!, rest[core - 1]!) ? 2 : Math.min(1, core));
      prev.co = cs.slice(0, cs.length - n);
    }
    out.push({on: cs.slice(cs.length - n), v: p, co: []});
    cs = [];
  }
  if (out.length) out[out.length - 1]!.co = cs;
  return out;
}

// consonant -> kana row [a, i, u, e, o]
const ROWS: Record<string, string[]> = {
  '': R('ア イ ウ エ オ'), k: R('カ キ ク ケ コ'), ɡ: R('ガ ギ グ ゲ ゴ'), t: R('タ ティ トゥ テ ト'), d: R('ダ ディ ドゥ デ ド'),
  p: R('パ ピ プ ペ ポ'), b: R('バ ビ ブ ベ ボ'), f: R('ファ フィ フ フェ フォ'), v: R('ヴァ ヴィ ヴ ヴェ ヴォ'),
  z: R('ザ ズィ ズ ゼ ゾ'), s: R('サ スィ ス セ ソ'), ʃ: R('シャ シ シュ シェ ショ'), ʒ: R('ジャ ジ ジュ ジェ ジョ'),
  j: R('ヤ イ ユ イェ ヨ'), w: R('ワ ウィ ウ ウェ ウォ'), l: R('ラ リ ル レ ロ'), ɾ: R('ラ リ ル レ ロ'), ʁ: R('ハ ヒ フ ヘ ホ'), m: R('マ ミ ム メ モ'),
  n: R('ナ ニ ヌ ネ ノ'), ɲ: R('ニャ ニ ニュ ニェ ニョ'), ʎ: R('リャ リ リュ リェ リョ'),
  't͡ʃ': R('チャ チ チュ チェ チョ'), 'd͡ʒ': R('ジャ ジ ジュ ジェ ジョ'),
};
const LONE: Record<string, string> = {p: 'プ', b: 'ブ', t: 'ト', d: 'ド', k: 'ク', ɡ: 'グ', f: 'フ', v: 'ヴ', s: 'ス', z: 'ズ', ʃ: 'シュ', ʒ: 'ジュ',
  m: 'ム', n: 'ン', ɲ: 'ニュ', 'ʎ': 'リ', l: 'ル', ɾ: 'ル', ʁ: 'ル', 't͡ʃ': 'チ', 'd͡ʒ': 'ジ', j: 'イ', w: 'ウ'};
const IDX: Record<string, number> = {a: 0, ɐ: 0, i: 1, u: 2, e: 3, ɛ: 3, o: 4, ɔ: 4};
const PLAIN = ['ア', 'イ', 'ウ', 'エ', 'オ']; // a vowel after a glide, by its row index

function sylKana(x: Syl, last: boolean): string {
  const nasal = x.v.endsWith('\u0303'), vi = IDX[x.v[0]!]!;
  const on = [...x.on], gl = on.length && GLIDE.includes(on[on.length - 1]!) ? on.pop()! : '', base = on.pop() ?? '';
  const lead = on.map(c => LONE[c] ?? '').join('');
  const row = ROWS[base] ?? ROWS['']!;
  let k: string;
  if (gl) k = base ? (gl[0] === 'w' ? row[2]! : row[1]!) + (vi === (gl[0] === 'w' ? 2 : 1) ? '' : PLAIN[vi]) : ROWS[gl[0]!]![vi]!; // quando クアンド, água アグア
  else if (last && vi === 2 && !nasal && (!x.co.length || x.co.join('') === 's') && (base === 'ʎ' || base === 'ɲ')) k = row[4]!; // trabalho トラバリョ, caminho カミニョ, filhos フィリョス
  else k = row[vi]!;
  let co = x.co, tail = '';
  // ão アォン, mãe マィン, também タンベィン (and ruins フィンス): the nasal glide is a small ォ ィ, then ン (a full イ after テ デ: tem テイン)
  const ng = co[0] === 'w\u0303' ? 'ォ' : co[0] === 'j\u0303' ? 'ィ' : '';
  if (ng) { tail = (ng === 'ィ' && /[テデ]$/.test(k) ? 'イ' : ng) + 'ン'; co = co.slice(1); } else if (nasal) tail = 'ン';
  return lead + k + tail + co.map(c => LONE[c] ?? '').join('');
}

export function ptIpaKana(ipa: string): PtSyllable[] {
  const s = syllables(phones(ipa));
  return s.map((x, i) => ({kana: sylKana(x, i === s.length - 1), level: 1, cls: x.v.endsWith('\u0303') ? 'na' : '',
    ipa: x.on.join('') + x.v + x.co.join('')}));
}
