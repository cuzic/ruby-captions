// German to katakana, in the usual Japanese way of writing German: a word's IPA, then the IPA in kana (deIpaKana below).
// The IPA comes from a model learned from Wiktionary's 70k most frequent subtitle words (assets/de-ipa/de.txt, built by
// tools/de-model.ts): the word is cut into spelling units (sch, ch, ie, double consonants ...), and a context trie says each
// unit's phones from the unit and its neighbours, nearest first. A word the trie says wrong has an entry in the same file:
// which units to say otherwise, or the whole IPA. So every one of the 70k words comes out as Wiktionary says it (as kana and
// stress), and any other word as the trie guesses; frequent English words Wiktionary lacks (Jack, okay) have en-kana's kana.

// level 2: the stressed syllable; um: ö ü (kana has no letter for them); ipa: the syllable in IPA
export type DeSyllable = {kana: string; level: 1 | 2; cls: '' | 'um'; ipa: string};

// short words said weak in a sentence (level 1 throughout)
export const WEAK = new Set(('der die das den dem des ein eine einen einem einer eines und oder aber ich du er sie es wir ihr mich dich sich mir dir uns '
  + 'ist bin bist sind war hat hab habe in an auf aus mit von zu bei nach für um im am zum zur vom ins ans so wie als auch noch doch mal ja '
  + 'nur schon dass wenn ob man kein keine nicht sein seine seinen seinem seiner ihre ihren ihrem ihrer mein meine meinen meinem meiner dein deine deinen deinem deiner unser unsere euer eure').split(' '));

const UNITS = ['tsch', 'sch', 'chs', 'aa', 'ee', 'oo', 'ie', 'ei', 'ai', 'ey', 'ay', 'eu', 'äu', 'au', 'ch', 'ck', 'ph', 'pf', 'qu', 'th', 'tz', 'ng', 'dt', 'ss',
  'bb', 'dd', 'ff', 'gg', 'kk', 'll', 'mm', 'nn', 'pp', 'rr', 'tt'];
const UCH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345678'; // one character a unit (the words are lower case)
export const toUnits = (w: string): string => {
  let out = '';
  for (let i = 0; i < w.length;) { const k = UNITS.findIndex(u => w.startsWith(u, i)); out += k < 0 ? w[i] : UCH[k]; i += k < 0 ? 1 : UNITS[k]!.length; }
  return out;
};
// the unit itself, then its neighbours, nearest first (^ $: the word's edges)
const OFFS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7];
export const feat = (u: string, i: number, k: number) => { const j = i + OFFS[k]!; return j < 0 ? (j === -1 ? '^' : ' ') : j >= u.length ? (j === u.length ? '$' : ' ') : u[j]!; };
// phone chunk ids as one or two characters
export const encId = (i: number) => i < 80 ? String.fromCharCode(40 + i) : String.fromCharCode(120 + Math.floor((i - 80) / 80)) + String.fromCharCode(40 + (i - 80) % 80);
const decId = (s: string, p: number): [number, number] => { const c = s.charCodeAt(p); return c < 120 ? [c - 40, p + 1] : [80 + (c - 120) * 80 + s.charCodeAt(p + 1) - 40, p + 2]; };

export type TrieNode = {c: number; kids?: Map<string, TrieNode>};
// table: the phone chunks; tree: the trie; ex: word -> its corrections (unit position + chunk id ...), '' for "as the trie says",
// "/IPA", or "=" and English syllables
export type DeData = {table: string[]; tree: TrieNode; ex: Map<string, string>};

// The file: line 1 the chunks (_ for none), line 2 the trie (id, then [feature child ...]), then "word \t entry" lines
export function parseDeData(t: string): DeData {
  const nl = t.indexOf('\n'), nl2 = t.indexOf('\n', nl + 1), s = t.slice(nl + 1, nl2);
  let p = 0;
  const node = (): TrieNode => {
    const [c, q] = decId(s, p); p = q;
    const n: TrieNode = {c};
    if (s[p] === '[') { p++; n.kids = new Map(); while (s[p] !== ']') { const f = s[p++]!; n.kids.set(f, node()); } p++; }
    return n;
  };
  const tree = node(), ex = new Map<string, string>();
  for (const line of t.slice(nl2 + 1).split('\n')) { const tab = line.indexOf('\t'); if (tab > 0) ex.set(line.slice(0, tab), line.slice(tab + 1)); }
  return {table: t.slice(0, nl).split(' ').map(c => c === '_' ? '' : c), tree, ex};
}

