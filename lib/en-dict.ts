// The English dictionary (CMUdict) as one arithmetic-coded stream, read with an adaptive context-mixing model (assets/en/en.bin,
// written by tools/en-pack.ts). The writer runs the very same codec() with the answers given, so the two cannot drift apart.
// 32-bit integer arithmetic only: the same bits on any engine.
//
// The file holds no table at all: the model starts empty and learns from the words it has read so far.
// A word is stored as: where it branches off the word before (the list is sorted), the new letters, how many letters
// keep the phones they had in the word before, the phones of every other letter (none, one or more), the stress of every vowel.
// The SEG most frequent words come first (sorted), then the rest (sorted), so the reader can use the first part while it reads on.

/** How many of the most frequent subtitle words the file starts with. */
export const SEG = 10000;

export const PH = ['', 'AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW',
  'B', 'CH', 'D', 'DH', 'F', 'G', 'HH', 'JH', 'K', 'L', 'M', 'N', 'NG', 'P', 'R', 'S', 'SH', 'T', 'TH', 'V', 'W', 'Y', 'Z', 'ZH'];
const NV = 15; // ids 1..15 are vowels
const ABC = "abcdefghijklmnopqrstuvwxyz'";

// probability (12 bits) <-> its logit (8 fraction bits), by table (as lpaq does it)
const SQ = [1, 2, 3, 6, 10, 16, 27, 45, 73, 120, 194, 310, 488, 747, 1101, 1546, 2047, 2549, 2994, 3348, 3607, 3785, 3901, 3975, 4022, 4050, 4068, 4079, 4085, 4089, 4092, 4093, 4094];
function squash(d: number): number {
  if (d > 2047) return 4095;
  if (d < -2047) return 0;
  const w = d & 127, i = (d >> 7) + 16;
  return (SQ[i]! * (128 - w) + SQ[i + 1]! * w + 64) >> 7;
}
const STRETCH = new Int16Array(4096);
for (let x = -2047, pi = 0; x <= 2047; x++) { const v = squash(x); for (let i = pi; i <= v; i++) STRETCH[i] = x; pi = v + 1; }

// what a context saw so far: (how many no, how many yes) in a byte, each up to 15
const NEXT = new Uint8Array(512);
for (let s = 0; s < 256; s++) for (let y = 0; y < 2; y++) {
  let n0 = s >> 4, n1 = s & 15;
  if (y) { if (n1 < 15) n1++; else if (n0) { n1 = 8; n0 = (n0 + 1) >> 1; } }
  else { if (n0 < 15) n0++; else if (n1) { n0 = 8; n1 = (n1 + 1) >> 1; } }
  NEXT[y << 8 | s] = n0 << 4 | n1;
}

const TB = 22; // log2 of the table of contexts (bytes): 4 MB while reading
const SKIP = 64;
const SHIFT = 32 - TB, MAXC = 8, KINDS = 5, LIMIT = 1023;
const REC = new Int32Array(LIMIT + 1); for (let c = 0; c <= LIMIT; c++) REC[c] = Math.floor(65536 / (2 * c + 3));
const mix = (h: number, x: number) => { h = Math.imul((h ^ x) + 0x9E3779B9, 0x85EBCA6B); return h ^ (h >>> 15); };

