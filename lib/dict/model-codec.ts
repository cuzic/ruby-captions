// A learned spelling->IPA model (assets/de-ipa/de.txt, fr-ipa/fr.txt, pt-ipa/pt.txt: lib/ipa-model.ts's ModelData) as one
// arithmetic-coded stream (de.bin, fr.bin, pt.bin), read with the model of cm.ts. decodeModel gives the very ModelData that parseModel
// gives for the text file: the table, every node of the trie with its children in their order, every entry in its order.
// The writer (tools/dict-pack.ts) runs the same codec() with the answers given. Nothing here knows a language.
//
// The file: the chars in use (two lists, sorted, as gaps), the spelling units, the phone chunks (spelled); the trie; the entries.
// The model starts empty.
//   trie, each node before its children: has it children? its chunk (the same as its parent's? else "this one? the next?" down
//     the chunks the node's unit made so far, by how often); the features of its children (sorted: each is after the one before)
//   entry: its kind ('' / corrections / text), its word (lower case, in units: where it branches off the
//     word before, the new units; then where the capitals are), then
//     corrections: for each unit "said otherwise?", and if so the chunk (asked as in the trie, in the row of the unit)
//     text ("/IPA", "=kana|IPA|level ..."): char by char
import {CM, mix, nodeKey} from './cm.ts';
import {num as numBits} from './parts.ts';
import {decId, encId, makeToUnits, sayIds, type ModelData, type TrieNode} from '../ipa-model.ts';

export const TB = 22; // log2 of the table of contexts (bytes): 4 MB while reading
export const KINDS = 12, SELS = 96;
const K_HEAD = 0, K_KIDS = 1, K_ID = 2, K_FEAT = 3, K_TYPE = 4, K_LCP = 5, K_CASE = 7, K_FIX = 8, K_FIXID = 9, K_TEXT = 10, K_SAME = 11;
const AB = 7, TBITS = 8, ML = 64, MAXK = 16;
const OFFS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8];

/** What the writer gives: the model and the language's units. */
export type Given = {m: ModelData; units: string[]};
type Step = {part: number; m: ModelData};

