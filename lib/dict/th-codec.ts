// The Thai dictionary (assets/th/words.txt + exc.tsv) as one arithmetic-coded stream (assets/th/th.bin), read with the model of cm.ts.
// decodeTh gives the very ThData that parseThData gives for the two files. The writer (tools/dict-pack.ts) runs the same codec() with the answers given.
//
// The file: the count of words, the chars in use (sorted, as gaps), the phones and tones in use (spelled); then every word of the two
// files in one sorted list. The model starts empty. A word is stored as
//   - where it branches off the word before ("does this beginning go on in another way?", walking up from its end)
//   - its new chars (a char is its number among the chars in use, 7 yes/no from the top; one number more means "the word ends")
//   - is it in the exception table?
//   - if so its reading: for each char the phones and tones it makes (none, one or more), each asked in the order of how often
//     the char made it ("this one? the next?"). Which char makes what is the writer's choice (tools/dict-pack.ts); the reader only joins them.
import {CM, mix, nodeKey} from './cm.ts';
import {makeRanked, num as numBits} from './parts.ts';
import type {ThData} from '../th.ts';

export const TB = 22; // log2 of the table of contexts (bytes): 4 MB while reading
export const KINDS = 5, SELS = 64;
const K_HEAD = 0, K_LCP = 1, K_CHAR = 2, K_EXC = 3, K_TOK = 4;
const AB = 7, ML = 64, MINL = 3, SEP = 127; // bits of a char number; longest word; the shortest repeat looked for
/** What the writer gives: the chars in use (code units, sorted), the phones in use, the words sorted (chars as numbers; for an exception what each char makes, phones as numbers from 1). */
export type Given = {alpha: number[]; toks: string[]; rows: {k: number[]; ch: number[][] | null}[]};
/** What a step leaves: the word's n chars k, whether it is an exception, and its phones. */
export type Out = {n: number; k: Int32Array; chars: string[]; exc: boolean; seq: number[]; toks: string[]; count: number};

