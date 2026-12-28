// Thai to katakana. The way of writing it is in research_notes/kana-th.md.
// The text has no spaces between words: a dictionary cuts it into words (fewest words), each word is read by spelling rules (consonant class, vowel, final, tone mark)
// into syllables written as WikiPron writes them (`k a p̚ ˦˥`), an exception table gives the readings the rules miss, and the IPA becomes kana.
// The tone is a line over the kana (kana-khmer docs/tone-notation.md 3.1.1). cls: rs for a syllable with ɯ or ɤ (underline, the middle vowels).
// tools/th-dict.ts calls thSpell / thReadText to build the exception table, so the rules live only here.

export type ThSyllable = {kana: string; level: 1 | 2; cls: '' | 'rs'; ipa: string};
export type ThData = {words: Set<string>; exc: Map<string, string>; max: number};

// words.txt: one word per line; exc.tsv: `word TAB IPA` (the IPA of WikiPron: phones and the tone of each syllable, spaces between). An exception word is a dictionary word too.
export function parseThData(words: string, exc: string): ThData {
  const w = new Set(words.split('\n').filter(Boolean));
  const e = new Map<string, string>();
  for (const l of exc.split('\n')) { const [k, v] = l.split('\t'); if (k && v) { e.set(k, v); w.add(k); } }
  return {words: w, exc: e, max: [...w].reduce((m, x) => Math.max(m, x.length), 0)};
}

// ---- the tone line: U+E000, kana (with ʰ), U+2062 per kana after the first (ʰ and U+309A of ㇷ゚ are no width), U+2063 per ʰ, Chao letters
const BARS: Record<string, string> = {'˧': '˧', '˨˩': '˨˩', '˥˩': '˥˩', '˦˥': '˦˥', '˩˩˦': '˩˦'}; // WikiPron's tone -> the line (2 points; IPA display keeps WikiPron's)
export function thLine(kana: string, tone: string): string {
  const cs = [...kana], n = cs.filter(c => c !== '\u309A' && c !== 'ʰ').length;
  return '\uE000' + kana + '\u2062'.repeat(n - 1) + '\u2063'.repeat(cs.length - cs.filter(c => c !== 'ʰ').length) + (BARS[tone] ?? tone);
}

// ---- spelling -> syllables
const IN: Record<string, string> = {}; // initial consonant -> phone
for (const [cs, p] of [['ก', 'k'], ['ขฃคฅฆ', 'kʰ'], ['ง', 'ŋ'], ['จ', 't͡ɕ'], ['ฉชฌ', 't͡ɕʰ'], ['ซศษส', 's'], ['ญย', 'j'], ['ฎด', 'd'], ['ฏต', 't'], ['ฐฑฒถทธ', 'tʰ'], ['ณน', 'n'],
  ['บ', 'b'], ['ป', 'p'], ['ผพภ', 'pʰ'], ['ฝฟ', 'f'], ['ม', 'm'], ['ร', 'r'], ['ลฬ', 'l'], ['ว', 'w'], ['หฮ', 'h'], ['อ', 'ʔ']] as const) for (const c of cs) IN[c] = p;
const FIN: Record<string, string> = {}; // final consonant -> phone (ห ฮ อ are never finals)
for (const [cs, p] of [['กขฃคฅฆ', 'k̚'], ['ง', 'ŋ'], ['จฉชฌซศษสฎดฏตฐฑฒถทธ', 't̚'], ['ญณนรลฬ', 'n'], ['บปผพภฝฟ', 'p̚'], ['ม', 'm'], ['ย', 'j'], ['ว', 'w']] as const) for (const c of cs) FIN[c] = p;
const CLS = (c: string) => 'กจฎฏดตบปอ'.includes(c) ? 'm' : 'ขฃฉฐถผฝศษสห'.includes(c) ? 'h' : 'l'; // mid, high, low class
const SON = 'งญนมยรลว';
const VM = 'ะัาำิีึืุู็';
const LEAD = 'เแโใไ';
const TONES = '\u0E48\u0E49\u0E4A\u0E4B'; // ่ ้ ๊ ๋
const STOP = new Set(['k̚', 't̚', 'p̚']);

// the tone: class, live (a long vowel with no final, or a final m n ŋ j w) or dead, long vowel, tone mark
function toneOf(cls: string, live: boolean, long: boolean, mark: string): string {
  if (mark === '\u0E4A') return '˦˥';
  if (mark === '\u0E4B') return '˩˩˦';
  if (mark === '\u0E48') return cls === 'l' ? '˥˩' : '˨˩';
  if (mark === '\u0E49') return cls === 'l' ? '˦˥' : '˥˩';
  if (live) return cls === 'h' ? '˩˩˦' : '˧';
  return cls !== 'l' ? '˨˩' : long ? '˥˩' : '˦˥';
}

