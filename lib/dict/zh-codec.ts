// The Chinese dictionary (assets/cedict/zh.txt) as one arithmetic-coded stream (assets/cedict/zh.bin), read with the model of cm.ts.
// decodeZh gives the very ZhData that parseZhData gives for zh.txt. The writer (tools/dict-pack.ts) runs the same codec() with the answers given.
//
// The file: the count of words, how many are ranked, the chars in use (sorted, as gaps); then the words in the order of zh.txt
// (so a word's rank is its place: nothing is stored for it). The model starts empty: no table of usual readings or usual
// traditional forms, it learns each char's from the words read so far. A word is stored as
//   - is it after the word before in the sort order? (the unranked words all are, and the ranked ones of equal count)
//   - if so: where it branches off the word before; its first new char is then known to be a later one than that word had there
//   - its chars (a char is its number among the chars in use: 14 yes/no from the top), "ends here?" before each.
//     What the model looks at: the char before, how often each char came, whether the word so far is a word already read,
//     and for the sorted rest the ranked word that goes on from here (the ranked words are sorted once they are all read)
//   - for each char its reading: "the one this char had most often? the next one? ..." else a syllable (known or spelled) and a tone
//   - for each char its traditional form, asked the same way (the first guess is the char itself)
import {CM, mix, nodeKey} from './cm.ts';
import {num as numBits} from './parts.ts';
import type {ZhData} from '../zh.ts';

export const TB = 22; // log2 of the table of contexts (bytes): 4 MB while reading
export const KINDS = 10, SELS = 160, DIRECT = 3 << 15;
const K_HEAD = 0, K_GT = 1, K_LCP = 2, K_END = 3, K_CHAR = 4, K_PY = 6, K_PYX = 7, K_TR = 8, K_TRX = 9;
const AB = 14, RS = 8, TS = 8, ML = 32; // bits of a char number; readings and traditional forms kept per char; longest word

/** What the writer gives: sort values of the chars in use, how many words are ranked, the words (chars as numbers, a syllable and a traditional char for each). */
export type Given = {alpha: number[]; ranked: number; rows: {k: number[]; t: number[]; py: string[]}[]};
/** What a step leaves: the word's n chars k, their traditional forms t, their readings py (numbers into chars / syl). */
export type Out = {n: number; k: Int32Array; t: Int32Array; py: Int32Array; chars: string[]; syl: (id: number) => string; ranked: number; count: number};

// a char's place in the order of JS strings (UTF-16), as one number: the pairs come before U+E000
const toChar = (v: number) => String.fromCodePoint(v < 0xD800 ? v : v < 0x10D800 ? v - 0xD800 + 0x10000 : v - 0x100000);
export const sortValue = (c: string) => { const cp = c.codePointAt(0)!; return cp < 0xD800 ? cp : cp >= 0x10000 ? cp - 0x10000 + 0xD800 : cp + 0x100000; };