export function* codec(cm: CM, g: Given | null): Generator<Out> {
  const h = cm.h;
  const num = (ctx: number, v: number) => numBits(cm, ctx, v);
  cm.kind = K_HEAD; cm.sel = 0; cm.n = 1;
  const count = num(1, g ? g.rows.length : -1), nA = num(3, g ? g.alpha.length : -1);
  const chars: string[] = [];
  for (let i = 0, v = 0; i < nA; i++) { v += num(4, g ? g.alpha[i]! - v : -1); chars.push(String.fromCharCode(v)); }
  const nT = num(5, g ? g.toks.length : -1), toks: string[] = [''], tone = new Uint8Array(nT + 1);
  for (let i = 0; i < nT; i++) {
    const s = g ? g.toks[i]! : '', len = num(6, g ? s.length : -1);
    let t = '';
    for (let j = 0, v = 0x250; j < len; j++) { const c = num(7, g ? (s.charCodeAt(j) ^ v) + 1 : -1) - 1 ^ v; t += String.fromCharCode(c); v = c; }
    toks.push(t); tone[i + 1] = /^[\u02E5-\u02E9]/.test(t) ? 1 : 0;
  }
  if (nA + 1 >= SEP || nT > 250) throw new Error('not a dictionary file');
  const END = nA, PAD = nA + 1, NS = nT + 1;
  // what a char is, by its place in Unicode: 0 consonant, 1 vowel written after or around, 2 vowel written before, 3 tone mark, 4 other mark
  const cls = new Uint8Array(nA + 2).fill(5);
  for (let i = 0; i < nA; i++) { const c = chars[i]!.charCodeAt(0); cls[i] = c >= 0x0E48 && c <= 0x0E4B ? 3 : c >= 0x0E47 ? 4 : c >= 0x0E40 && c <= 0x0E44 ? 2 : c >= 0x0E30 ? 1 : 0; }

  let cur = new Int32Array(ML + 8).fill(PAD), prev = new Int32Array(ML + 8).fill(PAD); // chars at +4
  // for each beginning of the word before (by its length): the chars that followed it so far (hashed), how many, whether it is a word itself
  const hist = new Int32Array(ML + 1), nch = new Int32Array(ML + 1), term = new Int32Array(ML + 1);
  const out: Out = {n: 0, k: cur, chars, exc: false, seq: [], toks, count};
  // every word read so far, one after another, and where the last MINL chars were last seen: the char that followed is a guess
  let hb = new Uint8Array(1 << 16), hn = 0; const mt = new Int32Array(1 << 18);
  const ranked = makeRanked(cm, (nA + 2) * 3, NS); // per (char, which of its phones): the phones by how often they came
  let pl = 0, prevExc = 0;
  let eK = new Int32Array(ML), eN = 0, eCh: number[][] = []; // the last exception: its chars and what each made
  for (let wi = 0; wi < count; wi++) {
    const r = g ? g.rows[wi]! : null;
    // ---- where it branches off the word before
    let lcp = 0;
    if (r) while (lcp < pl && lcp < r.k.length && prev[lcp + 4] === r.k[lcp]) lcp++;
    cm.kind = K_LCP; cm.n = 3;
    let d = pl;
    for (; d > 0; d--) {
      const t = pl - d < 7 ? pl - d : 7, nc = nch[d]! < 3 ? nch[d]! : 3, tm = term[d]!;
      cm.sel = 1 + t;
      h[0] = mix(mix(30, t), tm * 4 + nc);
      h[1] = mix(mix(mix(31, d), pl), prev[d + 4]!);
      h[2] = mix(mix(mix(mix(32, hist[d]!), prev[d + 3]!), prev[d + 2]!), tm);
      if (cm.bit(1, r ? (lcp === d ? 1 : 0) : -1)) break;
    }
    lcp = d;
    for (let k = lcp + 1; k <= pl; k++) hist[k] = nch[k] = term[k] = 0;
    // ---- the new chars
    const bound = lcp < pl ? prev[lcp + 4]! : PAD, drop = pl - lcp;
    for (let k = 0; k < lcp; k++) cur[k + 4] = prev[k + 4]!;
    let p = lcp, mp = 0, ml = 0;
    cm.kind = K_CHAR; cm.n = 8;
    for (; ; p++) {
      if (p >= ML) throw new Error('word too long');
      const q = p + 4, c1 = cur[q - 1]!, first = p === lcp ? 1 : 0;
      if (!mp && p >= MINL) { // the last place these MINL chars stood, and how far back the two agree
        let key = 9; for (let k = MINL; k > 0; k--) key = mix(key, cur[q - k]!);
        mp = mt[key >>> 14]!;
        for (ml = 0; mp && ml < p && ml < 12 && hb[mp - 1 - ml] === cur[q - 1 - ml]; ml++) ;
        if (ml < MINL) mp = 0;
      }
      const xr = mp ? (hb[mp] === SEP ? END : hb[mp]!) : -1;
      // the two chars before, tone marks not counted (a mark changes little of what comes next)
      let t1 = PAD, t2 = PAD;
      for (let k = q - 1, nt = 0; k >= 4 && nt < 2; k--) { const x = cur[k]!; if (cls[x] !== 3) { if (nt++) t2 = x; else t1 = x; } }
      const lo = first && lcp < pl ? bound + 1 : 0, tm = cls[c1] === 3 ? 1 : 0;
      cm.sel = 10 + first * 2 + (mp ? 1 : 0);
      h[0] = mix(mix(11, first ? bound : PAD + 1), c1);
      h[1] = mix(mix(12, c1), cur[q - 2]!);
      h[2] = mix(mix(mix(13, c1), cur[q - 2]!), cur[q - 3]!);
      h[3] = mix(mix(mix(mix(14, c1), cur[q - 2]!), cur[q - 3]!), cur[q - 4]!);
      h[4] = mix(mix(mix(mix(mix(mix(16, c1), cur[q - 2]!), cur[q - 3]!), cur[q - 4]!), p > 4 ? cur[q - 5]! : PAD), p > 5 ? cur[q - 6]! : PAD);
      h[5] = mix(mix(mix(71, t1), t2), tm);
      h[6] = mix(mix(74, p < 12 ? p : 12), c1);
      const kg = mix(62, (ml < 8 ? ml : 8 + (ml >> 2)) * 2 + first), want = r ? (p < r.k.length ? r.k[p]! : END) : 0;
      let node = 1, mr = xr >= 0 ? 1 : 0, onb = lo ? 1 : 0;
      for (let b = AB - 1; b >= 0; b--) {
        let y = 1;
        if (!(onb && (lo >> b & 1))) { // (the first new char of a word is after the one the word before had there: on that bound a 1 can only be 1)
          h[7] = mix(kg, (b * 3 + (mr ? 1 + (xr >> b & 1) : 0)) * 2 + onb) ^ nodeKey(node);
          y = cm.bit(node, r ? want >> b & 1 : -1);
          if (y) onb = 0;
        }
        if (mr && y !== (xr >> b & 1)) mr = 0;
        node = node << 1 | y;
      }
      const c = node - (1 << AB);
      if (mp) { if (c === xr && c !== END) { mp++; ml++; } else mp = 0; }
      if (c === END) break;
      if (c > END) throw new Error('not a dictionary file');
      cur[q] = c;
    }
    const n = p;
    cur.fill(PAD, n + 4);
    hist[lcp] = mix(hist[lcp]!, cur[lcp + 4]!); nch[lcp]!++; term[n] = 1;
    if (hn + n + 2 > hb.length) { const b = new Uint8Array(hb.length * 2); b.set(hb); hb = b; }
    if (!hn) hb[hn++] = SEP;
    for (let k = 0; k <= n; k++) {
      if (k < n) hb[hn + k] = cur[k + 4]!;
      if (k >= MINL && k >= lcp) { let key = 9; for (let j = MINL; j > 0; j--) key = mix(key, cur[k + 4 - j]!); mt[key >>> 14] = hn + k; }
    }
    hn += n; hb[hn++] = SEP;
    // ---- an exception?
    const cl = cur[n + 3]!;
    cm.kind = K_EXC; cm.sel = 20; cm.n = 5;
    h[0] = mix(mix(40, prevExc * 2 + (lcp === pl ? 1 : 0)), 0);
    h[1] = mix(mix(41, cl), n < 12 ? n : 12);
    h[2] = mix(mix(42, cl), cur[n + 2]!);
    h[3] = mix(mix(43, cur[4]!), cur[5]!);
    h[4] = mix(mix(mix(44, prevExc), lcp < 8 ? lcp : 8), n - lcp < 8 ? n - lcp : 8);
    const exc = cm.bit(1, r ? (r.ch ? 1 : 0) : -1);
    const seq: number[] = out.seq = [];
    if (exc) {
      let le = 0; while (le < eN && le < n && eK[le] === cur[le + 4]) le++;
      const ch: number[][] = [];
      cm.kind = K_TOK; cm.n = 8;
      let p1 = 0, p2 = 0, onset = 0, sl = 0, onL = PAD, onA = PAD, mark = 0;
      for (let i = 0; i < n; i++) {
        const q = i + 4, l0 = cur[q]!, a1 = cur[q - 1]!, a2 = cur[q - 2]!, b1 = cur[q + 1]!, b2 = cur[q + 2]!, b3 = cur[q + 3]!;
        const exp = i < le ? eCh[i]! : null, c: number[] = [];
        if (cls[l0] === 3) mark = l0;
        const win3 = mix(mix(mix(20, l0), a1), b1), fwd = mix(mix(mix(mix(22, l0), b1), b2), b3), back = mix(mix(mix(28, l0), a1), a2), wide = mix(mix(mix(mix(mix(27, l0), a1), a2), b1), b2);
        for (let j = 0; ; j++) {
          const jj = j < 2 ? j : 2, e = exp ? (j < exp.length ? exp[j]! : 0) : NS;
          cm.sel = 22 + jj + 3 * (exp ? 1 : 0);
          h[0] = mix(mix(mix(21, l0), jj), p1);
          h[1] = mix(mix(win3, jj), j ? p1 : 0);
          h[2] = mix(mix(fwd, p1), jj);
          h[3] = mix(mix(mix(mix(25, e), l0), j ? p1 : 0), exp ? (i === le - 1 ? 1 : 2) : 0); // what this char made in the exception before
          h[4] = mix(mix(mix(back, p1), p2), jj);
          h[5] = mix(mix(wide, jj), p1); // the chars around
          h[6] = mix(mix(mix(mix(mix(29, onset), p1), sl < 4 ? sl : 4), l0), b1); // the syllable so far (its first phone decides the tone with the marks)
          h[7] = mix(mix(mix(mix(mix(34, onL), onA), mark), p1), sl < 4 ? sl : 4); // the tone: the letter of the syllable's first phone, the one before it, the tone mark
          const v = ranked(l0 * 3 + jj, r ? (j < r.ch![i]!.length ? r.ch![i]![j]! : 0) : -1);
          if (!v) break;
          if (j > 30) throw new Error('not a dictionary file');
          c.push(v); seq.push(v); p2 = p1; p1 = v;
          if (tone[v]) { onset = 0; sl = 0; mark = 0; } else { if (!sl) { onset = v; onL = l0; onA = a1; } sl++; }
        }
        ch.push(c);
      }
      for (let i = 0; i < n; i++) eK[i] = cur[i + 4]!;
      eN = n; eCh = ch;
    }
    out.n = n; out.k = cur; out.exc = exc === 1;
    yield out;
    const x = prev; prev = cur; cur = x;
    pl = n; prevExc = exc;
  }
}