// A word's spelling -> syllables `k a p̚ ˦˥`; null when the spelling is not one the rules read.
export const thSpell = (word: string): string[] | null => spell(word)?.syl ?? null;
function spell(word: string): {syl: string[]; silent: boolean[]} | null {
  const cs: string[] = [], tm: string[] = []; // tm[i]: the tone mark that stood after cs[i]
  for (const ch of word) {
    if (TONES.includes(ch)) { if (cs.length) tm[cs.length - 1] ??= ch; continue; }
    if (ch === '\u0E4C') { // ์: the letter and the vowel marks on it are silent; so is a consonant with no vowel right before it, after a final (จันทร์ ศาสตร์)
      while (cs.length && 'ัิีึืุู็'.includes(cs.at(-1)!)) cs.pop();
      cs.pop();
      if (cs.length > 2 && IN[cs.at(-1)!] && IN[cs.at(-2)!] && 'ัาิีึืุู็'.includes(cs.at(-3)!)) cs.pop(); // only a final after a vowel (วงศ์ keeps its ง)
      tm.length = Math.min(tm.length, cs.length);
      continue;
    }
    cs.push(ch);
  }
  const n = cs.length, out: {ph: string[]; tone: string; glot: boolean; silent: boolean}[] = [];
  const cons = (x?: string) => x !== undefined && IN[x] !== undefined;
  const vm = (x?: string) => x !== undefined && VM.includes(x);
  const lead = (x?: string) => x !== undefined && LEAD.includes(x);
  // a consonant that starts a syllable with the vowel after it (a vowel mark, or a vowel-less ending pair as in ขนม)
  // two consonants read as one onset (kr kl kw ...); with a vowel in front the pair may end the word (แปล ใกล้)
  const cluster = (r: number, ld: string) => {
    const a = cs[r], b = cs[r + 1], c = cs[r + 2];
    return a !== undefined && b !== undefined && (c !== undefined ? !lead(c) : ld !== '')
      && ((b === 'ร' && 'กขคตปผพ'.includes(a) && c !== 'ร' && !(ld && a === 'ผ')) || (b === 'ล' && 'กขคปผพ'.includes(a))
        || (b === 'ว' && 'กขค'.includes(a) && (vm(c) || (ld !== '' && c !== undefined) || (c === undefined && (ld === 'ไ' || ld === 'ใ')))));
  };
  const head = (r: number) => cons(cs[r]) && (vm(cs[r + 1]) || (cons(cs[r + 1]) && cs[r + 2] === undefined) || (cs[r + 1] === 'อ' && cons(cs[r + 2])) || cluster(r, ''));
  let p = 0, carry = '';
  while (p < n) {
    const start = p;
    const ld = lead(cs[p]) ? cs[p++]! : '';
    const c1 = cs[p];
    if (c1 === undefined || (IN[c1] === undefined && c1 !== 'ฤ')) return null;
    const c2 = cs[p + 1], c3 = cs[p + 2];
    let init: string[], plain = false;
    let v: string[] = [], long = false, fin = '', done = false, silent = false, needF = false, nuc = false;
    if (c1 === 'ฤ') { init = ['r']; v = ['ɯ']; p++; silent = nuc = true; if (cs[p] === 'ๅ') { v = ['ɯː']; long = true; p++; } }
    else if (c1 === 'ห' && c2 && SON.includes(c2) && ((ld && !(c2 === 'ว' && c3 === undefined && ld !== 'ไ' && ld !== 'ใ')) ? true : ld ? false : c3 !== undefined && !lead(c3) && (c2 !== 'ว' || vm(c3)))) { init = [IN[c2]!]; p += 2; } // ห before a low sonorant is silent (not in หวง: CวF)
    else if (c1 === 'อ' && c2 === 'ย' && (c3 === 'า' || c3 === 'ู')) { init = ['j']; p += 2; } // อย่า อยู่ อยาก
    else if (cluster(p, ld)) { init = [IN[c1]!, IN[c2!]!]; p += 2; }
    else if (c2 === 'ร' && c3 !== undefined && c3 !== 'ร' && !lead(c3) && 'จซศส'.includes(c1)) { init = [IN[c1]!]; p += 2; } // จร ซร ศร สร: the ร is not read
    else if (c2 === 'ร' && c3 !== undefined && c3 !== 'ร' && !lead(c3) && c1 === 'ท') { init = ['s']; p += 2; } // ทร is s
    else { init = [IN[c1]!]; p++; plain = true; }
    let cls = c1 === 'ฤ' ? 'l' : CLS(c1);
    if (plain && !ld && carry && SON.includes(c1)) cls = carry; // after a syllable with an unwritten a, a low sonorant takes the class of the consonant before it (ขนม ตลาด)
    if (!nuc) {
      const t = cs[p];
      const set = (x: string[], l: boolean, d = false, f = '') => { v = x; long = l; done = d; fin = f; };
      if (ld === '') {
        if (t === 'ะ') { set(['a'], false, true); p++; }
        else if (t === 'ั') {
          p++;
          if (cs[p] === 'ว') { p++; set(['u', 'a̯'], true); if (cs[p] === 'ะ') { p++; set(['u', 'a̯'], false, true); } }
          else { set(['a'], false); needF = true; }
        }
        else if (t === 'า') { set(['aː'], true); p++; }
        else if (t === 'ำ') { set(['a'], false, true, 'm'); p++; }
        else if (t === 'ิ') { set(['i'], false); p++; }
        else if (t === 'ี') { set(['iː'], true); p++; }
        else if (t === 'ึ') { set(['ɯ'], false); p++; }
        else if (t === 'ื') { set(['ɯː'], true); p++; if (cs[p] === 'อ') p++; }
        else if (t === 'ุ') { set(['u'], false); p++; }
        else if (t === 'ู') { set(['uː'], true); p++; }
        else if (t === '็') { set(['ɔ'], false); p++; if (cs[p] === 'อ') p++; }
        else if (t === 'อ') { set(['ɔː'], true); p++; }
        else if (t === 'ว' && !vm(cs[p + 1])) { set(['u', 'a̯'], true); p++; } // CวF
        else if (t === 'ฤ') { init = [...init, 'r']; set(['i'], false); p++; } // กฤ
        else if (t === 'ร' && cs[p + 1] === 'ร') { // C + รร
          p += 2; set(['a'], false);
          if (!(cons(cs[p]) && FIN[cs[p]!] !== undefined && !head(p))) { fin = 'n'; done = true; }
        }
        else if (t === 'ร' && cs[p + 1] === undefined) { set(['ɔː'], true, true, 'n'); p++; } // พร
        else if ((cons(t) && head(p)) || lead(t)) { set(['a'], false, true); silent = true; } // the unwritten a (ตลาด สบาย สเปน)
        else if (cons(t)) { set(['o'], false); needF = true; }
        else return null;
      } else if (ld === 'เ') {
        if (t === 'ะ') { set(['e'], false, true); p++; }
        else if (t === 'า') { p++; if (cs[p] === 'ะ') { p++; set(['ɔ'], false, true); } else set(['a'], false, true, 'w'); }
        else if (t === 'อ') { p++; if (cs[p] === 'ะ') { p++; set(['ɤ'], false, true); } else set(['ɤː'], true, true); }
        else if (t === 'ิ') { set(['ɤː'], true); p++; }
        else if (t === 'ี' && cs[p + 1] === 'ย') { p += 2; set(['i', 'a̯'], true); if (cs[p] === 'ะ') { p++; set(['i', 'a̯'], false, true); } }
        else if (t === 'ื' && cs[p + 1] === 'อ') { p += 2; set(['ɯ', 'a̯'], true); }
        else if (t === '็') { set(['e'], false); p++; needF = true; }
        else if (t === 'ย' && !head(p)) { set(['ɤː'], true, true, 'j'); p++; } // เCย
        else set(['eː'], true);
      } else if (ld === 'แ') {
        if (t === 'ะ') { set(['ɛ'], false, true); p++; }
        else if (t === '็') { set(['ɛ'], false); p++; needF = true; }
        else set(['ɛː'], true);
      } else if (ld === 'โ') {
        if (t === 'ะ') { set(['o'], false, true); p++; }
        else set(['oː'], true);
      } else set(['a'], false, true, 'j'); // ใ ไ
    }
    if (!done && fin === '') {
      const x = cs[p];
      if (cons(x) && FIN[x!] !== undefined && !head(p)) { fin = FIN[x!]!; p++; }
      else if (needF) return null;
    }
    let mark = '';
    for (let k = start; k < p && !mark; k++) mark = tm[k] ?? '';
    const ph = [...init, ...v]; if (fin) ph.push(fin);
    out.push({ph, tone: toneOf(cls, fin ? !STOP.has(fin) : long, long, mark), glot: !fin && !long && !silent, silent});
    carry = silent ? cls : '';
  }
  if (!out.length) return null;
  const last = out[out.length - 1]!;
  if (last.glot) last.ph.push('ʔ'); // a short open syllable ends the word with ʔ (inside a word WikiPron has none)
  return {syl: out.map(x => x.ph.join(' ') + ' ' + x.tone), silent: out.map(x => x.silent)};
}