export function* codec(cm: CM, g: Given | null): Generator<Out> {
  const h = cm.h;
  const num = (ctx: number, v: number) => numBits(cm, ctx, v);
  cm.kind = K_HEAD; cm.sel = 0; cm.n = 1;
  const count = num(1, g ? g.rows.length : -1), ranked = num(2, g ? g.ranked + 1 : -1) - 1, nA = num(3, g ? g.alpha.length : -1);
  const chars: string[] = [];
  for (let i = 0, v = 0; i < nA; i++) { v += num(4, g ? g.alpha[i]! - v : -1); chars.push(toChar(v)); }

  // per char: the readings it had (syllable * 8 + tone) and the traditional forms, each list in the order of how often
  const rid = new Uint16Array(nA * RS), rcnt = new Uint16Array(nA * RS), rn = new Uint8Array(nA);
  const tid = new Uint16Array(nA * TS), tcnt = new Uint16Array(nA * TS), tn = new Uint8Array(nA).fill(1);
  for (let c = 0; c < nA; c++) tid[c * TS] = c;
  const bases: string[] = [], baseIdx = new Map<string, number>(), sylStr: string[] = [];
  const syl = (id: number) => sylStr[id] ??= bases[id >> 3]! + (id & 7);
  const up = (ids: Uint16Array, cnt: Uint16Array, b: number, r: number) => { // one more of the r-th of a list: it moves up past the rarer ones
    const v = ids[b + r]!, c = cnt[b + r]! < 65535 ? cnt[b + r]! + 1 : 65535;
    for (; r > 0 && cnt[b + r - 1]! < c; r--) { ids[b + r] = ids[b + r - 1]!; cnt[b + r] = cnt[b + r - 1]!; }
    ids[b + r] = v; cnt[b + r] = c;
  };
  const add = (ids: Uint16Array, cnt: Uint16Array, ns: Uint8Array, c: number, S: number, v: number): number => { // a new one: at the end (a full list loses its last)
    const r = ns[c]! < S ? ns[c]!++ : S - 1;
    ids[c * S + r] = v; cnt[c * S + r] = 0;
    return r;
  };
  const learn = (c: number, id: number) => { // a traditional char is read as its simplified one was
    let r = 0; const b = c * RS, nc = rn[c]!;
    while (r < nc && rid[b + r] !== id) r++;
    up(rid, rcnt, b, r < nc ? r : add(rid, rcnt, rn, c, RS, id));
  };

  let cur = new Int32Array(ML), prev = new Int32Array(ML);
  const curPy = new Int32Array(ML), curT = new Int32Array(ML);
  // for each beginning of the word (by its length), while the words come sorted: the chars that followed it so far (hashed), how many, whether it is a word itself
  const hist = new Int32Array(ML + 1), nch = new Int32Array(ML + 1), term = new Int32Array(ML + 1);
  const out: Out = {n: 0, k: cur, t: curT, py: curPy, chars, syl, ranked, count};
  const known = new Uint8Array(1 << 19), ph = new Int32Array(ML + 1), bnd = new Uint8Array(ML + 1); // the words read so far (a bit for each, by hash); the hash of each beginning of the word, and whether it is such a word
  // the ranked words, sorted once they are all read: a word of the sorted rest often goes on from one of them
  const rs: number[] = [], ro: number[] = [0]; let order = new Int32Array(0), nR = 0;
  const cmpR = (i: number, L: number): number => { // ranked word i against cur[0..L)
    const o = ro[i]!, len = ro[i + 1]! - o;
    for (let k = 0; k < L; k++) { if (k >= len) return -1; const d = rs[o + k]! - cur[k]!; if (d) return d; }
    return len === L ? 0 : 1;
  };
  const lower = (L: number): number => { let a = 0, b = nR; while (a < b) { const m = (a + b) >> 1; if (cmpR(order[m]!, L) < 0) a = m + 1; else b = m; } return a; };
  const follows = (q: number, L: number): number => { // the char at L of the q-th ranked word if it begins with cur[0..L) and goes on, else -1
    if (q >= nR) return -1;
    const o = ro[order[q]!]!;
    if (ro[order[q]! + 1]! - o <= L) return -1;
    for (let k = 0; k < L; k++) if (rs[o + k] !== cur[k]) return -1;
    return rs[o + L]!;
  };
  let pl = 0, gt1 = 1, gt2 = 1;
  for (let wi = 0; wi < count; wi++) {
    const r = g ? g.rows[wi]! : null;
    if (wi === ranked && wi > 0) { nR = ranked; order = new Int32Array(nR).map((_, i) => i).sort((a, b) => { const oa = ro[a]!, ob = ro[b]!, la = ro[a + 1]! - oa, lb = ro[b + 1]! - ob; for (let k = 0; k < la && k < lb; k++) { const d = rs[oa + k]! - rs[ob + k]!; if (d) return d; } return la - lb; }); }
    const rb = wi < ranked ? 32 - Math.clz32(wi + 1) : 20; // how far down the ranked words
    // ---- after the word before?
    let gt = 1;
    if (wi > 0) {
      if (r) { let i = 0; while (i < pl && i < r.k.length && prev[i] === r.k[i]) i++; gt = i === pl || (i < r.k.length && r.k[i]! > prev[i]!) ? 1 : 0; }
      cm.kind = K_GT; cm.sel = 1; cm.n = 3;
      h[0] = mix(20, rb); h[1] = mix(mix(21, gt1), gt2); h[2] = mix(mix(22, prev[0]! >> 9), rb);
      gt = cm.bit(1, r ? gt : -1);
    }
    // ---- where it branches off the word before: walking up from its end, "does this beginning go on in another way?"
    let lcp = 0;
    if (gt) {
      if (r) while (lcp < pl && lcp < r.k.length && prev[lcp] === r.k[lcp]) lcp++;
      cm.kind = K_LCP; cm.n = 3;
      let d = pl;
      for (; d > 0; d--) {
        const t = pl - d < 7 ? pl - d : 7, nc = nch[d]! < 3 ? nch[d]! : 3, tm = term[d]!;
        cm.sel = 3 + t;
        h[0] = mix(mix(30, t), tm * 4 + nc);
        h[1] = mix(mix(mix(31, d), pl), rb);
        h[2] = mix(mix(mix(32, hist[d]!), prev[d - 1]!), tm);
        if (cm.bit(1, r ? (lcp === d ? 1 : 0) : -1)) break;
      }
      lcp = d;
      for (let k = lcp + 1; k <= pl; k++) hist[k] = nch[k] = term[k] = 0;
    } else for (let k = 0; k <= pl; k++) hist[k] = nch[k] = term[k] = 0;
    // ---- the new chars
    for (let k = 0; k < lcp; k++) cur[k] = prev[k]!;
    ph[0] = 7; bnd[0] = 1;
    for (let k = 0; k < lcp; k++) { const x = ph[k + 1] = mix(ph[k]!, cur[k]!) ; bnd[k + 1] = known[x >>> 13]! >> (x >>> 10 & 7) & 1; }
    let p = lcp;
    for (; ; p++) {
      const first = gt === 1 && p === lcp; // a sorted word's first new char: there is one, and it is after the one the word before had here
      const c1 = p > 0 ? cur[p - 1]! : nA, pc = p < 3 ? p : 3, isB = bnd[p]!;
      if (p > 0 && !first) {
        const kk = (p > 1 ? bnd[p - 2]! : 0) + 2 * (p > 2 ? bnd[p - 3]! : 0) + 4 * isB; // which beginnings of the word are words
        cm.kind = K_END; cm.sel = 11 + gt; cm.n = 5;
        h[0] = mix(mix(40, p), rb);
        h[1] = mix(41, c1);
        h[2] = mix(mix(42, kk), p);
        h[3] = mix(mix(43, p), gt ? p - lcp : 9);
        h[4] = mix(mix(44, c1), kk);
        if (cm.bit(1, r ? (p === r.k.length ? 1 : 0) : -1)) break;
      }
      if (p >= ML) throw new Error('word too long');
      const bound = first && lcp < pl ? prev[lcp]! + 1 : 0;
      // the ranked word that may go on here: the first one after this beginning (and after the bound)
      let xr = -1, inR = 0;
      if (nR && gt) {
        let q: number;
        if (bound) { cur[p] = bound; q = lower(p + 1); } else { q = lower(p); if (q < nR && cmpR(order[q]!, p) === 0) { inR = 1; q++; } }
        xr = follows(q, p);
      }
      cm.kind = K_CHAR + (bound ? 1 : 0); cm.n = xr >= 0 ? 3 : 2; cm.dn = 1; const dcls = (bound ? 2 : p ? 1 : 0) << (AB + 1);
      h[0] = mix(51, c1);
      const hOn = mix(60, nch[lcp]! < 7 ? nch[lcp]! : 7), sb = 13 + ((bound ? 1 : 0) + (isB ? 2 : 0)) * AB, want = r ? r.k[p]! : 0;
      const kg = mix(mix(62, inR * 2 + (bound ? 1 : 0)), pc);
      let node = 1, onb = bound ? 1 : 0, mr = xr >= 0 ? 1 : 0; // onb: every bit so far is the bound's; mr: every bit so far is the guess's
      for (let b = AB - 1; b >= 0; b--) {
        let y = 1;
        if (!(onb && (bound >> b & 1))) { // (on the bound a 1 of the bound can only be 1)
          cm.sel = sb + b; h[1] = onb ? hOn : 49;
          // the guess (the ranked word going on): what it says of this bit, if it still holds
          h[2] = mix(kg, (b * 2 + onb) * 3 + (mr ? 1 + (xr >> b & 1) : 0)) ^ nodeKey(node);
          cm.d[0] = dcls + (onb << AB) + node;
          y = cm.bit(node, r ? want >> b & 1 : -1);
          if (y) onb = 0;
        }
        if (mr && y !== (xr >> b & 1)) mr = 0;
        node = node << 1 | y;
      }
      cm.dn = 0;
      const c = cur[p] = node - (1 << AB), x = ph[p + 1] = mix(ph[p]!, c);
      bnd[p + 1] = known[x >>> 13]! >> (x >>> 10 & 7) & 1;
    }
    const n = p;
    if (wi < ranked) { for (let k = 0; k < n; k++) rs.push(cur[k]!); ro.push(rs.length); }
    hist[lcp] = mix(hist[lcp]!, cur[lcp]!); nch[lcp]!++; term[n] = 1;
    // ---- the reading of each char
    for (p = 0; p < n; p++) {
      const c = cur[p]!, b0 = c * RS, nc = rn[c]!, c1 = p ? cur[p - 1]! : nA, c2 = p + 1 < n ? cur[p + 1]! : nA;
      const posc = (p === n - 1 ? 2 : 0) + (p === 0 ? 1 : 0);
      let wantBase = -1, wantTone = 0, want = -1;
      if (r) { const s = r.py[p]!; wantBase = baseIdx.get(s.slice(0, -1)) ?? -1; wantTone = +s.slice(-1); if (wantBase >= 0) want = wantBase * 8 + wantTone; }
      let id = -1, rr = 0;
      cm.kind = K_PY; cm.n = 4;
      for (; rr < nc; rr++) {
        const cand = rid[b0 + rr]!, cn = rcnt[b0 + rr]!, cb = cn < 2 ? cn : cn < 4 ? 2 : cn < 16 ? 3 : 4, cr = c * 8 + rr;
        cm.sel = 80 + rr;
        h[0] = mix(70, cr);
        h[1] = mix(mix(71, cr), c1);
        h[2] = mix(mix(72, cr), c2);
        h[3] = mix(mix(mix(73, rr), nc), cb * 4 + posc);
        if (cm.bit(1, r ? (want === cand ? 1 : 0) : -1)) { id = cand; break; }
      }
      if (id < 0) { // none of them: the syllable of its first reading with another tone, or a syllable by its number, or a new one by its letters; then the tone
        cm.kind = K_PYX;
        let base = -1;
        const top = nc ? rid[b0]! : 0;
        if (nc) {
          cm.sel = 100; cm.n = 2; h[0] = mix(mix(80, top & 7), posc); h[1] = mix(mix(81, nc), posc);
          if (cm.bit(1, r ? (wantBase === top >> 3 ? 1 : 0) : -1)) base = top >> 3;
        }
        const same = base >= 0 ? 1 : 0;
        if (base < 0) {
          cm.sel = 101; cm.n = 2; h[0] = 82; h[1] = mix(83, nc ? 1 : 0);
          base = cm.sym(10, r ? (wantBase < 0 ? bases.length : wantBase) : -1);
          if (base === bases.length) {
            cm.sel = 102; cm.n = 2;
            const rs = r ? r.py[p]!.slice(0, -1) : '';
            let s = '';
            for (let hh = 84, last = 0; ; ) {
              h[0] = hh; h[1] = mix(85, last);
              const l = cm.sym(5, r ? (s.length < rs.length ? rs.charCodeAt(s.length) - 96 : 0) : -1);
              if (!l) break;
              if (s.length > 7) throw new Error('not a dictionary file');
              s += String.fromCharCode(96 + l); hh = mix(hh, l); last = l;
            }
            bases.push(s); baseIdx.set(s, base);
          }
        }
        cm.sel = 103; cm.n = 3; h[0] = mix(86, base); h[1] = mix(87, posc); h[2] = mix(mix(88, top & 7), same);
        id = base * 8 + cm.sym(3, r ? wantTone : -1);
        rr = add(rid, rcnt, rn, c, RS, id);
      }
      up(rid, rcnt, b0, rr);
      curPy[p] = id;
    }
    // ---- the traditional form of each char
    for (p = 0; p < n; p++) {
      const c = cur[p]!, b0 = c * TS, nt = tn[c]!, want = r ? r.t[p]! : -1;
      let t = -1, rr = 0;
      cm.kind = K_TR; cm.n = 2;
      for (; rr < nt; rr++) {
        const cand = tid[b0 + rr]!, cn = tcnt[b0 + rr]!, cb = cn < 2 ? cn : cn < 4 ? 2 : cn < 16 ? 3 : 4, cr = c * 8 + rr;
        cm.sel = 104 + rr;
        h[0] = mix(mix(93, cr), curPy[p]!);
        h[1] = mix(mix(mix(94, rr), nt), cb * 2 + (cand === c ? 1 : 0));
        if (cm.bit(1, r ? (want === cand ? 1 : 0) : -1)) { t = cand; break; }
      }
      if (t < 0) { // a form this char did not have yet: its number, guessed to be near the char's own
        cm.kind = K_TRX; cm.sel = 112; cm.n = 2;
        let node = 1, same = 1;
        for (let b = AB - 1; b >= 0; b--) {
          h[0] = 97; h[1] = mix(mix(98, b), same ? (c >> b & 1) + 1 : 0);
          const y = cm.bit(node, r ? want >> b & 1 : -1);
          if (y !== (c >> b & 1)) same = 0;
          node = node << 1 | y;
        }
        t = node - (1 << AB);
        rr = add(tid, tcnt, tn, c, TS, t);
      }
      up(tid, tcnt, b0, rr);
      curT[p] = t;
      if (t !== c) learn(t, curPy[p]!);
    }
    { const x = ph[n]!; known[x >>> 13]! |= 1 << (x >>> 10 & 7); let y = 7, two = 0; for (p = 0; p < n; p++) { y = mix(y, curT[p]!); if (curT[p] !== cur[p]) two = 1; } if (two) known[y >>> 13]! |= 1 << (y >>> 10 & 7); }
    out.n = n; out.k = cur;
    yield out;
    const x = prev; prev = cur; cur = x;
    pl = n; gt2 = gt1; gt1 = gt;
  }
}

