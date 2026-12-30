// Reads the Chinese dictionary of pronpack's codec version 2 (crates/pronpack/src/zh2.rs): sorted blocks of words, coded with
// fixed tables (rANS), decoded when a lookup first touches them (assets/cedict/zh.bin, written by pronpack: tools/dict-pack.ts zh). `openZh2(bytes)` gives an object
// that lib/zh.ts takes for its ZhData (zhSegment, zhPinyin and zhSandhi only call words.get and read ranked and max).
// A word that is not ranked comes back with rank = ranked (lib/zh.ts only ever takes min(rank, ranked)).

const LOW = 1 << 23, ML = 32;
// the tables, as in zh2.rs
const T_ALPHA = 0, T_TRN = 1, T_TRV = 2, T_SYB = 3, T_LET = 4, T_TONE = 5, T_RDN = 6, T_RDV = 8, T_RDS = 9, T_BUCKET = 10, T_SEPN = 14, T_NROWS = 15, T_LCP = 16,
  T_LEN = T_LCP + 24, T_GAP = T_LEN + 4, T_CH = T_GAP + 24, T_KV = T_CH + 6, T_RKF = T_KV + 1, T_RANK = T_RKF + 32, T_PY = T_RANK + 16, T_TR = T_PY + 7, NTABLES = T_TR + 3;
// how large a char's number is: 0..7
const size = (p: number) => Math.min((32 - Math.clz32(p | 1)) >> 1, 7);

// per symbol its frequency and the sum of those before (one more: 4096)
type Table = {f: Uint16Array; c: Uint16Array};
const bad = (what: string) => new Error(`not a version-2 Chinese dictionary (${what})`);

/** The rANS reader of rans.rs: past the end it reads zeros and says so in `bad`. */
class Dec {
  x: number; pos: number; bad = false; b: Uint8Array; end: number; t: Table[];
  constructor(b: Uint8Array, end: number, start: number, t: Table[]) {
    this.b = b; this.end = end; this.t = t;
    this.x = ((b[start]! << 24) | (b[start + 1]! << 16) | (b[start + 2]! << 8) | b[start + 3]!) >>> 0;
    this.pos = start + 4;
    if (end - start < 4) this.bad = true;
  }
  fill() {
    while (this.x < LOW) {
      if (this.pos >= this.end) this.bad = true;
      this.x = ((this.x << 8) | (this.pos < this.end ? this.b[this.pos]! : 0)) >>> 0;
      this.pos++;
    }
  }
  raw(bits: number): number {
    const v = this.x & ((1 << bits) - 1);
    this.x >>>= bits;
    this.fill();
    return v;
  }
  num(table: number): number {
    const t = this.t[table]!, v = this.x & 4095, c = t.c;
    if (!t.f.length) { this.bad = true; return 0; }
    // the symbol whose stretch has v: no 4096-entry table per context (133 contexts would be half a megabyte)
    let s = 0, hi = t.f.length - 1;
    while (s < hi) { const m = (s + hi + 1) >> 1; if (c[m]! <= v) s = m; else hi = m - 1; }
    this.x = t.f[s]! * (this.x >>> 12) + v - t.c[s]!;
    this.fill();
    if (s < 64) return s;
    const e = 6 + ((s - 64) >> 2), nb = e - 2;
    const lo = nb > 16 ? this.raw(nb - 16) * 65536 + this.raw(16) : this.raw(nb);
    return 2 ** e + ((s - 64) & 3) * 2 ** nb + lo;
  }
}