// ---- IPA -> kana
const R = (s: string) => s.split(' ');
const ROW: Record<string, string[]> = { // a i u e o
  k: R('カ キ ク ケ コ'), 'ŋ': R('ガ ギ グ ゲ ゴ'), 't͡ɕ': R('チャ チ チュ チェ チョ'), s: R('サ シ ス セ ソ'), j: R('ヤ イ ユ イェ ヨ'), d: R('ダ ディ ドゥ デ ド'), t: R('タ ティ トゥ テ ト'),
  n: R('ナ ニ ヌ ネ ノ'), b: R('バ ビ ブ ベ ボ'), p: R('パ ピ プ ペ ポ'), f: R('ファ フィ フ フェ フォ'), m: R('マ ミ ム メ モ'), r: R('ラ リ ル レ ロ'), l: R('ラ リ ル レ ロ'),
  w: R('ワ ウィ ウ ウェ ウォ'), h: R('ハ ヒ フ ヘ ホ'), 'ʔ': R('ア イ ウ エ オ'),
};
const CLUSTER: Record<string, string> = {k: 'ク', p: 'プ', t: 'ト'}; // the first consonant of kr kl kw pr pl tr, written with the u row (t: ト)
const COL: Record<string, number> = {a: 0, i: 1, 'ɯ': 2, u: 2, e: 3, 'ɛ': 3, o: 4, 'ɔ': 4, 'ɤ': 4};
const END: Record<string, string> = {'k̚': 'ㇰ', 't̚': 'ㇳ', 'p̚': 'ㇷ\u309A', m: 'ム', n: 'ン', 'ŋ': 'ン', j: 'イ', 'ʔ': ''};
const isTone = (p: string) => /^[˥˦˧˨˩]+$/.test(p);