const A: string[] = [];
const keyOf = (o: Out) => { A.length = o.n; for (let i = 0; i < o.n; i++) A[i] = o.chars[o.k[i + 4]!]!; return A.join(''); };
const ipaOf = (o: Out) => { A.length = o.seq.length; for (let i = 0; i < A.length; i++) A[i] = o.toks[o.seq[i]!]!; return A.join(' '); };
/** The ThData of a file written by tools/dict-pack.ts: the same as parseThData gives for words.txt and exc.tsv (the Set in the same order too: the plain words, then the exceptions). */
export function decodeTh(buf: Uint8Array): ThData {
  const plain: string[] = [], ex: string[] = [];
  let max = 0;
  for (const o of codec(new CM(buf, TB, KINDS, SELS), null)) {
    const k = keyOf(o);
    if (o.exc) ex.push(k, ipaOf(o)); else plain.push(k);
    if (o.n > max) max = o.n;
  }
  const words = new Set(plain), exc = new Map<string, string>();
  for (let i = 0; i < ex.length; i += 2) { exc.set(ex[i]!, ex[i + 1]!); words.add(ex[i]!); }
  return {words, exc, max};
}
/** The same without holding the page up: reads for `ms` at a time, lets the page run, goes on. (The cut needs every word, so nothing is usable before the end.) */
export async function decodeThSliced(buf: Uint8Array, ms = 15, onPart?: () => void, keep?: (w: string) => boolean): Promise<ThData> {
  const plain: string[] = [], ex: string[] = [];
  let max = 0, until = performance.now() + ms, i = 0;
  for (const o of codec(new CM(buf, TB, KINDS, SELS), null)) {
    const k = keyOf(o);
    if (!keep || keep(k)) {
      if (o.exc) ex.push(k, ipaOf(o)); else plain.push(k);
      if (o.n > max) max = o.n;
    }
    if ((++i & 15) === 0 && performance.now() > until) { onPart?.(); await new Promise(r => setTimeout(r)); until = performance.now() + ms; }
  }
  onPart?.();
  const words = new Set(plain), exc = new Map<string, string>();
  for (let i = 0; i < ex.length; i += 2) { exc.set(ex[i]!, ex[i + 1]!); words.add(ex[i]!); }
  return {words, exc, max};
}