export function sayIds(tree: TrieNode, u: string): number[] {
  return [...u].map((_, i) => { let n = tree; for (let k = 0; n.kids; k++) { const kid = n.kids.get(feat(u, i, k)); if (!kid) break; n = kid; } return n.c; });
}
// one main stress a word: the first stays, later ones become secondary; none: the first syllable
const oneStress = (ch: string[]) => {
  let seen = false;
  const out = ch.map(c => { if (!c.includes('ˈ')) return c; if (seen) return c.replace('ˈ', 'ˌ'); seen = true; return c; });
  if (!seen && (out.join('').match(/[aɐeɛəiɪoɔuʊyʏøœ]/g)?.length ?? 0) > 1) out[0] = 'ˈ' + out[0];
  return out;
};
export function chunks(d: DeData, word: string, fix = ''): string[] {
  const ids = sayIds(d.tree, toUnits(word.toLowerCase()));
  for (let p = 0; p < fix.length;) { const at = fix.charCodeAt(p) - 48; const [c, q] = decId(fix, p + 1); ids[at] = c; p = q; }
  return oneStress(ids.map(i => d.table[i]!));
}

export function deKana(word: string, data?: DeData | null): DeSyllable[] {
  if (!data) return []; // no kana until the model is loaded
  const v = lookup(word, data)[1];
  // an English word (Jack, okay): en-kana's syllables, kana | IPA | level
  if (v?.[0] === '=') return v.slice(1).split(' ').map(x => { const [kana, ipa, l] = x.split('|'); return {kana: kana!, ipa: ipa!, level: l === '2' ? 2 : 1, cls: ''}; });
  const out = deIpaKana(deIpa(word, data));
  if (WEAK.has(word.toLowerCase())) for (const x of out) x.level = 1;
  return out;
}

// The word's IPA. The entry: the exact form, then lower case, then capitalized (a capital at a sentence start: Die is die,
// not English die); ALL CAPS is a shout, not an abbreviation
function lookup(word: string, data: DeData): [string, string | undefined] {
  const lower = word.toLowerCase(), cap = word[0]!.toUpperCase() + word.slice(1).toLowerCase(), ex = data.ex;
  const key = WEAK.has(lower) ? (ex.has(lower) ? lower : undefined) : [word.length > 1 && word === word.toUpperCase() ? '' : word, lower, cap].find(k => ex.has(k));
  return key === undefined ? [word, undefined] : [key, ex.get(key)];
}
export function deIpa(word: string, data: DeData): string {
  const [key, v] = lookup(word, data);
  return v?.[0] === '/' ? v.slice(1) : v?.[0] === '=' ? v.slice(1).split(' ').map(x => x.split('|')[1]).join('') : chunks(data, key, v).join('');
}

// ---- from IPA (Wiktionary's broad transcription: ˈ ˌ stress, ː long, ̯ non-syllabic, ̩ syllabic, ɐ̯ the r after a vowel)

type Ph = {c: string; v?: false; raw: string} | {v: true; base: string; long: boolean; diph: string; nasal: boolean; r: boolean; raw: string};
const CONS_IPA: Record<string, string> = {ɡ: 'g', g: 'g', ʁ: 'R', r: 'R', ʀ: 'R', ɹ: 'R', w: 'v', θ: 's', ð: 'z', ɲ: 'n', ʙ: 'b', ʕ: 'R'};
const VOWEL_IPA = 'aɐeɛəiɪoɔuʊyʏøœɑæʌɒɚ';

function phones(ipa: string): (Ph | 'ˈ' | 'ˌ')[] {
  const s = ipa.replace(/[ʔ.‿̪̺̑]/g, '').replace(/ŋ̍|m̩/g, 'n̩');
  const out: (Ph | 'ˈ' | 'ˌ')[] = [];
  for (let i = 0; i < s.length;) {
    const ch = s[i]!;
    if (ch === 'ˈ' || ch === 'ˌ') { out.push(ch); i++; continue; }
    if (VOWEL_IPA.includes(ch)) {
      let j = i + 1, long = false, nasal = false;
      for (; j < s.length && /[ː̃̈]/.test(s[j]!); j++) { if (s[j] === 'ː') long = true; if (s[j] === '\u0303') nasal = true; }
      let diph = '', r = false;
      // a second vowel marked non-syllabic: a diphthong (aɪ̯ aʊ̯ ɔɪ̯ ɔʏ̯), or ɐ̯: the r said as a vowel
      if (VOWEL_IPA.includes(s[j] ?? '') && s[j + 1] === '\u032F') { if (s[j] === 'ɐ') r = true; else diph = s[j]!; j += 2; }
      if (!diph && !r && s[j] === 'ɐ' && s[j + 1] === '\u032F') { r = true; j += 2; }
      out.push({v: true, base: ch === 'ɚ' ? 'ɐ' : ch, long, diph, nasal, r, raw: s.slice(i, j)});
      i = j;
      continue;
    }
    if (s[i + 1] === '\u0329') { out.push({v: true, base: 'ə', long: false, diph: '', nasal: false, r: false, raw: ''}, {c: ch, raw: s.slice(i, i + 2)}); i += 2; continue; } // n̩ l̩: -en -el
    const tie = s[i + 1] === '\u0361' ? s.slice(i, i + 3) : '';
    if (tie) { out.push({c: tie.replace('\u0361', ''), raw: tie}); i += 3; continue; }
    if (/\p{M}/u.test(ch)) { i++; continue; } // a mark we do not use
    out.push({c: CONS_IPA[ch] ?? ch, raw: ch});
    i++;
  }
  return out;
}

