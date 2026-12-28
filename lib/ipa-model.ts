// The part of the learned spelling->IPA model that no language owns (German lib/de.ts, French lib/fr.ts; built by tools/ipa-model.ts).
// A word is cut into spelling units (a language's list: sch, ch, ie, double consonants ...); a context trie says each unit's phone
// chunk from the unit and its neighbours, nearest first. A word the trie says wrong has an entry: which units to say otherwise, or the IPA.

const UCH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345678'; // one character a unit (the words are lower case); so at most 35 units
// the splitter for a language's unit list (longest first)
export const makeToUnits = (units: string[]) => {
  if (units.length > UCH.length) throw new Error('too many units');
  return (w: string): string => {
    let out = '';
    for (let i = 0; i < w.length;) { const k = units.findIndex(u => w.startsWith(u, i)); out += k < 0 ? w[i] : UCH[k]; i += k < 0 ? 1 : units[k]!.length; }
    return out;
  };
};
// the unit itself, then its neighbours, nearest first (^ $: the word's edges)
const OFFS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7];
export const feat = (u: string, i: number, k: number) => { const j = i + OFFS[k]!; return j < 0 ? (j === -1 ? '^' : ' ') : j >= u.length ? (j === u.length ? '$' : ' ') : u[j]!; };
// phone chunk ids as one or two characters
export const encId = (i: number) => i < 80 ? String.fromCharCode(40 + i) : String.fromCharCode(120 + Math.floor((i - 80) / 80)) + String.fromCharCode(40 + (i - 80) % 80);
export const decId = (s: string, p: number): [number, number] => { const c = s.charCodeAt(p); return c < 120 ? [c - 40, p + 1] : [80 + (c - 120) * 80 + s.charCodeAt(p + 1) - 40, p + 2]; };

export type TrieNode = {c: number; kids?: Map<string, TrieNode>};
// table: the phone chunks; tree: the trie; ex: word -> its corrections (unit position + chunk id ...), '' for "as the trie says",
// "/IPA", or (German) "=" and English syllables
export type ModelData = {table: string[]; tree: TrieNode; ex: Map<string, string>};

// The file: line 1 the chunks (_ for none), line 2 the trie (id, then [feature child ...]), then "word \t entry" lines
export function parseModel(t: string): ModelData {
  const nl = t.indexOf('\n'), nl2 = t.indexOf('\n', nl + 1), s = t.slice(nl + 1, nl2);
  let p = 0;
  const node = (): TrieNode => {
    const [c, q] = decId(s, p); p = q;
    const n: TrieNode = {c};
    if (s[p] === '[') { p++; n.kids = new Map(); while (s[p] !== ']') { const f = s[p++]!; n.kids.set(f, node()); } p++; }
    return n;
  };
  const tree = node(), ex = new Map<string, string>();
  for (const line of t.slice(nl2 + 1).split('\n')) { const tab = line.indexOf('\t'); if (tab > 0) ex.set(line.slice(0, tab), line.slice(tab + 1)); }
  return {table: t.slice(0, nl).split(' ').map(c => c === '_' ? '' : c), tree, ex};
}

export function sayIds(tree: TrieNode, u: string): number[] {
  return [...u].map((_, i) => { let n = tree; for (let k = 0; n.kids; k++) { const kid = n.kids.get(feat(u, i, k)); if (!kid) break; n = kid; } return n.c; });
}
// a word's phone chunks: the trie's, with the entry's corrections (unit position + chunk id) applied; `post` settles the stress marks
export function modelChunks(d: ModelData, toUnits: (w: string) => string, word: string, fix = '', post: (ch: string[]) => string[] = ch => ch): string[] {
  const ids = sayIds(d.tree, toUnits(word.toLowerCase()));
  for (let p = 0; p < fix.length;) { const at = fix.charCodeAt(p) - 48; const [c, q] = decId(fix, p + 1); ids[at] = c; p = q; }
  return post(ids.map(i => d.table[i]!));
}
// The IPA an entry says ('/IPA' whole, else corrections on the trie's)
export const entryIpa = (d: ModelData, toUnits: (w: string) => string, key: string, v: string | undefined, post?: (ch: string[]) => string[]): string =>
  v?.[0] === '/' ? v.slice(1) : modelChunks(d, toUnits, key, v, post).join('');

// ---- small parts the kana tables share
// consonant -> kana row [a, i, u, e, o, ü]
export const R = (s: string) => s.split(' ');