export function* codec(cm: CM, g: Given | null, keep?: (w: string) => boolean): Generator<Step, ModelData> {
  const h = cm.h;
  const num = (ctx: number, v: number): number => { cm.kind = K_HEAD; cm.sel = 0; cm.n = 1; return numBits(cm, ctx, v); };
  const alphabet = (ctx: number, given: number[] | null): string[] => {
    const n = num(ctx, given ? given.length + 1 : -1) - 1, out: string[] = [];
    for (let i = 0, v = 0; i < n; i++) { v += num(ctx + 1, given ? given[i]! - v : -1); out.push(String.fromCharCode(v)); }
    return out;
  };
  // ---- the head
  let gA: number[] | null = null, gT: number[] | null = null;
  const lowerKeys = g ? [...g.m.ex.keys()].map(k => k.toLowerCase()) : [];
  if (g) {
    const a = new Set<number>(), t = new Set<number>();
    const walk = (n: TrieNode) => { if (n.kids) for (const [f, k] of n.kids) { a.add(f.charCodeAt(0)); walk(k); } };
    walk(g.m.tree);
    const tu = makeToUnits(g.units);
    for (const k of lowerKeys) for (const c of tu(k)) a.add(c.charCodeAt(0));
    for (const u of g.units) for (const c of u) a.add(c.charCodeAt(0));
    for (const c of g.m.table.join('')) t.add(c.charCodeAt(0));
    for (const v of g.m.ex.values()) for (let i = 0; i < v.length; i++) t.add(v.charCodeAt(i));
    gA = [...a].sort((x, y) => x - y); gT = [...t].sort((x, y) => x - y);
  }
  const chars = alphabet(2, gA), tchars = alphabet(4, gT);
  const nA = chars.length, nX = tchars.length, END = nA, PAD = nA + 1, TEND = nX;
  if (nA + 2 > 1 << AB || nX + 1 > 1 << TBITS) throw new Error('not a model file');
  const no = new Map(chars.map((c, i) => [c, i])), tno = new Map(tchars.map((c, i) => [c, i]));
  const nU = num(6, g ? g.units.length + 1 : -1) - 1, units: string[] = [];
  for (let i = 0; i < nU; i++) {
    const s = g ? g.units[i]! : '', len = num(7, g ? s.length : -1);
    let u = '';
    for (let j = 0; j < len; j++) u += chars[num(8, g ? no.get(s[j]!)! + 1 : -1) - 1]!;
    units.push(u);
  }
  const toUnits = makeToUnits(units);
  const spell: string[] = chars.slice(); // a unit's char -> its letters
  for (const u of units) { const c = toUnits(u); if (c.length === 1 && no.has(c)) spell[no.get(c)!] = u; }
  // a char of a text, 8 yes/no from the top (contexts: set by the caller, h[0..n-1); the last is the bit's own)
  const tchar = (v: number): number => cm.sym(TBITS, v);
  const nT = num(9, g ? g.m.table.length : -1), table: string[] = [];
  for (let i = 0; i < nT; i++) {
    const s = g ? g.m.table[i]! : '';
    let t = '', c1 = TEND, c2 = TEND;
    cm.kind = K_HEAD; cm.sel = 1; cm.n = 3;
    for (let j = 0; ; j++) {
      h[0] = mix(50, c1); h[1] = mix(mix(51, c1), c2); h[2] = mix(52, j < 3 ? j : 3);
      const c = tchar(g ? (j < s.length ? tno.get(s[j]!)! : TEND) : -1);
      if (c === TEND) break;
      if (c > TEND || j > 40) throw new Error('not a model file');
      t += tchars[c]!; c2 = c1; c1 = c;
    }
    table.push(t);
  }
  const m: ModelData = {table, tree: {c: 0}, ex: new Map()};
  const step: Step = {part: 0, m};
  yield step; // (part: 0 the head is read, 1 in the trie, 2 the trie is read)
  step.part = 1;

  // rows of numbers by how often they came; "this one? the next?" down row `key`, `skip` left out.
  // The caller sets the contexts; h[7] is set here.
  const mkRanked = (rows: number, cols: number) => {
    const cand = new Uint16Array(rows * cols), cnt = new Int32Array(rows * cols);
    for (let i = 0; i < cand.length; i++) cand[i] = i % cols;
    return (key: number, skip: number, v: number, hr: number): number => {
      const b = key * cols;
      let r = 0, q = 0;
      for (; r < cols; r++) {
        const s = cand[b + r]!;
        if (s === skip) continue;
        h[7] = mix(hr, q < 6 ? q : 6) ^ nodeKey(1 + s);
        q++;
        if (cm.bit(1 + s, v < 0 ? -1 : v === s ? 1 : 0)) break;
      }
      if (r >= cols) throw new Error('not a model file');
      v = cand[b + r]!;
      const c = cnt[b + v]! + 1; cnt[b + v] = c;
      for (; r > 0 && cnt[b + cand[b + r - 1]!]! < c; r--) { cand[b + r] = cand[b + r - 1]!; cand[b + r - 1] = v; }
      return v;
    };
  };
  const ranked = mkRanked(nA + 2, nT); // per unit: the chunks it made

  const SLASH = tno.get('/') ?? -1;
  const SP = no.get(' ') ?? PAD, HAT = no.get('^') ?? PAD, DOLLAR = no.get('$') ?? -1;
  // ---- the trie, each node before its children
  {
    const path = new Int32Array(MAXK + 2).fill(PAD), cs = new Int32Array(MAXK + 2).fill(nT);
    const at = (x: number, k: number) => { const i = x === 0 ? 0 : x > 0 ? 2 * x - 1 : -2 * x; return i < k ? path[i]! : PAD; };
    let pleaf = 0;
    const NSH = 16, seen = new Int32Array(4 << (32 - NSH));
    const sNode: TrieNode[] = [], sG: (TrieNode | null)[] = [], sKids: number[][] = [], sPos: number[] = [];
    // one node at depth k (its features path[0..k)), its parent's chunk pc; leaves its children's features in `kids`
    const node = (k: number, gn: TrieNode | null, nsib: number, isib: number): [TrieNode, number[] | null] => {
      if (k > MAXK) throw new Error('not a model file');
      const pc = k ? cs[k - 1]! : nT, f0 = k ? path[0]! : PAD, last = k ? path[k - 1]! : PAD, kk = k < 12 ? k : 12;
      const o1 = k ? OFFS[k - 1]! : 0; // the offset of the last feature, and the char next to it on the inside
      const inner = k > 1 ? at(o1 > 0 ? o1 - 1 : o1 + 1, k) : PAD;
      const w1 = mix(mix(mix(60, f0), at(1, k)), at(-1, k)), w2 = mix(mix(w1, at(2, k)), at(-2, k));
      // has it children?
      cm.kind = K_KIDS; cm.sel = 2 + kk; cm.n = 8;
      h[0] = mix(61, kk);
      h[1] = mix(mix(62, kk), last);
      h[2] = mix(mix(63, kk), f0);
      h[3] = mix(mix(mix(64, kk), nsib < 4 ? nsib : 4), pc);
      h[4] = mix(mix(mix(65, o1), last), inner);
      h[5] = mix(mix(66, w1), kk);
      // how far each side is known, and whether the word has ended there
      const kr = k >> 1, kl = (k - 1) >> 1, cr = kr > 0 ? at(kr, k) : PAD, cl = kl > 0 ? at(-kl, k) : PAD;
      const closed = (cr === SP || cr === DOLLAR ? 1 : 0) + (cl === SP || cl === HAT ? 2 : 0);
      h[6] = mix(mix(mix(67, closed), kk), isib < 2 ? isib : 2);
      h[7] = mix(mix(mix(mix(68, kk), nsib < 3 ? nsib : 3), isib < 3 ? isib : 3), pleaf);
      const has = cm.bit(1, gn ? (gn.kids ? 1 : 0) : -1);
      // its chunk
      let c = pc;
      let same = 0;
      if (has && k) {
        cm.kind = K_SAME; cm.sel = 16 + kk; cm.n = 6;
        h[0] = mix(mix(71, kk), pc);
        h[1] = mix(mix(mix(72, kk), last), pc);
        h[2] = mix(mix(73, f0), pc);
        h[3] = mix(mix(74, w1), kk);
        h[4] = mix(mix(mix(75, o1), last), inner);
        h[5] = mix(mix(76, nsib < 4 ? nsib : 4), kk);
        same = cm.bit(1, gn ? (gn.c === pc ? 1 : 0) : -1);
      }
      if (!same) {
        cm.kind = K_ID; cm.sel = 30 + kk; cm.n = 8;
        h[0] = mix(mix(81, f0), pc);
        h[1] = mix(mix(mix(82, f0), last), kk);
        h[2] = mix(83, w1);
        h[3] = mix(84, w2);
        h[4] = mix(mix(mix(85, pc), last), kk);
        h[5] = mix(mix(mix(mix(86, f0), o1), last), inner);
        h[6] = mix(mix(mix(87, f0), pc), k > 1 ? cs[k - 2]! : nT);
        c = ranked(f0, pc, gn ? gn.c : -1, mix(88, has));
      }
      const n: TrieNode = {c};
      pleaf = has ? 0 : 1;
      if (!has) return [n, null];
      // its children's features: sorted, so each is after the one before; one number more ends the list
      const o = OFFS[k]!, a1 = k ? at(o > 0 ? o - 1 : o + 1, k) : PAD, a2 = k > 1 ? at(o > 0 ? o - 2 : o + 2, k) : PAD, a3 = k > 2 ? at(o > 0 ? o - 3 : o + 3, k) : PAD;
      const sg = o > 0 ? 1 : o < 0 ? 2 : 0, kids: number[] = [];
      const gk = gn ? [...gn.kids!.keys()].map(f => no.get(f)!) : null;
      cm.kind = K_FEAT; cm.n = 8;
      const far = k > 1 ? at(o > 0 ? -(o - 1) : -o, k) : PAD; // the last char known on the other side
      // the chars seen next to these three (two) on this side, in any node: the first of them after `prev` is a guess
      const nk = (mix(mix(mix(mix(7, sg), a1), a2), a3) >>> NSH) * 4, nk2 = (mix(mix(mix(8, sg), a1), a2) >>> NSH) * 4;
      for (let i = 0, prev = -1; ; i++) {
        const want = gk ? (i < gk.length ? gk[i]! : END) : 0, lo = prev + 1, ii = i < 3 ? i : 3;
        let xr = END, xr2 = END;
        for (let c = lo; c < nA; c++) if (seen[nk + (c >> 5)]! >> (c & 31) & 1) { xr = c; break; }
        for (let c = lo; c < nA; c++) if (seen[nk2 + (c >> 5)]! >> (c & 31) & 1) { xr2 = c; break; }
        cm.sel = 44 + (kk < 8 ? kk : 8) + (i ? 9 : 0);
        h[0] = mix(mix(mix(91, sg), a1), ii ? 1 : 0);
        h[1] = mix(mix(mix(92, sg), a1), a2);
        h[2] = mix(mix(mix(mix(93, sg), a1), a2), a3);
        h[3] = mix(mix(mix(94, kk), prev), ii);
        h[4] = mix(mix(mix(mix(95, kk), f0), a1), prev);
        h[5] = mix(mix(mix(96, xr), xr2), ii);
        h[6] = mix(mix(mix(mix(97, sg), a1), far), prev);
        const kg = mix(98, kk);
        let nd = 1, onb = lo ? 1 : 0, mr = 1, mr2 = 1;
        for (let b = AB - 1; b >= 0; b--) {
          let y = 1;
          if (!(onb && (lo >> b & 1))) {
            h[7] = mix(kg, ((b * 3 + (mr ? 1 + (xr >> b & 1) : 0)) * 3 + (mr2 ? 1 + (xr2 >> b & 1) : 0)) * 2 + onb) ^ nodeKey(nd);
            y = cm.bit(nd, gk ? want >> b & 1 : -1);
            if (y) onb = 0;
          }
          if (mr && y !== (xr >> b & 1)) mr = 0;
          if (mr2 && y !== (xr2 >> b & 1)) mr2 = 0;
          nd = nd << 1 | y;
        }
        const f = nd - (1 << AB);
        if (f === END) break;
        if (f > END || f < lo) throw new Error('not a model file');
        kids.push(f); prev = f;
        seen[nk + (f >> 5)]! |= 1 << (f & 31); seen[nk2 + (f >> 5)]! |= 1 << (f & 31);
        // and from the other side: the last of the three (two) is next to f and the others
        if (k > 2) { const j = (mix(mix(mix(mix(7, 3 - sg), a2), a1), f) >>> NSH) * 4; seen[j + (a3 >> 5)]! |= 1 << (a3 & 31); }
        if (k > 1) { const j = (mix(mix(mix(8, 3 - sg), a1), f) >>> NSH) * 4; seen[j + (a2 >> 5)]! |= 1 << (a2 & 31); }
      }
      if (!kids.length) throw new Error('not a model file');
      n.kids = new Map();
      return [n, kids];
    };
    const [root, rk] = node(0, g ? g.m.tree : null, 1, 0);
    m.tree = root;
    if (rk) { sNode.push(root); sG.push(g ? g.m.tree : null); sKids.push(rk); sPos.push(0); cs[0] = root.c; }
    let made = 0;
    while (sNode.length) {
      const d = sNode.length - 1, kids = sKids[d]!, i = sPos[d]!;
      if (i >= kids.length) { sNode.pop(); sG.pop(); sKids.pop(); sPos.pop(); path[d] = PAD; continue; }
      sPos[d] = i + 1;
      const f = kids[i]!, gp = sG[d]!;
      path[d] = f;
      const gkid = gp ? gp.kids!.get(chars[f]!)! : null;
      const [kid, kk] = node(d + 1, gkid, kids.length, i);
      sNode[d]!.kids!.set(chars[f]!, kid);
      if (kk) { sNode.push(kid); sG.push(gkid); sKids.push(kk); sPos.push(0); cs[d + 1] = kid.c; }
      if ((++made & 1023) === 0) yield step;
    }
  }
  step.part = 2;
  yield step;

  // ---- the entries
  const count = num(10, g ? g.m.ex.size + 1 : -1) - 1;
  const gex = g ? [...g.m.ex] : null;
  let prev = new Int32Array(ML + 8).fill(PAD), cur = new Int32Array(ML + 8).fill(PAD); // units at +4
  let pl = 0, pType = 0, pCase = 0, pText = '';
  const A: string[] = [];
  for (let wi = 0; wi < count; wi++) {
    const key = gex ? gex[wi]![0] : '', val = gex ? gex[wi]![1] : '';
    const gu = gex ? [...toUnits(lowerKeys[wi]!)].map(c => no.get(c)!) : null;
    // the corrections as [unit, chunk] if they are written the one way the reader writes them, else the entry is a text
    let gfix: number[] | null = null;
    if (gex && val && val[0] !== '/' && val[0] !== '=') {
      const said = sayIds(m.tree, toUnits(lowerKeys[wi]!)), f: number[] = [];
      let ok = true, lastAt = -1;
      for (let p = 0; p < val.length && ok;) {
        const a = val.charCodeAt(p) - 48;
        if (p + 1 >= val.length) { ok = false; break; }
        const [c, q] = decId(val, p + 1);
        if (!(a > lastAt && a < said.length && c >= 0 && c < nT && c !== said[a] && q <= val.length && encId(c) === val.slice(p + 1, q))) ok = false;
        f.push(a, c); lastAt = a; p = q;
      }
      if (ok) gfix = f;
    }
    const gType = gex ? (val === '' ? 0 : gfix ? 1 : 2) : 0;
    // its kind
    cm.kind = K_TYPE; cm.sel = 60; cm.n = 3;
    h[0] = mix(100, pType); h[1] = mix(mix(101, pType), pCase); h[2] = mix(102, pText.charCodeAt(0) || 0);
    const type = cm.sym(2, gex ? gType : -1);
    // the word: where it branches off the word before
    let lcp = 0;
    if (gu) while (lcp < pl && lcp < gu.length && prev[lcp + 4] === gu[lcp]) lcp++;
    cm.kind = K_LCP; cm.sel = 61; cm.n = 3;
    let d = pl;
    for (; d > 0; d--) {
      const t = pl - d < 7 ? pl - d : 7;
      h[0] = mix(mix(110, t), type);
      h[1] = mix(mix(111, d), pl);
      h[2] = mix(mix(112, d < 6 ? d : 6), type * 4 + pType);
      if (cm.bit(1, gu ? (lcp === d ? 1 : 0) : -1)) break;
    }
    lcp = d;
    for (let k = 0; k < lcp; k++) cur[k + 4] = prev[k + 4]!;
    let p = lcp;
    // (the units before as the trie's features to the left are: the trie's nodes have seen much of the language's spelling,
    // so the first three contexts are the very ones of the features there, and the word ends with the trie's $)
    const STOP = DOLLAR >= 0 ? DOLLAR : END, before = (q: number, j: number) => q - j >= 4 ? cur[q - j]! : q - j === 3 ? HAT : SP;
    cm.kind = K_FEAT; cm.n = 8;
    for (; ; p++) {
      if (p >= ML) throw new Error('not a model file');
      const q = p + 4, c1 = before(q, 1), c2 = before(q, 2), c3 = before(q, 3), first = p === lcp ? 1 : 0, t2 = type >> 1;
      cm.sel = 62 + (type < 2 ? 0 : type - 1) * 2 + first;
      h[0] = mix(mix(mix(91, 1), c1), 0);
      h[1] = mix(mix(mix(92, 1), c1), c2);
      h[2] = mix(mix(mix(mix(93, 1), c1), c2), c3);
      h[3] = mix(mix(mix(mix(124, c1), c2), c3), before(q, 4));
      h[4] = mix(mix(125, first ? prev[q]! : PAD + 1), c1);
      h[5] = mix(mix(126, p < 12 ? p : 12), type);
      h[6] = mix(mix(mix(127, c1), c2), p - lcp < 3 ? p - lcp : 3);
      h[7] = mix(mix(mix(128, c1), c2), t2);
      const want = gu ? (p < gu.length ? gu[p]! : STOP) : -1;
      const c = cm.sym(AB, want);
      if (c === STOP) break;
      if (c >= END) throw new Error('not a model file');
      cur[q] = c;
    }
    const n = p;
    cur.fill(PAD, n + 4);
    A.length = n; for (let i = 0; i < n; i++) A[i] = spell[cur[i + 4]!]!;
    const lower = A.join('');
    // where the capitals are: none, the first letter, or letter by letter
    let cs = 0;
    if (gex) cs = key === lower ? 0 : key === lower[0]!.toUpperCase() + lower.slice(1) ? 1 : 2;
    cm.kind = K_CASE; cm.sel = 70; cm.n = 2;
    h[0] = mix(mix(130, pCase), type); h[1] = mix(mix(131, pCase), lcp ? 1 : 0);
    cs = cm.sym(2, gex ? cs : -1);
    let word = lower;
    if (cs === 1) word = lower[0]!.toUpperCase() + lower.slice(1);
    else if (cs === 2) {
      word = '';
      for (let i = 0; i < lower.length; i++) {
        h[0] = mix(132, i < 3 ? i : 3); h[1] = mix(133, i ? (word[i - 1] !== lower[i - 1] ? 1 : 0) : 2);
        const up = cm.bit(1, gex ? (key[i] !== lower[i] ? 1 : 0) : -1);
        word += up ? lower[i]!.toUpperCase() : lower[i]!;
      }
    }
    if (gex && word !== key) throw new Error('a word the codec cannot write: ' + key);
    // the entry
    let v = '';
    if (type === 1) {
      const u = toUnits(lower), said = sayIds(m.tree, u);
      let pf = 0, nf = 0, gi = 0;
      for (let i = 0; i < said.length; i++) {
        const s = said[i]!, u0 = cur[i + 4]!;
        cm.kind = K_FIX; cm.sel = 71; cm.n = 6;
        h[0] = mix(mix(140, u0), s);
        h[1] = mix(mix(mix(141, s), cur[i + 5]!), pf);
        h[2] = mix(mix(142, nf < 3 ? nf : 3), said.length - i < 8 ? said.length - i : 8);
        h[3] = mix(mix(mix(143, u0), cur[i + 3]!), cur[i + 5]!);
        h[4] = mix(mix(144, i < 8 ? i : 8), nf < 3 ? nf : 3);
        h[5] = mix(mix(mix(145, s), i ? said[i - 1]! : nT), pf);
        const fx = cm.bit(1, gfix ? (gfix[gi] === i ? 1 : 0) : -1);
        pf = fx;
        if (!fx) continue;
        cm.kind = K_FIXID; cm.sel = 72; cm.n = 8;
        h[0] = mix(mix(150, u0), s);
        h[1] = mix(mix(mix(151, u0), cur[i + 5]!), cur[i + 3]!);
        h[2] = mix(152, s);
        h[3] = mix(mix(153, u0), cur[i + 5]!);
        h[4] = mix(mix(154, u0), cur[i + 3]!);
        h[5] = mix(mix(155, s), i + 1 < said.length ? said[i + 1]! : nT);
        h[6] = mix(mix(156, s), i ? said[i - 1]! : nT);
        const c = ranked(u0, s, gfix ? gfix[gi + 1]! : -1, 157);
        gi += 2; nf++;
        v += String.fromCharCode(48 + i) + encId(c);
      }
      if (!nf) throw new Error('not a model file');
    } else if (type === 2) {
      // a text: char by char; `fld`: which part of a syllable (kana | IPA | level), by the | and spaces seen
      cm.kind = K_TEXT; cm.n = 6;
      let c1 = TEND, c2 = TEND, c3 = TEND, c4 = TEND, fld = 0, first = TEND, sy = 0, said: string | null = null, sp = 0, sync = 1;
      for (let j = 0; ; j++) {
        cm.sel = 73 + (fld < 3 ? fld : 3);
        // the same place in the text entry before
        const pv = j < pText.length ? tno.get(pText[j]!)! : TEND;
        if (j === 1 && first === SLASH) { said = sayIds(m.tree, toUnits(lower)).map(i => m.table[i]!).join(''); cm.n = 7; }
        if (said !== null) h[6] = mix(mix(mix(mix(166, sp < said.length ? said.charCodeAt(sp) : 0), sp + 1 < said.length ? said.charCodeAt(sp + 1) : 0), c1), sync);
        h[0] = mix(mix(mix(160, first), c1), fld);
        h[1] = mix(mix(mix(161, first), c1), c2);
        h[2] = mix(mix(mix(162, c1), c2), c3);
        h[3] = mix(mix(mix(mix(163, c1), c2), c3), c4);
        h[4] = mix(mix(mix(164, j < 2 ? j : 2), fld), sy < 3 ? sy : 3);
        h[5] = mix(mix(mix(165, pv), c1), lcp > 2 ? 1 : 0);
        const c = tchar(gex ? (j < val.length ? tno.get(val[j]!)! : TEND) : -1);
        if (c === TEND) break;
        if (c > TEND || j > 4000) throw new Error('not a model file');
        const ch = tchars[c]!;
        v += ch;
        if (!j) first = c;
        if (ch === '|') fld++; else if (ch === ' ') { fld = 0; sy++; }
        if (said !== null) { // keep the place in what the trie says: on, or to this char if it comes within the next three
          if (said[sp] === ch) { sp++; sync = sync < 3 ? sync + 1 : 3; }
          else { sync = 0; let k = 1; while (k < 4 && sp + k < said.length && said[sp + k] !== ch) k++; if (k < 4 && sp + k < said.length) sp += k + 1; else if (ch !== 'ˈ' && ch !== 'ˌ' && ch !== 'ː') sp++; }
        }
        c4 = c3; c3 = c2; c2 = c1; c1 = c;
      }
      if (!v) throw new Error('not a model file');
      pText = v;
    }
    if (gex && v !== val) throw new Error('an entry the codec cannot write: ' + key + ' ' + val);
    if (!keep || keep(word)) m.ex.set(word, v);
    const x = prev; prev = cur; cur = x;
    pl = n; pType = type; pCase = cs;
    if ((wi & 63) === 0) yield step;
  }
  return m;
}

/** The ModelData of a file written by tools/dict-pack.ts: the same as parseModel gives for the text file. */
export function decodeModel(buf: Uint8Array): ModelData {
  const it = codec(new CM(buf, TB, KINDS, SELS), null);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
/** The same without holding the page up: reads for `ms` at a time, lets the page run, goes on. */
export async function decodeModelSliced(buf: Uint8Array, ms = 15, onPart?: () => void, keep?: (w: string) => boolean): Promise<ModelData> {
  const it = codec(new CM(buf, TB, KINDS, SELS), null, keep);
  let until = performance.now() + ms;
  for (;;) {
    const r = it.next();
    if (r.done) { onPart?.(); return r.value; }
    if (performance.now() > until) { onPart?.(); await new Promise(f => setTimeout(f)); until = performance.now() + ms; }
  }
}