type ISyl = {on: string[]; v: Extract<Ph, {v: true}>; co: string[]; stress: 0 | 1 | 2; raw: string};
const LEGAL2 = /^([pbtdkgf]|pf|ʃ)[lR]$|^ʃ[mnvpt]$|^(k|ts)v$/;

function ipaSyllables(ipa: string): ISyl[] {
  const ps = phones(ipa);
  const out: ISyl[] = [];
  let cs: {c: string; raw: string}[] = [], mark: 0 | 1 | 2 = 0, markAt = -1;
  for (const p of ps) {
    if (p === 'ˈ' || p === 'ˌ') { mark = p === 'ˈ' ? 1 : 2; markAt = cs.length; continue; }
    if (!p.v) { cs.push(p); continue; }
    const prev = out[out.length - 1];
    let n = cs.length;
    if (prev) { // which of the consonants between two vowels start this syllable: after a stress mark, else the longest legal onset
      n = markAt >= 0 ? cs.length - markAt : cs.length >= 3 && cs[cs.length - 3]!.c === 'ʃ' && LEGAL2.test(cs.slice(-2).map(c => c.c).join('')) ? 3
        : cs.length >= 2 && LEGAL2.test(cs.slice(-2).map(c => c.c).join('')) ? 2 : Math.min(1, cs.length);
      prev.co = cs.slice(0, cs.length - n).map(c => c.c);
      prev.raw += cs.slice(0, cs.length - n).map(c => c.raw).join('');
    }
    const on = cs.slice(cs.length - n);
    out.push({on: on.map(c => c.c), v: p, co: [], stress: mark, raw: on.map(c => c.raw).join('') + p.raw});
    cs = []; mark = 0; markAt = -1;
  }
  const last = out[out.length - 1];
  if (last) { last.co = cs.map(c => c.c); last.raw += cs.map(c => c.raw).join(''); }
  // ŋ starting a syllable is heard as ン + ガ行: Hunger フンガー
  out.forEach((x, i) => { if (i && x.on.length === 1 && x.on[0] === 'ŋ') { out[i - 1]!.co.push('ŋ'); x.on = ['g']; } });
  if (out.length === 1) out[0]!.stress ||= 1;
  return out;
}

const ROW_IPA: Record<string, string> = {p: 'p', b: 'b', t: 't', d: 'd', k: 'k', g: 'g', f: 'f', v: 'v', s: 's', z: 'z', ʃ: 'sh', ʒ: 'j',
  ts: 'ts', tʃ: 'ch', dʒ: 'j', h: 'h', ç: 'hy', x: 'h', j: 'y', l: 'l', R: 'r', m: 'm', n: 'n', ŋ: 'g'};
// consonant -> kana row [a, i, u, e, o, ü]
const R = (s: string) => s.split(' ');
const ROWS: Record<string, string[]> = {
  '': R('ア イ ウ エ オ ユ'), k: R('カ キ ク ケ コ キュ'), g: R('ガ ギ グ ゲ ゴ ギュ'), t: R('タ ティ トゥ テ ト テュ'), d: R('ダ ディ ドゥ デ ド デュ'),
  p: R('パ ピ プ ペ ポ ピュ'), b: R('バ ビ ブ ベ ボ ビュ'), f: R('ファ フィ フ フェ フォ フュ'), v: R('ヴァ ヴィ ヴ ヴェ ヴォ ヴュ'),
  z: R('ザ ズィ ズ ゼ ゾ ズュ'), s: R('サ スィ ス セ ソ スュ'), sh: R('シャ シ シュ シェ ショ シュ'), ch: R('チャ チ チュ チェ チョ チュ'),
  ts: R('ツァ ツィ ツ ツェ ツォ ツュ'), h: R('ハ ヒ フ ヘ ホ ヒュ'), y: R('ヤ イ ユ イェ ヨ ユ'), r: R('ラ リ ル レ ロ リュ'),
  m: R('マ ミ ム メ モ ミュ'), n: R('ナ ニ ヌ ネ ノ ニュ'), l: R('ラ リ ル レ ロ リュ'),
};
const ROWS_X: Record<string, string[]> = {...ROWS, j: R('ジャ ジ ジュ ジェ ジョ ジュ'), hy: R('ヒャ ヒ ヒュ ヒェ ヒョ ヒュ')};
const LONE_IPA: Record<string, string> = {p: 'プ', b: 'プ', t: 'ト', d: 'ト', k: 'ク', g: 'ク', f: 'フ', v: 'フ', s: 'ス', z: 'ス', ʃ: 'シュ', ʒ: 'ジュ',
  ts: 'ツ', pf: 'プフ', tʃ: 'チュ', dʒ: 'ジュ', ç: 'ヒ', m: 'ム', n: 'ン', l: 'ル', R: 'ル', j: '', h: ''};
