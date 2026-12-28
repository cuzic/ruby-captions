// Parts the dictionary codecs share (lib/dict/*-codec.ts); like cm.ts they know no language.
import {CM, mix} from './cm.ts';

/** A number >= 1 (v < 0: read it): how many bits, then the bits under the top one. The caller has set cm.kind, cm.sel and cm.n = 1. */
export function num(cm: CM, ctx: number, v: number): number {
  const h = cm.h;
  h[0] = mix(ctx, 99);
  const nb = cm.sym(5, v < 0 ? -1 : 32 - Math.clz32(v));
  let x = 1;
  for (let b = nb - 2; b >= 0; b--) { h[0] = mix(mix(ctx, nb), b > nb - 4 ? x : 0); x = x << 1 | cm.bit(1, v < 0 ? -1 : v >> b & 1); }
  return x;
}

/** Rows of numbers 0..cols-1, each row ordered by how often its numbers came: ranked(key, v) asks "this one? the next?" down row `key`
 * (v < 0: read it; the caller sets the contexts) and returns the number. Phones a letter made are coded this way (0 is "no more"). */
export function makeRanked(cm: CM, rows: number, cols: number): (key: number, v: number) => number {
  const cand = new Uint8Array(rows * cols), cnt = new Int32Array(rows * cols);
  for (let i = 0; i < cand.length; i++) cand[i] = i % cols;
  return (key, v) => {
    const b = key * cols;
    let r = 0;
    for (; r < cols - 1; r++) { const s = cand[b + r]!; if (cm.bit(1 + s, v < 0 ? -1 : v === s ? 1 : 0)) break; }
    v = cand[b + r]!;
    const c = cnt[b + v]! + 1; cnt[b + v] = c;
    for (; r > 0 && cnt[b + cand[b + r - 1]!]! < c; r--) { cand[b + r] = cand[b + r - 1]!; cand[b + r - 1] = v; }
    return v;
  };
}
