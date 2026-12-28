// The part shared by the dictionary codecs (lib/dict/*-codec.ts): an adaptive context-mixing model in front of a binary arithmetic coder.
// The same class writes (bit(node, 0|1)) and reads (bit(node, -1)), so the two cannot drift apart. 32-bit integer arithmetic only:
// the same bits on any engine. Nothing here knows a language: a codec sets the contexts h[0..n), `kind` (what is asked) and `sel`
// (which set of weights), then asks yes/no questions.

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

const SKIP = 64, MAXC = 8, MAXD = 2, LIMIT = 1023, DLIMIT = 255;
const REC = new Int32Array(LIMIT + 1); for (let c = 0; c <= LIMIT; c++) REC[c] = Math.floor(65536 / (2 * c + 3));
export const mix = (h: number, x: number) => { h = Math.imul((h ^ x) + 0x9E3779B9, 0x85EBCA6B); return h ^ (h >>> 15); };

/** h[i] = x ^ nodeKey(node) makes context i the same at every node of a tree (bit() mixes the node into each context). */
export const nodeKey = (node: number) => Math.imul(node, 0x2545F491);

export class CM {
  h = new Int32Array(MAXC); n = 0; kind = 0; sel = 0; // set by the caller: the contexts (hashed), how many, what is asked, which weights
  t: Uint8Array; shift: number; // context (hashed with the question) -> what it saw
  sm: Int32Array; // (kind, context number, what it saw) -> probability of yes (16 bits) << 10 | how often used (up to 1023)
  w: Int32Array; // weights of the contexts, 65536 = 1
  idx = new Int32Array(MAXC); st = new Int32Array(MAXC);
  // contexts few enough to need no hashing: d[0..dn) are places in dp (probability of yes and how often used, as in sm)
  d = new Int32Array(MAXD); dn = 0; dp: Int32Array; dst = new Int32Array(MAXD);
  ac = new Int32Array([0, 0x7fffffff, 0, 0]); pos = 0; // arithmetic coder: low, high, the code being read (31 bits each) and the bit read ahead (bytes are 8)
  inp?: Uint8Array; out: number[] = [];
  /** tb: log2 of the table of contexts (bytes); the writer and the reader must agree on it, on kinds and on sels. */
  constructor(inp: Uint8Array | undefined, tb: number, kinds: number, sels: number, direct = 0) {
    this.dp = new Int32Array(direct).fill(32768 << 10);
    this.inp = inp; this.t = new Uint8Array(1 << tb); this.shift = 32 - tb;
    this.sm = new Int32Array(kinds * MAXC * 256);
    this.w = new Int32Array(sels * (MAXC + MAXD)).fill(0.3 * 65536);
    for (let s = 0; s < 256; s++) {
      const p = Math.floor(((s & 15) + 0.4) * 65535 / ((s >> 4) + (s & 15) + 0.8));
      for (let i = 0; i < kinds * MAXC; i++) this.sm[i * 256 + s] = p << 10;
    }
    if (inp) { const b = (i: number) => inp[i] ?? 0; this.ac[2] = b(0) << 23 | b(1) << 15 | b(2) << 7 | b(3) >> 1; this.ac[3] = b(3) & 1; this.pos = 4; }
  }
  /** Codes one yes/no at tree node `node` under the contexts h[0..n). y < 0: read it. */
  bit(node: number, y: number): number {
    const n = this.n, t = this.t, sm = this.sm, w = this.w, idx = this.idx, st = this.st, h = this.h, ac = this.ac, shift = this.shift;
    const smBase = this.kind * (MAXC * 256), wb = this.sel * (MAXC + MAXD), nk = nodeKey(node), dn = this.dn, d = this.d, dp = this.dp, dst = this.dst;
    let dot = 0;
    for (let i = 0; i < n; i++) {
      const j = Math.imul(h[i]! ^ nk, 0x9E3779B1) >>> shift, v = STRETCH[sm[smBase + (i << 8) + t[j]!]! >>> 14]!;
      idx[i] = j; st[i] = v; dot += Math.imul(w[wb + i]!, v) >> 4;
    }
    for (let i = 0; i < dn; i++) { const v = STRETCH[dp[d[i]!]! >>> 14]!; dst[i] = v; dot += Math.imul(w[wb + MAXC + i]!, v) >> 4; }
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
      const j = idx[i]!, s = t[j]!, k = smBase + (i << 8) + s, x = sm[k]!, c = x & 1023, p16 = x >>> 10;
      sm[k] = (p16 + (Math.imul(target - p16, REC[c]!) >> 15)) << 10 | (c < LIMIT ? c + 1 : c);
      t[j] = NEXT[yb | s]!;
      w[wb + i]! += (Math.imul(st[i]!, err) + 0x2000) >> 14;
    }
    for (let i = 0; i < dn; i++) {
      const k = d[i]!, x = dp[k]!, c = x & 1023, p16 = x >>> 10;
      dp[k] = (p16 + (Math.imul(target - p16, REC[c]!) >> 15)) << 10 | (c < DLIMIT ? c + 1 : c);
      w[wb + MAXC + i]! += (Math.imul(dst[i]!, err) + 0x2000) >> 14;
    }
    return y;
  }
  /** A number of `bits` bits, high bit first (v < 0: read it). */
  sym(bits: number, v: number): number {
    let node = 1;
    for (let b = bits - 1; b >= 0; b--) node = node << 1 | this.bit(node, v < 0 ? -1 : (v >> b) & 1);
    return node - (1 << bits);
  }
  finish(): Uint8Array { const x = this.ac[0]!; this.out.push(x >>> 23, (x >>> 15) & 255, (x >>> 7) & 255, (x & 127) << 1); return Uint8Array.from(this.out); }
}