const HOLD = new Set(['p', 'b', 't', 'd', 'k', 'g', 'f', 'v', 's', 'z', 'ʃ', 'ç', 'x', 'ts', 'tʃ']); // take ッ after a short stressed vowel (not pf: Apfel アプフェル)
const IDX: Record<string, number> = {a: 0, ɐ: 0, ɑ: 0, æ: 0, ʌ: 0, ɒ: 4, e: 3, ɛ: 3, ə: 3, i: 1, ɪ: 1, o: 4, ɔ: 4, u: 2, ʊ: 2, y: 5, ʏ: 5, ø: 3, œ: 3};

export function deIpaKana(ipa: string): DeSyllable[] {
  const s = ipaSyllables(ipa);
  return s.map((x, i) => {
    const v = x.v, next = s[i + 1], last = !next;
    const pre = x.on.slice(0, -1), on = x.on[x.on.length - 1] ?? '';
    const row = ROWS_X[on === 'pf' ? 'f' : ROW_IPA[on] ?? ''] ?? ROWS['']!;
    const lead = on === 'pf' ? 'プ' : '';
    let k = pre.map(c => c === 't' ? 'ト' : c === 'd' ? 'ド' : c === 'ʃ' ? 'シュ' : c === 'ts' ? 'ツ' : c === 'pf' ? 'プフ'
      : ROWS_X[ROW_IPA[c] ?? '']?.[2] ?? LONE_IPA[c] ?? '').join('') + lead;
    if (v.diph) k += row[IDX[v.base] ?? 0] + (v.diph === 'ʊ' ? 'ウ' : 'イ');
    else if (v.nasal) k += row[v.base === 'o' ? 4 : 0] + 'ン';
    else k += row[IDX[v.base] ?? 0];
    const shortV = !v.long && !v.diph && !v.nasal && v.base !== 'ə' && v.base !== 'ɐ';
    if (v.base === 'ɐ' && !v.r) k += 'ー'; // -er: Vater ファーター
    else if (v.long && !v.nasal && !(v.r && v.base === 'a')) k += 'ー';
    if (v.r && v.base !== 'a') k += 'ア'; // hier ヒーア, ver- フェア
    else if (v.r) k += 'ー'; // war vaːɐ̯ ヴァー, strafbar -baːɐ̯ -バー (the length's ー was left out above)
    const stressed = x.stress === 1; // primary only: a secondary stress (Bahnhof's hof) stays like the rest
    // ッ / ン before the next syllable's single consonant after a short stressed vowel: Mutter ムッター, Sonne ゾンネ
    if (stressed && shortV && !x.co.length && next?.on.length === 1) {
      if (HOLD.has(next.on[0]!)) k += 'ッ'; else if (next.on[0] === 'm' || next.on[0] === 'n') k += 'ン';
    }
    // ッ before a final lone stop (mit ミット, ich イッヒ) or ts (jetzt イェッツト)
    if ((stressed || s.length === 1) && shortV && (x.co[0] === 'ts' || last && x.co.length === 1 && HOLD.has(x.co[0]!) && !/^[sz]$/.test(x.co[0]!))) k += 'ッ';
    k += x.co.map((c, j) => {
      if (c === 'x') return /[ɔo]/.test(v.base) || v.diph === 'ʊ' ? 'ホ' : /[uʊ]/.test(v.base) ? 'フ' : v.base === 'a' || v.base === 'ɑ' ? 'ハ' : 'ヒ';
      if (c === 'ŋ') return /^[kg]$/.test(x.co[j + 1] ?? next?.on[0] ?? '') ? 'ン' : 'ング';
      return LONE_IPA[c] ?? '';
    }).join('');
    return {kana: k, level: stressed ? 2 : 1, cls: /[yʏøœ]/.test(v.base) ? 'um' : '', ipa: x.raw};
  });
}
