// The Arabic table (assets/ar/ar.txt: spelling -> IPA, some with a second IPA "after ال") as one arithmetic-coded stream (assets/ar/ar.bin), read with the model of cm.ts.
// decodeAr gives the very ArData that parseArData gives for ar.txt (ex, norm, art; every key, value and order). The writer (tools/dict-pack.ts) runs the same codec() with the answers given.
//
// The file: the count of lines, how many stand before the blank line, the letters in use (sorted, as gaps), the phones in use (spelled); then every
// line in the file's own order (the order is the frequency, and parseArData's norm depends on it). The model starts empty. A line is stored as
//   - its letters (a letter is its number among the letters in use, 6 yes/no from the top; one number more means "the word ends")
//   - its reading: for each letter the phones it makes (none, one or more: the consonant, a doubling, the vowel after it), each asked in the
//     order of how often the letter made it ("this one? the next?"). Which letter makes what is the writer's choice (tools/dict-pack.ts); the reader only joins them.
//   - is there a second reading? If so, the same again, the model looking at what each letter made in the first.
import {CM, mix} from './cm.ts';
import {makeRanked, num as numBits} from './parts.ts';
import {normSp, type ArData} from '../ar.ts';

export const TB = 20; // log2 of the table of contexts (bytes): 1 MB while reading
export const KINDS = 5, SELS = 32;
const K_HEAD = 0, K_CHAR = 1, K_TOK = 2, K_ALT = 3, K_TOK2 = 4;
const AB = 6, ML = 32, MINL = 3, SEP = 63; // bits of a letter number; longest word
/** What the writer gives: the letters in use (code units, sorted), the phones in use, the lines in order (letters as numbers; what each letter makes, phones as numbers from 1; the same for the second reading). */
export type Given = {main: number; alpha: number[]; toks: string[]; rows: {k: number[]; ch: number[][]; alt: number[][] | null}[]};
/** What a step leaves: the word's n letters k, its phones, the phones of the second reading (or null). */
export type Out = {n: number; k: Int32Array; chars: string[]; seq: number[]; alt: number[] | null; toks: string[]; count: number; main: number};