export class CM {
  h = new Int32Array(MAXC); n = 0; kind = 0; sel = 0; // set by the caller: the contexts (hashed), how many, what is asked, which weights
  t = new Uint8Array(1 << TB); // context (hashed with the question) -> what it saw
  sm = new Uint16Array(KINDS * MAXC * 256); sc = new Uint16Array(KINDS * MAXC * 256); // (kind, context number, what it saw) -> probability of yes (16 bits), and how often used
  w = new Int32Array(128 * MAXC); // weights of the contexts, 65536 = 1
  idx = new Int32Array(MAXC); st = new Int32Array(MAXC);
  cand = new Uint8Array(200 * 40); cnt = new Int32Array(200 * 40); // ranked(): for a key, the values by how often they came
  ac = new Int32Array([0, 0x7fffffff, 0, 0]); pos = 0; // arithmetic coder: low, high, the code being read (31 bits each) and the bit read ahead (bytes are 8)
  inp?: Uint8Array; out: number[] = [];
  constructor(inp?: Uint8Array) {
    this.inp = inp;
    for (let k = 0; k < 200; k++) for (let r = 0; r < 40; r++) this.cand[k * 40 + r] = r;
    for (let s = 0; s < 256; s++) {
      const p = Math.floor(((s & 15) + 0.4) * 65535 / ((s >> 4) + (s & 15) + 0.8));
      for (let i = 0; i < KINDS * MAXC; i++) this.sm[i * 256 + s] = p;
    }
    this.w.fill(0.3 * 65536);
    if (inp) { const b = (i: number) => inp[i] ?? 0; this.ac[2] = b(0) << 23 | b(1) << 15 | b(2) << 7 | b(3) >> 1; this.ac[3] = b(3) & 1; this.pos = 4; }
  }
  /** Codes one yes/no at tree node `node` under the contexts h[0..n). y < 0: read it. */
  bit(node: number, y: number): number {
    const n = this.n, t = this.t, sm = this.sm, sc = this.sc, w = this.w, idx = this.idx, st = this.st, h = this.h, ac = this.ac;
    const smBase = this.kind * (MAXC * 256), wb = this.sel * MAXC, nk = Math.imul(node, 0x2545F491);
    let dot = 0;
    for (let i = 0; i < n; i++) {
      const j = Math.imul(h[i]! ^ nk, 0x9E3779B1) >>> SHIFT, v = STRETCH[sm[smBase + (i << 8) + t[j]!]! >> 4]!;
      idx[i] = j; st[i] = v; dot += Math.imul(w[wb + i]!, v) >> 4;
    }
    let p = squash(dot >> 12);
    if (p < 1) p = 1; else if (p > 4095) p = 4095;
    // the coder keeps 31-bit numbers: everything stays a small integer for the engine
    const x1 = ac[0]!, xmid = x1 + ((ac[1]! - x1) >>> 12) * p;
    if (y < 0) y = ac[2]! <= xmid ? 1 : 0;
    if (y) ac[1] = xmid; else ac[0] = xmid + 1;
    while (((ac[0]! ^ ac[1]!) & 0x7f800000) === 0) {
      if (this.inp) { const b = this.inp[this.pos++] ?? 0; ac[2] = (ac[2]! << 8) & 0x7fffffff | ac[3]! << 7 | b >> 1; ac[3] = b & 1; } else this.out.push(ac[1]! >>> 23);
      ac[0] = (ac[0]! << 8) & 0x7fffffff; ac[1] = (ac[1]! << 8) & 0x7fffffff | 255;
    }
    // learn (not from what was all but certain and came true: half the time for a few bytes)
    if ((y ? 4096 - p : p) < SKIP) return y;
    const err = ((y << 12) - p) * 6, yb = y << 8, target = y ? 65535 : 0;
    for (let i = 0; i < n; i++) {
      const j = idx[i]!, s = t[j]!, k = smBase + (i << 8) + s, c = sc[k]!, p16 = sm[k]!;
      sm[k] = p16 + (Math.imul(target - p16, REC[c]!) >> 15);
      if (c < LIMIT) sc[k] = c + 1;
      t[j] = NEXT[yb | s]!;
      w[wb + i] = w[wb + i]! + ((st[i]! * err + 0x2000) >> 14);
    }
    return y;
  }
  /** A number of `bits` bits, high bit first. */
  sym(bits: number, v: number): number {
    let node = 1;
    for (let b = bits - 1; b >= 0; b--) node = node << 1 | this.bit(node, v < 0 ? -1 : (v >> b) & 1);
    return node - (1 << bits);
  }
  /** One of `nsym` values (up to 40), asked in the order of how often each came under `key`: "is it this one?" until yes. */
  ranked(key: number, v: number, nsym: number): number {
    const {cand, cnt} = this, b = key * 40;
    let r = 0;
    for (; r < nsym - 1; r++) { const s = cand[b + r]!; if (this.bit(64 + s, v < 0 ? -1 : v === s ? 1 : 0)) break; }
    v = cand[b + r]!;
    const c = cnt[b + v]! + 1; cnt[b + v] = c;
    for (; r > 0 && cnt[b + cand[b + r - 1]!]! < c; r--) { cand[b + r] = cand[b + r - 1]!; cand[b + r - 1] = v; }
    return v;
  }
  finish(): Uint8Array { const x = this.ac[0]!; this.out.push(x >>> 23, (x >>> 15) & 255, (x >>> 7) & 255, (x & 127) << 1); return Uint8Array.from(this.out); }
}

