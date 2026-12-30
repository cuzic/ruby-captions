// The tables the hanja conversion looks up (built by tools/ko-hanja-dict.ts into assets/ko/, gzip text; in the extension the language pack
// ko-hanja, lib/packs/). A table is opened whole with
// DecompressionStream and only the rows a subtitle can look up are kept (koWanted in lib/wanted.ts), as the other dictionaries do.
//   ko.tsv     krdict (CC BY-SA 2.0 KR). One row per Hangul key: key, rank as a native word (A's N), the shape of the krdict headword
//              (B's krHan: syllables written in hanja, f full, g grammatical rest, m mixed), flags (b native bound noun, N native headword,
//              n native noun-like headword, V native verb (its stem forms are made when read), e ending or particle), the hanja words of A
//              (out,rank,flags) and of B (han:level[a alternative spelling][v has 하다/되다]). Then `#verb` rows (rank, stem, inflected forms)
//              and `#gloss` rows (hanja word, the Japanese words of its krdict glosses).
//   hj.tsv     libhangul hanja.txt (BSD): the words only hanja.txt has, `key TAB hanja ...` (used only when the Japanese subtitle shows them).
//   freq.tsv   FrequencyWords counts (CC BY-SA 4.0): `n|v TAB stem or lemma TAB log2 count` of the eojeol only one reading fits.
//   chars.tsv  OpenCC and Unihan: `char TAB the forms a Japanese subtitle may write it in TAB shinjitai TAB simplified TAB Taiwan` ('' = itself).
import {addVerb, type Ent, type VP} from './a.ts';
import {stemForms} from './b.ts';
import {read} from '../packs/store.ts';

export interface KrHan {hanLen: number; full: boolean; gramRest: boolean; mixed: boolean}
export interface KoHanjaData {
  H: Map<string, Ent[]>; N: Map<string, number>; B: Set<string>; VPRE: Map<string, VP[]>; Fn: Map<string, number>; Fv: Map<string, number>;
  cand: Map<string, string[]>; level: Map<string, number>; altOf: Set<string>; verbal: Set<string>; maxLen: number;
  krHan: Map<string, KrHan>; krNative: Set<string>; nounN: Set<string>; vstem: Set<string>; ends: Set<string>;
  gloss: Map<string, string[]>; variants: Map<string, string>; glyph: Map<string, [shin: string, simp: string, tw: string]>;
}
export interface KoHanjaTexts {ko: string; hj: string; freq: string; chars: string}

/** gzip bytes to text. */
export const gunzipText = (b: Uint8Array) => new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).text();

/** The tables from the language pack ko-hanja (fails when it is not installed). */
export const loadKoHanjaTexts = async (): Promise<KoHanjaTexts> =>
  Object.fromEntries(await Promise.all(['ko', 'hj', 'freq', 'chars'].map(async f => [f, await gunzipText(await read('ko-hanja', `${f}.tsv.gz`))]))) as never;

// each row of a table as its key and the rest, without first splitting the text into an array of lines
function* rows(text: string): Generator<[string, string]> {
  for (let p = 0; p < text.length;) {
    let e = text.indexOf('\n', p);
    if (e < 0) e = text.length;
    const tab = text.indexOf('\t', p);
    if (e > p) yield tab >= 0 && tab < e ? [text.slice(p, tab), text.slice(tab + 1, e)] : [text.slice(p, e), ''];
    p = e + 1;
  }
}

/** The tables, keeping the Hangul keys `want` says a subtitle can look up (all of them without it); read in slices of `ms` so a page keeps running. */
export async function parseKoHanja(t: KoHanjaTexts, want: (k: string) => boolean = () => true, ms = Infinity): Promise<KoHanjaData> {
  const d: KoHanjaData = {H: new Map(), N: new Map(), B: new Set(), VPRE: new Map(), Fn: new Map(), Fv: new Map(), cand: new Map(), level: new Map(), altOf: new Set(),
    verbal: new Set(), maxLen: 0, krHan: new Map(), krNative: new Set(), nounN: new Set(), vstem: new Set(), ends: new Set(), gloss: new Map(), variants: new Map(), glyph: new Map()};
  let t0 = performance.now(), n = 0;
  const pause = async () => { if (++n % 1024 === 0 && performance.now() - t0 > ms) { await new Promise(r => setTimeout(r)); t0 = performance.now(); } };
  const hj = new Map<string, string[]>(), han = new Set<string>(); // han: the hanja words kept, whose gloss rows are kept
  for (const [k, cs] of rows(t.hj)) if (want(k)) { hj.set(k, cs.split(' ')); for (const c of hj.get(k)!) han.add(c); }
  let sec = '';
  for (const [k, rest] of rows(t.ko)) {
    await pause();
    if (k[0] === '#') { sec = k; continue; }
    if (sec === '#verb') { const [stem, ...forms] = rest.split('\t') as [string, ...string[]]; addVerb(d.VPRE, +k, stem, forms, want); continue; }
    if (sec === '#gloss') { if (han.has(k)) d.gloss.set(k, rest.split(' ')); continue; } // gloss rows come after every key, so the hanja kept are known
    const w = want(k);
    if (!w && !k.endsWith('다')) continue;
    const [nr, shape, fl, aH, bC] = rest.split('\t') as [string, string, string, string, string];
    if (fl.includes('V')) for (const [f, merged] of stemForms(k.slice(0, -1))) if (want(f)) d.vstem.add(f + (merged ? '*' : '')); // the forms, not the headword, are in the text
    if (!w) continue;
    if (nr) d.N.set(k, +nr);
    if (shape) d.krHan.set(k, {hanLen: parseInt(shape), full: shape.includes('f'), gramRest: shape.includes('g'), mixed: shape.includes('m')});
    for (const f of fl) ({b: d.B, N: d.krNative, n: d.nounN, e: d.ends} as Record<string, Set<string>>)[f]?.add(k);
    if (aH) d.H.set(k, aH.split(' ').map(e => { const [o, rk, f] = e.split(','); return [o!, +rk!, f!]; }));
    if (bC) d.cand.set(k, bC.split(' ').map(e => {
      const [h, x] = e.split(':') as [string, string];
      d.level.set(k + ':' + h, +x[0]!);
      han.add(h);
      if (x.includes('a')) d.altOf.add(k + ':' + h);
      if (x.includes('v')) d.verbal.add(k + ':' + h);
      return h;
    }));
  }
  for (const [k, cs] of hj) { const a = d.cand.get(k) ?? d.cand.set(k, []).get(k)!; for (const c of cs) if (!a.includes(c)) a.push(c); }
  for (const k of d.cand.keys()) d.maxLen = Math.max(d.maxLen, k.length);
  for (const [kind, rest] of rows(t.freq)) { const [k, v] = rest.split('\t') as [string, string]; (kind === 'n' ? d.Fn : d.Fv).set(k, +v); }
  for (const [c, rest] of rows(t.chars)) {
    const [vs, shin, simp, tw] = rest.split('\t') as [string, string, string, string];
    if (vs) d.variants.set(c, vs);
    if (shin || simp || tw) d.glyph.set(c, [shin || c, simp || c, tw || c]);
  }
  return d;
}