export function* codec(cm: CM, g: Given | null): Generator<Out> {
  const h = cm.h;
  const num = (ctx: number, v: number) => numBits(cm, ctx, v);
  cm.kind = K_HEAD; cm.sel = 0; cm.n = 1;
  const count = num(1, g ? g.rows.length : -1), main = num(2, g ? g.main + 1 : -1) - 1, nA = num(3, g ? g.alpha.length : -1);
  const chars: string[] = [];
  for (let i = 0, v = 0x600; i < nA; i++) { v += num(4, g ? g.alpha[i]! - v : -1); chars.push(String.fromCharCode(v)); }
  const nT = num(5, g ? g.toks.length : -1), toks: string[] = [''], vow = new Uint8Array(nT + 1);
  for (let i = 0; i < nT; i++) {
    const s = g ? g.toks[i]! : '', len = num(6, g ? s.length : -1);
    let t = '';
    for (let j = 0, v = 0x60; j < len; j++) { const c = num(7, g ? (s.charCodeAt(j) ^ v) + 1 : -1) - 1 ^ v; t += String.fromCharCode(c); v = c; }
    toks.push(t); vow[i + 1] = 'aɑæəɐiɪuʊeɛoɔɒ'.includes(t[0]!) ? (t.length > 1 ? 2 : 1) : 0;
  }
  if (nA + 1 >= 1 << AB || nT > 250) throw new Error('not a dictionary file');
  const END = nA, PAD = nA + 1, NS = nT + 1;
  // what a letter is for the shape of a word: the weak letters (alif, waw, ya, ta marbuta, the hamzas) are themselves, every other is "a consonant"
  const weak = new Uint8Array(nA + 2);
  for (let i = 0; i < nA; i++) { const c = chars[i]!; weak[i] = 'اويىةءأإآؤئ'.includes(c) ? 1 : 0; }

  const cur = new Int32Array(ML + 8).fill(PAD); // letters at +4
  const out: Out = {n: 0, k: cur, chars, seq: [], alt: null, toks, count, main};
  const ranked = makeRanked(cm, (nA + 2) * 3, NS); // per (letter, which of its phones): the phones by how often they came
  // every word read so far, one after another, and where the last MINL letters were last seen: the letter that followed is a guess
  let hb = new Uint8Array(1 << 15), hn = 0; const mt = new Int32Array(1 << 16);
  const sh1 = new Int32Array(ML + 1);
  // the reading of the word in cur[4..4+n): per letter its phones. ref: what each letter made in the first reading (the second is asked after it)
  const reading = (n: number, r: number[][] | null, ref: number[][] | null, seq: number[], sec: number): number[][] => {
    // the shape: weak letters as themselves, the others as one
    let s1 = mix(50, n);
    for (let i = 0; i < n; i++) { const x = cur[i + 4]!; s1 = mix(s1, weak[x] ? x : PAD); }
    for (let i = 0; i < n; i++) sh1[i] = mix(s1, i);
    const ch: number[][] = [];
    cm.kind = ref ? K_TOK2 : K_TOK; cm.n = ref ? 6 : 5;
    let p1 = 0, p2 = 0, vh = 0, lv = 0, nv = 0;
    for (let i = 0; i < n; i++) {
      const q = i + 4, l0 = cur[q]!, a1 = cur[q - 1]!, a2 = cur[q - 2]!, b1 = cur[q + 1]!;
      const exp = ref ? ref[i]! : null, c: number[] = [];
      const win3 = mix(mix(mix(20, l0), a1), b1), back = mix(mix(mix(28, l0), a1), a2);
      const fromEnd = n - 1 - i < 3 ? n - 1 - i : 3;
      for (let j = 0; ; j++) {
        const jj = j < 2 ? j : 2, e = exp ? (j < exp.length ? exp[j]! : 0) : NS;
        cm.sel = 1 + jj + (ref ? 3 : 0) + (i === n - 1 ? 6 : 0) + sec * 12;
        h[0] = mix(mix(mix(21, l0), jj), p1);
        h[1] = mix(mix(win3, jj), p1);
        h[2] = mix(mix(mix(back, p1), p2), jj);
        h[3] = mix(mix(mix(sh1[i]!, vh), jj), p1); // the shape and the vowels so far
        h[4] = mix(mix(mix(mix(mix(34, fromEnd), l0), b1), p1), lv * 4 + jj); // the ending
        if (exp) h[5] = mix(mix(mix(mix(25, e), l0), j ? p1 : 0), fromEnd); // what this letter made in the first reading
        const v = ranked(l0 * 3 + jj, r ? (j < r[i]!.length ? r[i]![j]! : 0) : -1);
        if (!v) break;
        if (j > 30) throw new Error('not a dictionary file');
        c.push(v); seq.push(v); p2 = p1; p1 = v;
        if (vow[v]) { vh = mix(vh, v); lv = v; nv++; }
      }
      ch.push(c);
    }
    return ch;
  };
  for (let wi = 0; wi < count; wi++) {
    const r = g ? g.rows[wi]! : null, sec = wi < main ? 0 : 1;
    // ---- the letters
    cm.kind = K_CHAR; cm.n = 5;
    let p = 0, mp = 0, ml = 0, s1 = PAD, s2 = PAD; // s1 s2: the last two letters that are not weak (of the root, mostly)
    for (; ; p++) {
      if (p >= ML) throw new Error('word too long');
      const q = p + 4, c1 = cur[q - 1]!, c2 = p > 1 ? cur[q - 2]! : PAD, pp = p < 8 ? p : 8;
      if (!mp && p >= MINL) { // the last place these MINL letters stood, and how far back the two agree
        let key = 9; for (let k = MINL; k > 0; k--) key = mix(key, cur[q - k]!);
        mp = mt[key >>> 16]!;
        for (ml = 0; mp && ml < p && ml < 12 && hb[mp - 1 - ml] === cur[q - 1 - ml]; ml++) ;
        if (ml < MINL) mp = 0;
      }
      const xr = mp ? (hb[mp] === SEP ? END : hb[mp]!) : PAD + 1;
      cm.sel = 24 + (p < 3 ? p : 3) + (mp ? 4 : 0);
      h[0] = mix(mix(11, pp), sec);
      h[1] = mix(12, c1);
      h[2] = mix(mix(mix(18, s1), s2), weak[c1] ? c1 : PAD);
      h[3] = mix(mix(mix(17, pp), c1), p < 4 ? c2 : PAD + 1);
      h[4] = mix(mix(19, xr), ml < 6 ? ml : 6);
      cur[q] = PAD;
      const c = cm.sym(AB, r ? (p < r.k.length ? r.k[p]! : END) : -1);
      if (mp) { if (c === xr && c !== END) { mp++; ml++; } else mp = 0; }
      if (c === END) break;
      if (c > END) throw new Error('not a dictionary file');
      cur[q] = c;
      if (!weak[c]) { s2 = s1; s1 = c; }
    }
    const n = p;
    cur.fill(PAD, n + 4);
    if (hn + n + 2 > hb.length) { const b = new Uint8Array(hb.length * 2); b.set(hb); hb = b; }
    if (!hn) hb[hn++] = SEP;
    for (let k = 0; k <= n; k++) {
      if (k < n) hb[hn + k] = cur[k + 4]!;
      if (k >= MINL) { let key = 9; for (let j = MINL; j > 0; j--) key = mix(key, cur[k + 4 - j]!); mt[key >>> 16] = hn + k; }
    }
    hn += n; hb[hn++] = SEP;
    // ---- the reading
    const seq: number[] = out.seq = [];
    const ch = reading(n, r ? r.ch : null, null, seq, sec);
    // ---- a second reading (after ال)?
    const last = seq.length ? seq[seq.length - 1]! : 0;
    cm.kind = K_ALT; cm.sel = 0; cm.n = 4;
    h[0] = mix(mix(40, last), sec);
    h[1] = mix(mix(41, last), n < 8 ? n : 8);
    h[2] = mix(mix(mix(42, last), cur[4]!), cur[n + 3]!);
    h[3] = mix(mix(43, last), seq.length < 12 ? seq.length : 12);
    out.alt = null;
    if (cm.bit(1, r ? (r.alt ? 1 : 0) : -1)) reading(n, r ? r.alt : null, ch, out.alt = [], sec);
    out.n = n;
    yield out;
  }
}