/** One word: letters, the phones of each letter (ids), the stress of each vowel in order. */
export type Entry = {w: string; ch: number[][]; st: number[]};

/** Writes (given) or reads (null) `count` entries one after another (the caller may pause between them). Sorted words cost least. */
export function* codec(cm: CM, count: number, given: Entry[] | null): Generator<Entry> {
  const h = cm.h;
  let prev = '', prevCh: number[][] = [], prevSt: number[] = [], prevVowAt: number[] = [];
  const L = new Int32Array(64).fill(31); // letters of the word, 0..26, at +4; 31 outside
  // for each beginning of the word (by its length): the letters that followed it so far (hashed), how many, and whether it is a word itself
  const hist = new Int32Array(64), nch = new Int32Array(64), term = new Int32Array(64);
  for (let wi = 0; wi < count; wi++) {
    const g = given ? given[wi]! : null;
    // ---- where the word branches off the word before: walking up from its end, "does this beginning go on in another way?"
    let lcp = 0;
    if (g) while (lcp < prev.length && lcp < g.w.length && prev.charCodeAt(lcp) === g.w.charCodeAt(lcp)) lcp++;
    const pl = prev.length;
    cm.kind = 0; cm.n = 3;
    let d = pl;
    for (let hb = 5; d > 0; d--) {
      const t = pl - d < 7 ? pl - d : 7, nc = nch[d]! < 3 ? nch[d]! : 3, tm = term[d]!;
      if (d < pl) hb = mix(hb, L[d + 4]!);
      cm.sel = t;
      h[0] = mix(mix(6, pl - d > 5 ? 0 : hb), tm * 4 + nc); // the letters walked back over
      h[1] = mix(mix(mix(7, d < 15 ? d : 15), t), pl);
      h[2] = mix(mix(mix(mix(8, hist[d]!), L[d + 3]!), L[d + 2]!), tm); // how this beginning went on so far, and its last two letters
      if (cm.bit(1, g ? (lcp === d ? 1 : 0) : -1)) break;
    }
    lcp = d;
    const drop = pl - lcp, hh = hist[lcp]!, bound = lcp < pl ? L[lcp + 4]! : 30;
    let hd = 99; for (let k = lcp; k < pl; k++) hd = mix(hd, L[k + 4]!); // what the word before had from here
    // ---- the new letters
    let w = prev.slice(0, lcp);
    for (let k = lcp; k < pl; k++) L[k + 4] = 31;
    cm.kind = 1; cm.n = 8;
    const stem = mix(mix(15, lcp ? L[lcp + 3]! : 31), lcp > 1 ? L[lcp + 2]! : 31);
    for (let p = lcp, hsuf = 55; ; p++) {
      const q = p + 4, c1 = L[q - 1]!;
      cm.sel = p === lcp ? 8 : 9;
      h[0] = mix(mix(11, p === lcp ? bound : 29), c1);
      h[1] = mix(mix(12, c1), L[q - 2]!);
      h[2] = mix(h[1]!, L[q - 3]!);
      h[3] = mix(h[2]!, L[q - 4]!);
      h[4] = mix(hsuf, stem); // the new letters so far, after these two letters
      h[5] = mix(mix(16, p < 20 ? p : 20), p - lcp);
      h[6] = mix(mix(mix(17, hsuf), bound), drop);
      h[7] = mix(mix(mix(18, hsuf), hh), c1);
      const c = cm.sym(5, g ? (p < g.w.length ? ABC.indexOf(g.w[p]!) : 27) : -1);
      if (c === 27) break;
      w += ABC[c]; L[q] = c; hsuf = mix(hsuf, c);
    }
    const n = w.length;
    for (let k = lcp + 1; k <= pl; k++) hist[k] = nch[k] = term[k] = 0;
    hist[lcp] = mix(hist[lcp]!, L[lcp + 4]!); nch[lcp] = nch[lcp]! + 1; term[n] = 1;
    // ---- how many letters from the left keep the phones they had in the word before: asked from the right end of the shared part
    const ch: number[][] = [], seq: number[] = [], at: number[] = [];
    let m = 0;
    if (g) while (m < lcp && g.ch[m]!.join() === prevCh[m]!.join()) m++;
    cm.kind = 4; cm.n = 4;
    const n0 = L[lcp + 4]!, n1 = L[lcp + 5]!, n2 = L[lcp + 6]!, hn = mix(mix(n0, n1), n2);
    let t = 0;
    for (; t < lcp; t++) {
      const q = lcp + 3 - t, tt = t < 3 ? t : 3, pch = prevCh[lcp - 1 - t]!, pe = (pch[0] ?? 0) + 64 * (pch[1] ?? 0) + 4096 * pch.length;
      cm.sel = 60 + tt;
      h[0] = mix(mix(mix(mix(52, tt), L[q]!), L[q - 1]!), n0);
      h[1] = mix(mix(mix(mix(53, tt), pe), n0), L[q]!);
      h[2] = mix(mix(mix(55, tt), hd), hn);
      h[3] = mix(mix(mix(mix(mix(56, tt), L[lcp + 3]!), lcp > 1 ? L[lcp + 2]! : 31), n0), bound);
      if (!cm.bit(1, g ? (m === lcp - t ? 0 : 1) : -1)) break;
    }
    m = lcp - t;
    let p1 = 0, p2 = 0;
    for (let i = 0; i < m; i++) { ch.push(prevCh[i]!); for (const v of prevCh[i]!) { seq.push(v); at.push(i); p2 = p1; p1 = v; } }
    // ---- the phones of each other letter
    cm.kind = 2; cm.n = 6;
    for (let i = m; i < n; i++) {
      const q = i + 4, l0 = L[q]!, a1 = L[q - 1]!, b1 = L[q + 1]!;
      const exp = i < lcp ? prevCh[i]! : null, cur: number[] = [], first = i === m ? 1 : 0; // first: the letter known to differ
      let hsufW = 0; // the rest of the word from the letter before, when it is short
      if (n - i <= 7) { hsufW = 31; for (let k = i > 0 ? i - 1 : 0; k < n; k++) hsufW = mix(hsufW, L[k + 4]!); }
      const win3 = mix(mix(mix(20, l0), a1), b1), fwd = mix(mix(mix(mix(22, l0), b1), L[q + 2]!), L[q + 3]!);
      for (let j = 0; ; j++) {
        const jj = j < 2 ? j : 2, e = exp ? (j < exp.length ? exp[j]! : 0) : 63;
        cm.sel = 10 + jj + 3 * (exp ? first ? 1 : 2 : 0);
        h[0] = mix(mix(mix(21, l0), jj), p1);
        h[1] = mix(mix(win3, jj), j ? p1 : 0);
        h[2] = mix(mix(fwd, p1), jj);
        h[3] = mix(mix(mix(mix(25, e), first), l0), j ? p1 : 0); // what this letter made in the word before
        h[4] = mix(mix(mix(hsufW, 26), jj), p1);
        h[5] = mix(mix(mix(mix(28, l0), a1), p1), p2 * 4 + jj);
        const v = cm.ranked(l0 * 3 + jj, g ? (j < g.ch[i]!.length ? g.ch[i]![j]! : 0) : -1, 40);
        if (!v) break;
        cur.push(v); seq.push(v); at.push(i); p2 = p1; p1 = v;
      }
      ch.push(cur);
    }
    // ---- the stress of each vowel
    const vow: number[] = []; for (let k = 0; k < seq.length; k++) if (seq[k]! <= NV) vow.push(k);
    const nv = vow.length, st: number[] = [], vowAt: number[] = [];
    let sh = 1, sameS = 1; // sh: the stresses so far
    const suf4 = mix(mix(mix(mix(30, L[n + 3]!), L[n + 2]!), L[n + 1]!), L[n]!);
    cm.kind = 3; cm.n = 5;
    for (let k = 0; k < nv; k++) {
      const q = vow[k]!, v = seq[q]!, s1 = sh % 3 + (k ? 0 : 3);
      // the word before: its vowel of the same count, if that vowel came from the same letter (inside the shared part)
      const e = k < prevSt.length && prevVowAt[k] === at[q] && at[q]! < lcp ? prevSt[k]! : 3;
      cm.sel = 20 + (nv > 3 ? 3 : nv) * 4 + (e === 3 ? 3 : sameS ? e : 3);
      h[0] = mix(mix(mix(41, v), sh), nv);
      h[1] = mix(mix(mix(mix(43, v), seq[q + 1] ?? 0), seq[q + 2] ?? 0), (k === nv - 1 ? 8 : 0) + s1);
      h[2] = mix(mix(mix(44, sh), nv), k);
      h[3] = mix(mix(mix(mix(46, e), sameS), v), s1);
      h[4] = mix(mix(mix(suf4, nv - k), nv), sh); // the word's last four letters
      const s = cm.ranked(128 + v, g ? g.st[k]! : -1, 3);
      if (s !== e) sameS = 0;
      st.push(s); vowAt.push(at[q]!); sh = sh * 3 + s; if (sh > 1e6) sh = 1e6 + s;
    }
    prev = w; prevCh = ch; prevSt = st; prevVowAt = vowAt;
    yield {w, ch, st};
  }
}