const A: string[] = [];
function put(d: ZhData, o: Out, rank: number, keep?: (w: string) => boolean) {
  const n = o.n, {k, t, py, chars} = o;
  let two = false, key: string, pin: string;
  // join: one flat string (+= would keep a tree for the long ones)
  if (n === 1) { key = chars[k[0]!]!; pin = o.syl(py[0]!); two = t[0] !== k[0]; }
  else {
    A.length = n;
    for (let i = 0; i < n; i++) A[i] = o.syl(py[i]!);
    pin = A.join('');
    for (let i = 0; i < n; i++) { A[i] = chars[k[i]!]!; if (t[i] !== k[i]) two = true; }
    key = A.join('');
  }
  const e = {rank, py: pin};
  let kept = !keep || keep(key);
  if (kept) d.words.set(key, e);
  if (two) { A.length = n; for (let i = 0; i < n; i++) A[i] = chars[t[i]!]!; const tk = A.join(''); if (!keep || keep(tk)) { d.words.set(tk, e); kept = true; } }
  if (kept && n > d.max) d.max = n;
}
/** The ZhData of a file written by tools/dict-pack.ts: the same as parseZhData gives for zh.txt. */
export function decodeZh(buf: Uint8Array): ZhData {
  const d: ZhData = {words: new Map(), ranked: 0, max: 1};
  let rank = 0;
  for (const o of codec(new CM(buf, TB, KINDS, SELS, DIRECT), null)) { d.ranked = o.ranked; put(d, o, rank++); }
  return d;
}
/** The same without holding the page up: reads for `ms` at a time into `d`, lets the page run, goes on (the most frequent words come first). */
export async function decodeZhSliced(buf: Uint8Array, d: ZhData, ms = 15, onPart?: () => void, keep?: (w: string) => boolean): Promise<void> {
  let until = performance.now() + ms, rank = 0;
  for (const o of codec(new CM(buf, TB, KINDS, SELS, DIRECT), null)) {
    d.ranked = o.ranked; put(d, o, rank++, keep);
    if ((rank & 15) === 0 && performance.now() > until) { onPart?.(); await new Promise(r => setTimeout(r)); until = performance.now() + ms; }
  }
  onPart?.();
}