const A: string[] = [];
const keyOf = (o: Out) => { A.length = o.n; for (let i = 0; i < o.n; i++) A[i] = o.chars[o.k[i + 4]!]!; return A.join(''); };
const ipaOf = (o: Out, s: number[]) => { A.length = s.length; for (let i = 0; i < A.length; i++) A[i] = o.toks[s[i]!]!; return A.join(' '); };
/** The ArData of a file written by tools/dict-pack.ts: the same as parseArData gives for ar.txt. */
export function decodeAr(buf: Uint8Array): ArData {
  const ex = new Map<string, string>(), norm = new Map<string, string>(), art = new Map<string, string>();
  let i = 0;
  for (const o of codec(new CM(buf, TB, KINDS, SELS), null)) {
    const w = keyOf(o);
    ex.set(w, ipaOf(o, o.seq));
    if (o.alt) art.set(w, ipaOf(o, o.alt));
    if (i++ < o.main) { const n = normSp(w); if (!norm.has(n)) norm.set(n, w); }
  }
  return {ex, norm, art};
}
/** The same without holding the page up: reads for `ms` at a time, lets the page run, goes on. */
export async function decodeArSliced(buf: Uint8Array, ms = 15, onPart?: () => void, keep?: (w: string) => boolean): Promise<ArData> {
  const ex = new Map<string, string>(), norm = new Map<string, string>(), art = new Map<string, string>();
  let i = 0, until = performance.now() + ms;
  for (const o of codec(new CM(buf, TB, KINDS, SELS), null)) {
    const w = keyOf(o);
    if (!keep || keep(w)) {
      ex.set(w, ipaOf(o, o.seq));
      if (o.alt) art.set(w, ipaOf(o, o.alt));
      if (i < o.main) { const n = normSp(w); if (!norm.has(n)) norm.set(n, w); }
    }
    i++;
    if ((i & 15) === 0 && performance.now() > until) { onPart?.(); await new Promise(r => setTimeout(r)); until = performance.now() + ms; }
  }
  return {ex, norm, art};
}