type Entry = {rank: number; py: string};
// a block's words, in one array: [0] = how many (n), then where each ends (chars from the block's start), each one's rank, then per char
// its class (the place by use of the class's first member), then per char: which member the key has (bits 0..3), which reading (3..9),
// which traditional form (9..15). 2 numbers a char and 2 a word: all of CC-CEDICT is 1.4 MB.
type Block = Uint16Array;
const sortValue = (cp: number) => cp < 0xD800 ? cp : cp >= 0x10000 ? cp - 0x10000 + 0xD800 : cp + 0x100000;
const unzig = (v: number) => (v >>> 1) ^ -(v & 1);
// a[a0..a1) against b[0..bn): < 0, 0, > 0
const cmp = (a: Uint16Array, a0: number, a1: number, b: Uint16Array, bn: number): number => {
  const n = Math.min(a1 - a0, bn);
  for (let i = 0; i < n; i++) { const d = a[a0 + i]! - b[i]!; if (d) return d; }
  return a1 - a0 - bn;
};

export type Zh2 = {words: {get(key: string): Entry | undefined}; ranked: number; max: number};

export function openZh2(file: Uint8Array): Zh2 {
  // with pronpack's header (PRPK ... source, licence) or the body alone
  let at = 0;
  if (file[0] === 0x50 && file[1] === 0x52 && file[2] === 0x50 && file[3] === 0x4B) { at = 20; at += 2 + (file[at]! | file[at + 1]! << 8); at += 2 + (file[at]! | file[at + 1]! << 8); }
  if (file.length < at + 8 || file[at] !== 0x5A || file[at + 1] !== 0x48 || file[at + 2] !== 0x32 || file[at + 3] !== 2) throw bad('magic');
  const hlen = (file[at + 4]! | file[at + 5]! << 8 | file[at + 6]! << 16 | file[at + 7]! << 24) >>> 0;
  let p = at + 8;
  const hend = p + hlen;
  if (hend > file.length) throw bad('head');
  const u = (): number => { let v = 0, m = 1; for (;;) { if (p >= hend) throw bad('head'); const b = file[p++]!; v += (b & 127) * m; if (b < 128) return v; m *= 128; } };
  const ranked = u(), rows = u(), max = u(), keys = u(), na = u(), nsyl = u(), nb = u();
  // shortcut: a rank is kept in 16 bits (CC-CEDICT ranks 29,095 words); a file with more needs a wider array
  if (na > 65535 || nsyl > 65535 || max > ML || nb > file.length || ranked > 65535) throw bad('head');
  const tables: Table[] = [];
  for (let t = 0; t < NTABLES; t++) {
    const n = u();
    if (n > 168) throw bad('table');
    const f = new Uint16Array(n), c = new Uint16Array(n);
    for (let i = 0, sum = 0; i < n;) { const v = u(); f[i] = v; c[i++] = sum; sum += v; if (sum > 4096) throw bad('table'); if (!v) for (let k = u(); k > 0 && i < n; k--) c[i++] = sum; }
    tables.push({f, c});
  }
  const mlen = u(), offs = [hend + mlen];
  for (let i = 0; i < nb; i++) offs.push(offs[i]! + u());
  if (offs[nb] !== file.length || p !== hend) throw bad('lengths');

  // ---- the tables' stream
  const d = new Dec(file, offs[0]!, hend, tables);
  const alpha = new Int32Array(na);
  for (let i = 0, v = 0; i < na; i++) { v += d.num(T_ALPHA); alpha[i] = v; }
  // per char its traditional forms: char c's are tradV[tradAt[c] .. tradAt[c + 1]) (one list, not 14,000 small arrays)
  const tradAt = new Uint32Array(na + 1), tv: number[] = [];
  for (let ch = 0; ch < na; ch++) {
    const n = d.num(T_TRN);
    if (n > 64 || d.bad) throw bad('forms');
    for (let i = 0; i < n; i++) { const t = ch + unzig(d.num(T_TRV)); if (t < 0 || t >= na) throw bad('forms'); tv.push(t); }
    tradAt[ch + 1] = tv.length;
  }
  const tradV = Uint16Array.from(tv);

  // classes (chars joined by "is a traditional form of"): Model::classes of zh2.rs
  const par = new Uint16Array(na).map((_, i) => i), target = new Uint8Array(na);
  const find = (x: number) => { while (par[x] !== x) { par[x] = par[par[x]!]!; x = par[x]!; } return x; };
  for (let c = 0; c < na; c++) for (let i = tradAt[c]!; i < tradAt[c + 1]!; i++) { const t = tradV[i]!; if (t !== c) { target[t] = 1; const a = find(c), b = find(t); par[Math.max(a, b)] = Math.min(a, b); } }
  const roots = new Uint16Array(na).map((_, c) => find(c)), first = roots.slice(), chosen = new Uint8Array(na);
  for (let c = 0; c < na; c++) { const r = roots[c]!; if (!target[c] && !chosen[r]) { chosen[r] = 1; first[r] = c; } }
  const rep = new Uint16Array(na).map((_, c) => chosen[roots[c]!] ? first[roots[c]!]! : roots[c]!);
  // the members of the class whose first is c: memV[memAt[c] .. memAt[c + 1]), itself first, then the others ascending
  const memAt = new Uint32Array(na + 1), memV = new Uint16Array(na);
  for (let c = 0; c < na; c++) memAt[rep[c]! + 1]!++;
  for (let c = 0; c < na; c++) memAt[c + 1]! += memAt[c]!;
  { const fill = memAt.slice(); for (let c = 0; c < na; c++) if (rep[c] === c) memV[fill[c]!++] = c; for (let c = 0; c < na; c++) if (rep[c] !== c) memV[fill[rep[c]!]!++] = c; }
  for (let c = 0; c < na; c++) if (memAt[c + 1]! - memAt[c]! > 8) throw bad('forms');

  const syl: string[] = [], bases: string[] = [];
  for (let i = 0; i < nsyl; i++) {
    const b = d.num(T_SYB);
    if (b > bases.length || d.bad) throw bad('syllable');
    if (b === bases.length) {
      let s = '';
      for (let l; (l = d.num(T_LET)) !== 0;) { if (l > 26 || s.length > 7) throw bad('syllable'); s += String.fromCharCode(96 + l); }
      bases.push(s);
    }
    const tone = d.num(T_TONE);
    if (tone > 9) throw bad('syllable');
    syl.push(bases[b]! + tone);
  }
  // the readings: of the first member of every class, then of the others (mostly the first member's)
  const reads: number[][] = new Array(na);
  for (let other = 0; other < 2; other++) for (let ch = 0; ch < na; ch++) {
    if (+(rep[ch] !== ch) !== other) continue;
    const n = d.num(T_RDN + other), mine: number[] = reads[ch] = [], one = reads[rep[ch]!]!;
    if (n > 64 || d.bad) throw bad('readings');
    for (let i = 0; i < n; i++) {
      let s: number;
      if (other) { const j = d.num(T_RDS); if (j > one.length) throw bad('readings'); s = j < one.length ? one[j]! : d.num(T_RDV); } else s = d.num(T_RDV);
      if (s >= nsyl) throw bad('readings');
      mine.push(s);
    }
  }
  const readAt = new Uint32Array(na + 1);
  for (let c = 0; c < na; c++) readAt[c + 1] = readAt[c]! + reads[c]!.length;
  const readV = new Uint16Array(readAt[na]!);
  for (let c = 0; c < na; c++) readV.set(reads[c]!, readAt[c]!);
  // the chars by how often they are used
  const bucket = new Uint8Array(na);
  for (let c = 0; c < na; c++) if (rep[c] === c) bucket[c] = Math.min(d.num(T_BUCKET + Math.min(readAt[c + 1]! - readAt[c]!, 3)), 15);
  const ord = new Uint16Array(na).map((_, i) => i).sort((a, b) => bucket[b]! - bucket[a]! || a - b), place = new Uint16Array(na);
  ord.forEach((c, i) => { place[c] = i; });
  // the index: block b's entry is sepV[sepAt[b] .. sepAt[b + 1])
  const sepAt = new Uint32Array(nb + 1), sv: number[] = [];
  for (let b = 0; b < nb; b++) {
    const n = d.num(T_SEPN);
    if (n > ML || d.bad) throw bad('index');
    for (let i = 0; i < n; i++) { const hi = d.raw(8), id = hi << 8 | d.raw(8); if (id >= na) throw bad('index'); sv.push(id); }
    sepAt[b + 1] = sv.length;
  }
  const sepV = Uint16Array.from(sv);
  if (d.bad) throw bad('tables');

  // ---- a block: code_block of zh2.rs
  const blocks = new Map<number, Block | null>(); // every block read stays (throwing them away made a 1,000-line subtitle 8 times slower for 1 MB)
  let F = new Uint16Array(8192), V = new Uint16Array(8192), E = new Uint16Array(1024), R = new Uint16Array(1024); // the block being read
  const grow = (a: Uint16Array) => { const b = new Uint16Array(a.length * 2); b.set(a); return b; };
  const decode = (bi: number): Block | null => {
    const d = new Dec(file, offs[bi + 1]!, offs[bi]!, tables);
    const n = d.num(T_NROWS);
    if (n > 65535) return null;
    while (n > E.length) { E = grow(E); R = grow(R); }
    let from = 0, len = 0, plcp = 0;
    for (let wi = 0; wi < n; wi++) {
      const start = len, plen = start - from, lcp = d.num(T_LCP + Math.min(plen, 5) * 4 + Math.min(plcp, 3));
      if (lcp > plen) return null;
      const end = start + lcp + d.num(T_LEN + Math.min(lcp, 3));
      if (end === start || end - start > ML || end > 65535 || d.bad) return null;
      if (end > F.length) { F = grow(F); V = grow(V); }
      for (let i = 0; i < lcp; i++) F[start + i] = F[from + i]!;
      for (let i = lcp; start + i < end; i++) {
        let id: number;
        if (i === lcp && lcp < plen) { const prev = F[from + lcp]!; id = prev + 1 + d.num(T_GAP + Math.min(lcp, 2) * 8 + size(prev)); }
        else id = d.num(T_CH + Math.min(i, 2) * 2 + +(start + i + 1 === end));
        if (id >= na) return null;
        F[start + i] = id;
      }
      let rare = 0;
      for (let i = start; i < end; i++) {
        const f = F[i]!, c = ord[f]!, mn = memAt[c + 1]! - memAt[c]!;
        if (f > rare) rare = f;
        const v = mn > 1 ? d.num(T_KV) : 0;
        if (v >= mn) return null;
        V[i] = v;
      }
      const lt = Math.min(end - start, 4) - 1;
      rare = size(rare);
      const r = d.num(T_RKF + lt * 8 + rare) === 1 ? d.num(T_RANK + lt * 4 + (rare >> 1)) : ranked;
      if (r > ranked) return null;
      R[wi] = r;
      for (let i = start; i < end; i++) {
        const k = memV[memAt[ord[F[i]!]!]! + V[i]!]!, rn = readAt[k + 1]! - readAt[k]!, tn = tradAt[k + 1]! - tradAt[k]!;
        const ri = rn > 1 ? d.num(T_PY + Math.min(rn, 8) - 2) : 0, ti = tn > 1 ? d.num(T_TR + Math.min(tn, 4) - 2) : 0;
        if (ri >= rn || ti >= tn) return null;
        V[i] = V[i]! | ri << 3 | ti << 9;
      }
      E[wi] = len = end;
      from = start; plcp = lcp;
    }
    if (d.bad) return null;
    const a = new Uint16Array(1 + 2 * n + 2 * len);
    a[0] = n; a.set(E.subarray(0, n), 1); a.set(R.subarray(0, n), 1 + n); a.set(F.subarray(0, len), 1 + 2 * n); a.set(V.subarray(0, len), 1 + 2 * n + len);
    return a;
  };

  const ids = new Uint16Array(ML), fold = new Uint16Array(ML);
  // the key's char (trad = 0) or the traditional form's (1) of char j of a block
  const charAt = (a: Block, f0: number, len: number, j: number, trad: number): number => {
    const v = a[f0 + len + j]!, k = memV[memAt[ord[a[f0 + j]!]!]! + (v & 7)]!;
    return trad ? tradV[tradAt[k]! + (v >> 9)]! : k;
  };
  const pinyin = (a: Block, w: number): string => {
    const n = a[0]!, f0 = 1 + 2 * n, len = a[n]!;
    let s = '';
    for (let j = w ? a[w]! : 0; j < a[1 + w]!; j++) { const v = a[f0 + len + j]!, k = memV[memAt[ord[a[f0 + j]!]!]! + (v & 7)]!; s += syl[readV[readAt[k]! + (v >> 3 & 63)]!]; }
    return s;
  };
  // what a lookup gives: the pinyin is put together when it is asked for (the segmentation asks only for the rank)
  class Hit { a: Block; w: number; rank: number; constructor(a: Block, w: number, rank: number) { this.a = a; this.w = w; this.rank = rank; } get py() { return pinyin(this.a, this.w); } }
  const get = (word: string): Entry | undefined => {
    let n = 0;
    for (let i = 0; i < word.length; i++) {
      const cp = word.codePointAt(i)!;
      if (cp > 0xFFFF) i++;
      if (n === ML) return undefined;
      // the char's number: its place among the chars in use
      const v = sortValue(cp);
      let a = 0, b = na;
      while (a < b) { const m = (a + b) >> 1; if (alpha[m]! < v) a = m + 1; else b = m; }
      if (a === na || alpha[a] !== v) return undefined;
      ids[n] = a; fold[n++] = place[rep[a]!]!;
    }
    // the last block whose index entry is not after the word
    let a = 0, b = nb;
    while (a < b) { const m = (a + b) >> 1; if (cmp(sepV, sepAt[m]!, sepAt[m + 1]!, fold, n) <= 0) a = m + 1; else b = m; }
    if (a === 0) return undefined;
    const bi = a - 1;
    let blk = blocks.get(bi);
    if (blk === undefined) {
      blk = decode(bi);
      blocks.set(bi, blk);
    }
    if (!blk) return undefined;
    const N = blk[0]!, f0 = 1 + 2 * N, len = blk[N]!;
    a = 0; b = N;
    while (a < b) { const m = (a + b) >> 1; if (cmp(blk, f0 + (m ? blk[m]! : 0), f0 + blk[1 + m]!, fold, n) < 0) a = m + 1; else b = m; }
    let best = -1, bs = 0;
    for (; a < N; a++) {
      const s = a ? blk[a]! : 0, e = blk[1 + a]!;
      if (cmp(blk, f0 + s, f0 + e, fold, n) !== 0) break;
      let hit = 0;
      for (let t = 0; t < 2 && !hit; t++) { hit = 1; for (let j = 0; j < n; j++) if (charAt(blk, f0, len, s + j, t) !== ids[j]) { hit = 0; break; } }
      if (!hit) continue;
      // the later in zh.txt: the higher rank, an unranked word after a ranked one, of two unranked the later key (the words are n chars both)
      const r = blk[1 + N + a]!;
      let later = best < 0;
      if (!later) {
        const rb = blk[1 + N + best]!;
        if (rb !== r) later = rb < r;
        else for (let j = 0; j < n; j++) { const x = charAt(blk, f0, len, bs + j, 0) - charAt(blk, f0, len, s + j, 0); if (x) { later = x < 0; break; } }
      }
      if (later) { best = a; bs = s; }
    }
    return best < 0 ? undefined : new Hit(blk, best, blk[1 + N + best]!);
  };
  return {words: {get}, ranked, max};
}