const VS = PH.slice(1, NV + 1).flatMap(p => [p + '0', p + '1', p + '2']);
function arpa(e: Entry): string[] {
  const a: string[] = []; let k = 0;
  for (const c of e.ch) for (const v of c) a.push(v <= NV ? VS[v * 3 - 3 + e.st[k++]!]! : PH[v]!);
  return a;
}
const count = (buf: Uint8Array) => buf[0]! | buf[1]! << 8 | buf[2]! << 16;
/** The file: the number of entries (3 bytes, little endian), then the coded stream. Writer only (tools/en-pack.ts). */
export function encodeDict(entries: Entry[]): Uint8Array {
  const cm = new CM();
  for (const _ of codec(cm, entries.length, entries)) ;
  const body = cm.finish(), buf = new Uint8Array(body.length + 3);
  buf[0] = entries.length & 255; buf[1] = entries.length >> 8 & 255; buf[2] = entries.length >> 16; buf.set(body, 3);
  return buf;
}
/** The dictionary of a file written by tools/en-pack.ts: word -> ARPAbet, the same as parseCmudict gives for these words. */
export function decodeDict(buf: Uint8Array): Map<string, string[]> {
  const d = new Map<string, string[]>();
  for (const e of codec(new CM(buf.subarray(3)), count(buf), null)) d.set(e.w, arpa(e));
  return d;
}
/** The same without holding the page up: reads for `ms` at a time into `d`, lets the page run, goes on (the file's first words are usable first). */
export async function decodeDictSliced(buf: Uint8Array, d: Map<string, string[]>, ms = 15, onPart?: () => void): Promise<void> {
  let until = performance.now() + ms;
  for (const e of codec(new CM(buf.subarray(3)), count(buf), null)) {
    d.set(e.w, arpa(e));
    if (performance.now() > until) { onPart?.(); await new Promise(r => setTimeout(r)); until = performance.now() + ms; }
  }
  onPart?.();
}