// one syllable `k a p̚ ˦˥` -> kana (no tone line yet), the tone, whether it has ɯ ɤ, silent: its a is unwritten (level 1); null if a phone is not in the tables
function sylKana(s: string, silent = false): {kana: string; tone: string; rs: boolean; level: 1 | 2; ipa: string} | null {
  const ph = s.split(' '), tone = ph.pop()!;
  if (!isTone(tone)) return null;
  let i = 0, on = '', on2 = '';
  const vow = (x?: string) => x !== undefined && COL[x.replace('ː', '')] !== undefined;
  if (ph[0] !== undefined && !vow(ph[0])) { on = ph[0]; i = 1; if (ph[1] !== undefined && 'rlw'.includes(ph[1]) && vow(ph[2])) { on2 = ph[1]; i = 2; } }
  const vs: string[] = [];
  while (ph[i] !== undefined && (vow(ph[i]) || ph[i] === 'a̯')) vs.push(ph[i++]!);
  const rest = ph.slice(i);
  if (!vs.length || rest.length > 1 || (rest[0] !== undefined && rest[0] !== 'w' && END[rest[0]] === undefined)) return null;
  const base = on.replace('ʰ', ''), asp = on.endsWith('ʰ') ? 'ʰ' : '';
  const col = COL[vs[0]!.replace('ː', '')]!, row = ROW[base || 'ʔ'];
  if (!row || (on2 && !ROW[on2])) return null;
  let kana = (on2 ? CLUSTER[base] ?? row[2]! : row[col]!) + asp + (on2 ? ROW[on2]![col]! : '');
  if (vs[0]!.endsWith('ː')) kana += 'ー';
  if (vs[1]) kana += 'ア';
  const f = rest[0];
  kana += f === 'w' ? (/^iː?$/.test(vs[0]!) && vs.length === 1 ? 'ウ' : 'オ') : f ? END[f] : '';
  return {kana, tone, rs: /^[ɯɤ]/.test(vs[0]!), level: silent ? 1 : 2, ipa: ph.join('') + tone};
}

function readingOf(word: string, d?: ThData): {syl: string[]; silent: boolean[]} | null {
  const r = spell(word), e = d?.exc.get(word);
  if (!e) return r;
  const syl: string[] = [];
  let cur: string[] = [];
  for (const p of e.split(' ')) { cur.push(p); if (isTone(p)) { syl.push(cur.join(' ')); cur = []; } }
  if (cur.length) return null;
  // which syllables have an unwritten a: the rules' answer when they cut the word into as many syllables, else a short open a with no ʔ
  return {syl, silent: r && r.syl.length === syl.length ? r.silent : syl.map(x => x.split(' ').length === 3 && /^\S+ a /.test(x))};
}

