// The basic-word list (assets/ngsl/ngsl.txt: line n = the forms of the lemma ranked n, the lemma first) as one arithmetic-coded stream (assets/ngsl/ngsl.bin), read with the model of cm.ts.
// decodeNgsl gives the very Map that parseNgsl (here) builds from the text, as lib/kana.ts's ensureEn did (form -> line number, in the file's order; a form on two lines keeps its first place and its last number).
// A line is its lemma letter by letter, then each form letter by letter, the model looking at the lemma's letter at the same place, at how the form has
// left the lemma so far (its ending: s, ed, ing ...), and at the endings the forms before it had. A letter is 5 yes/no; "next form" and "end of line" are two more letters.
import {CM, mix} from './cm.ts';

export const TB = 20;
export const KINDS = 3, SELS = 16;
const ABC = "abcdefghijklmnopqrstuvwxyz'-", SP = 28, NL = 29, PAD = 30, ML = 40;

/** lines: what the writer gives (each line's forms). Yields each line's forms. */
export function* codec(cm: CM, lines: string[][] | null): Generator<string[]> {
  const h = cm.h;
  cm.kind = 0; cm.sel = 0; cm.n = 1; h[0] = 1;
  const count = cm.sym(16, lines ? lines.length : -1);
  const lem = new Int32Array(ML + 4).fill(PAD), cur = new Int32Array(ML + 4).fill(PAD), A: string[] = [];
  for (let li = 0; li < count; li++) {
    const given = lines ? lines[li]! : null, forms: string[] = [];
    let ln = 0, sufs = 7, pd = 0; // the endings of the forms so far (hashed); where the form before left the lemma
    for (let fi = 0; ; fi++) {
      const w = given ? given[fi]! : '';
      let m = 1, div = 0, suf = 0, p = 0, last = NL; // m: still the lemma's letters; div: where it left them; suf: the letters since (hashed)
      cur.fill(PAD);
      for (; ; p++) {
        if (p >= ML) throw new Error('word too long');
        const q = p + 3, c1 = cur[q - 1]!, c2 = cur[q - 2]!, c3 = cur[q - 3]!, pp = p < 10 ? p : 10;
        const want = given ? (p < w.length ? ABC.indexOf(w[p]!) : fi + 1 < given.length ? SP : NL) : -1;
        if (!fi) {
          cm.kind = 1; cm.sel = 1 + (p < 3 ? p : 3); cm.n = 6;
          h[0] = mix(11, pp);
          h[1] = mix(12, c1);
          h[2] = mix(mix(13, c1), c2);
          h[3] = mix(mix(mix(14, c1), c2), c3);
          h[4] = mix(mix(mix(mix(15, c1), c2), c3), p > 3 ? cur[q - 4]! : PAD);
          h[5] = mix(mix(16, pp), li < 300 ? 0 : 1);
        } else {
          const lc = m ? (p < ln ? lem[p]! : NL) : PAD, left = ln - (m ? p : div), l1 = ln ? lem[ln - 1]! : PAD, l2 = ln > 1 ? lem[ln - 2]! : PAD, l3 = ln > 2 ? lem[ln - 3]! : PAD;
          const lf = left < 3 ? left : 3, f = fi < 5 ? fi : 5;
          cm.kind = 2; cm.sel = 5 + (m ? (p < ln ? (ln - p < 3 ? ln - p : 3) : 4) : 5); cm.n = 8;
          h[0] = mix(mix(mix(21, m), lc), ln - p < 3 ? ln - p : 3);
          h[1] = mix(mix(mix(mix(22, suf), lf), l1), f);
          h[2] = mix(mix(mix(23, suf), sufs), lf);
          h[3] = mix(mix(mix(24, c1), c2), c3);
          h[4] = mix(mix(mix(mix(mix(25, suf), lf), l1), l2), l3);
          h[5] = mix(mix(mix(26, suf), f), m ? lc : PAD);
          h[6] = mix(mix(mix(mix(27, sufs), suf), l1), m);
          h[7] = mix(mix(mix(mix(28, suf), pd === (m ? -1 : div) ? 1 : 0), c1), m ? ln - p : -1);
        }
        const c = cm.sym(5, want);
        if (c >= PAD) throw new Error('not a list file');
        if (c >= SP) { last = c; break; }
        if (fi) {
          if (m && !(p < ln && lem[p] === c)) { m = 0; div = p; }
          if (!m) suf = mix(suf + 1, c);
        }
        cur[p + 3] = c;
      }
      if (!fi) { ln = p; for (let k = 0; k < p; k++) lem[k] = cur[k + 3]!; }
      else { if (m && p < ln) { div = p; suf = mix(suf + 1, SP); } sufs = mix(mix(sufs, suf), ln - div); pd = div; }
      A.length = p; for (let k = 0; k < p; k++) A[k] = ABC[cur[k + 3]!]!;
      forms.push(A.join(''));
      if (last === NL) break;
    }
    yield forms;
  }
}

/** form -> rank of its lemma (its line number from 1; a form on two lines keeps its first place and its last number), from the text file. */
export const parseNgsl = (text: string): Map<string, number> => new Map(text.trim().split('\n').flatMap((line, i) => line.split(' ').map(w => [w, i + 1] as const)));

/** The same Map from a file written by tools/dict-pack.ts. */
export function decodeNgsl(buf: Uint8Array): Map<string, number> {
  const ranks = new Map<string, number>();
  let i = 0;
  for (const forms of codec(new CM(buf, TB, KINDS, SELS), null)) { i++; for (const w of forms) ranks.set(w, i); }
  return ranks;
}
/** The same without holding the page up: reads for `ms` at a time, lets the page run, goes on. */
export async function decodeNgslSliced(buf: Uint8Array, ms = 15, onPart?: () => void, keep?: (w: string) => boolean): Promise<Map<string, number>> {
  const ranks = new Map<string, number>();
  let i = 0, until = performance.now() + ms;
  for (const forms of codec(new CM(buf, TB, KINDS, SELS), null)) {
    i++; for (const w of forms) if (!keep || keep(w)) ranks.set(w, i);
    if ((i & 15) === 0 && performance.now() > until) { onPart?.(); await new Promise(r => setTimeout(r)); until = performance.now() + ms; }
  }
  onPart?.();
  return ranks;
}