// Can every syllable of an IPA reading (WikiPron's form) be written in kana?
export const thReadable = (ipa: string): boolean => { const r = ipa.split(' '); return r.length > 1 && isTone(r.at(-1)!) && splitSyl(ipa).every(x => sylKana(x) !== null); };
function splitSyl(ipa: string): string[] { const out: string[] = []; let cur: string[] = []; for (const p of ipa.split(' ')) { cur.push(p); if (isTone(p)) { out.push(cur.join(' ')); cur = []; } } return out; }

// A dictionary word (or any unknown chunk) -> syllables with kana; empty when it cannot be read.
export function thKana(word: string, d?: ThData, tone = true): ThSyllable[] {
  const rd = readingOf(word, d);
  const r = rd?.syl.map((x, i) => sylKana(x, rd.silent[i]));
  if (!r || r.includes(null)) return [];
  return r.map(x => ({kana: tone ? thLine(x!.kana, x!.tone) : x!.kana, level: x!.level, cls: x!.rs ? 'rs' : '', ipa: x!.ipa}));
}

// ---- cutting a run of Thai letters into words: the fewest dictionary words; letters no word covers are joined into one chunk. ๆ stands alone.
export function thCut(run: string, d: ThData): string[] {
  const out: string[] = [];
  for (const part of run.split('ๆ').flatMap((x, i) => i ? ['ๆ', x] : [x])) {
    if (!part) continue;
    if (part === 'ๆ') { out.push(part); continue; }
    const n = part.length, best = new Array<number>(n + 1).fill(Infinity), from = new Array<number>(n + 1).fill(0), unk = new Array<boolean>(n + 1).fill(false);
    // a boundary only before a letter that can start a syllable: not before a mark or a vowel written after its consonant, not right after a vowel written before it
    const ok = (j: number) => j === 0 || j === n || !(/[\u0E30-\u0E3A\u0E45\u0E47-\u0E4E]/.test(part[j]!) || 'เแโใไ'.includes(part[j - 1]!));
    best[0] = 0;
    for (let i = 0; i < n; i++) {
      if (best[i] === Infinity) continue;
      let u = i + 1; while (!ok(u)) u++;
      if (best[i]! + 100 < best[u]!) { best[u] = best[i]! + 100; from[u] = i; unk[u] = true; }
      for (let j = i + 1; j <= Math.min(n, i + d.max); j++) if (ok(j) && best[i]! + 1 < best[j]! && d.words.has(part.slice(i, j))) { best[j] = best[i]! + 1; from[j] = i; unk[j] = false; }
    }
    const ws: [string, boolean][] = [];
    for (let j = n; j > 0; j = from[j]!) { const w = part.slice(from[j], j); if (unk[j] && ws.length && ws[0]![1]) ws[0] = [w + ws[0]![0], true]; else ws.unshift([w, unk[j]!]); }
    // a chunk no word covers that the rules cannot read on its own (ต in พอตเตอร์) joins the word before it, or the one after
    for (let i = 0; i < ws.length; i++) {
      if (!ws[i]![1] || thSpell(ws[i]![0])) continue;
      const k = i > 0 ? i - 1 : i + 1;
      if (k >= ws.length) break;
      ws[Math.min(i, k)] = [ws[Math.min(i, k)]![0] + ws[Math.max(i, k)]![0], true];
      ws.splice(Math.max(i, k), 1);
      i = Math.max(i - 2, -1);
    }
    out.push(...ws.map(x => x[0]));
  }
  return out;
}

// A run of Thai letters -> its words, each with its syllables (none: plain). ๆ repeats the reading of the word before it (prev: the one before the run, over a space).
export function thRuby(run: string, d: ThData, tone = true, prev: ThSyllable[] = []): {text: string; syl: ThSyllable[]}[] {
  const out: {text: string; syl: ThSyllable[]}[] = [];
  for (const w of thCut(run, d)) out.push({text: w, syl: w === 'ๆ' ? (out.length ? out.at(-1)!.syl : prev) : thKana(w, d, tone)});
  return out;
}

// The whole reading of a text as the display would give it, IPA of WikiPron's form (syllables joined by spaces); null if some word cannot be read.
export function thReadText(text: string, d: ThData): string | null {
  const out: string[] = [];
  for (const w of thCut(text, d)) { if (w === 'ๆ') continue; const r = readingOf(w, d); if (!r) return null; out.push(...r.syl); }
  return out.join(' ');
}
