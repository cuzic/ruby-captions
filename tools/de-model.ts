// Step 2 of the German dictionary: the model lib/de.ts says words from (run with node, which strips the types).
//   python3 tools/de-dict.py de.txt de_full.txt > full.tsv
//   node tools/de-extra.ts ... > extra.tsv
//   node tools/de-model.ts full.tsv extra.tsv > assets/de-ipa/de.txt
// full.tsv: word \t IPA, the 70k words to say exactly as Wiktionary does (as kana and stress). extra.tsv: word \t entry, entries
// added as they are (English words). Run it again after changing the kana (deIpaKana) or the units.
// 1. each word's spelling units aligned with its phones (EM: how often a unit says which phones, 0 to 2 a unit)
// 2. a context trie on the aligned units: each node the commonest chunk; a branch only where it changes the answer
// 3. an entry for each word the trie says wrong: the fewest units to say otherwise, else the IPA; then every word checked.
import {readFileSync} from 'node:fs';
import {chunks, deIpa, deIpaKana, encId, feat, parseDeData, sayIds, toUnits, WEAK, type DeData} from '../lib/de.ts';

const DEPTH = 11;
const read = (f?: string) => f ? readFileSync(f, 'utf8').trim().split('\n').map(l => l.split('\t') as [string, string]) : [];
const full = read(process.argv[2]), extra = read(process.argv[3]);
const fullLower = new Set(full.map(([w]) => w.toLowerCase()));
const sig = (w: string, ipa: string) => deIpaKana(ipa).map(x => (x.level === 2 && !WEAK.has(w.toLowerCase()) ? '*' : '') + x.kana).join('');
const target = new Map(full.map(([w, ipa]) => [w, sig(w, ipa)]));

// phones; a stress mark joins the phone after it, a tie or a non-syllabic second vowel the one before
const V = 'aɐeɛəiɪoɔuʊyʏøœɑæʌɒɚ';
function phones(ipa: string): string[] {
  const s = ipa.replace(/[ʔ.‿̪̺̑]/g, '').replace(/ŋ̍|m̩/g, 'n̩'), out: string[] = [];
  let pre = '';
  for (let i = 0; i < s.length;) {
    if (s[i] === 'ˈ' || s[i] === 'ˌ') { pre += s[i++]; continue; }
    let j = i + 1;
    const marks = () => { while (j < s.length && (/\p{M}/u.test(s[j]!) || s[j] === 'ː') && s[j] !== '\u0361') j++; };
    marks();
    if (s[j] === '\u0361') { j += 2; marks(); }
    else if (V.includes(s[i]!) && V.includes(s[j] ?? '') && s[j] !== 'ɐ' && s[j + 1] === '\u032F') { j += 2; marks(); }
    out.push(pre + s.slice(i, j)); pre = ''; i = j;
  }
  if (pre && out.length) out[out.length - 1] += pre;
  return out;
}

// 1. EM over all alignments (forward-backward, scaled), then the best one a word; null where none fits (ABC)
const MAXP = 2;
function align(pairs: [string, string[]][], rounds = 6): (string[] | null)[] {
  let p = new Map<string, number>();
  const get = (l: string, c: string) => p.size ? (p.get(l + '\t' + c) ?? 1e-7) : 1;
  const chunk = (ph: string[], j: number, k: number) => ph.slice(j, j + k).join(' ');
  for (let r = 0; r < rounds; r++) {
    const cnt = new Map<string, number>(), tot = new Map<string, number>();
    for (const [w, ph] of pairs) {
      const n = w.length, m = ph.length;
      if (m > MAXP * n) continue;
      const W = m + 1, a = new Float64Array((n + 1) * W), b = new Float64Array((n + 1) * W);
      a[0] = 1;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j <= m; j++) { const x = a[i * W + j]!; if (x) for (let k = 0; k <= MAXP && j + k <= m; k++) a[(i + 1) * W + j + k]! += x * get(w[i]!, chunk(ph, j, k)); }
        let s = 0; for (let j = 0; j <= m; j++) s += a[(i + 1) * W + j]!; if (s > 0) for (let j = 0; j <= m; j++) a[(i + 1) * W + j]! /= s;
      }
      b[n * W + m] = 1;
      for (let i = n - 1; i >= 0; i--) {
        let s = 0;
        for (let j = 0; j <= m; j++) { let x = 0; for (let k = 0; k <= MAXP && j + k <= m; k++) x += b[(i + 1) * W + j + k]! * get(w[i]!, chunk(ph, j, k)); b[i * W + j] = x; s += x; }
        if (s > 0) for (let j = 0; j <= m; j++) b[i * W + j]! /= s;
      }
      for (let i = 0; i < n; i++) {
        const post: [string, number][] = []; let z = 0;
        for (let j = 0; j <= m; j++) { const x = a[i * W + j]!; if (!x) continue;
          for (let k = 0; k <= MAXP && j + k <= m; k++) { const c = chunk(ph, j, k), g = x * get(w[i]!, c) * b[(i + 1) * W + j + k]!; if (g > 0) { post.push([c, g]); z += g; } } }
        for (const [c, g] of post) { const key = w[i]! + '\t' + c; cnt.set(key, (cnt.get(key) ?? 0) + g / z); tot.set(w[i]!, (tot.get(w[i]!) ?? 0) + g / z); }
      }
    }
    p = new Map([...cnt].map(([k, v]) => [k, v / tot.get(k.split('\t')[0]!)!]));
  }
  return pairs.map(([w, ph]) => {
    const n = w.length, m = ph.length;
    if (m > MAXP * n) return null;
    const W = m + 1, best = new Float64Array((n + 1) * W).fill(-Infinity), back = new Int8Array((n + 1) * W);
    best[0] = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) { const x = best[i * W + j]!; if (x === -Infinity) continue;
      for (let k = 0; k <= MAXP && j + k <= m; k++) { const y = x + Math.log(get(w[i]!, chunk(ph, j, k))); if (y > best[(i + 1) * W + j + k]!) { best[(i + 1) * W + j + k] = y; back[(i + 1) * W + j + k] = k; } } }
    if (best[n * W + m] === -Infinity) return null;
    const out: string[] = [];
    for (let i = n, j = m; i > 0; i--) { const k = back[i * W + j]!; out.unshift(ph.slice(j - k, j).join('')); j -= k; }
    return out;
  });
}
// secondary stress dropped where the kana stays the same (fewer kinds of chunks)
const gold = full.map(([w, ipa]) => { const no2 = ipa.replaceAll('ˌ', ''); return phones(no2 !== ipa && sig(w, no2) === target.get(w) ? no2 : ipa); });
const units = full.map(([w]) => toUnits(w.toLowerCase()));
const al = align(units.map((u, i) => [u, gold[i]!]));
const aligned = new Map(full.map(([w], i) => [w, al[i]]));

// 2. the trie
type G = {c: string; kids?: Map<string, G>};
function grow(inst: [string, number, string][], k = 0): G {
  const cnt = new Map<string, number>();
  for (const x of inst) cnt.set(x[2], (cnt.get(x[2]) ?? 0) + 1);
  let c = '', best = 0;
  for (const [l, v] of cnt) if (v > best || v === best && l < c) { best = v; c = l; }
  const node: G = {c};
  if (cnt.size === 1 || k >= DEPTH) return node;
  const by = new Map<string, [string, number, string][]>();
  for (const x of inst) { const f = feat(x[0], x[1], k); let a = by.get(f); if (!a) by.set(f, a = []); a.push(x); }
  for (const [f, sub] of by) { const kid = grow(sub, k + 1); if (kid.kids || kid.c !== c) (node.kids ??= new Map()).set(f, kid); }
  return node;
}
const inst: [string, number, string][] = [];
full.forEach(([], i) => { const a = al[i]; if (a) for (let j = 0; j < a.length; j++) inst.push([units[i]!, j, a[j]!]); });
const g = grow(inst);
const count = new Map<string, number>();
for (const x of inst) count.set(x[2], (count.get(x[2]) ?? 0) + 1);
const table = [...count].sort((a, b) => b[1] - a[1]).map(x => x[0]), idOf = new Map(table.map((c, i) => [c, i]));
const walk = (n: G): string => encId(idOf.get(n.c)!) + (n.kids ? '[' + [...n.kids].sort().map(([f, k]) => f + walk(k)).join('') + ']' : '');
const head = table.map(c => c || '_').join(' ') + '\n' + walk(g) + '\n';
const m: DeData = parseDeData(head);

// 3. entries: the fewest corrections that make the word right, else its IPA ('' shields Weg from weg's entry)
function entry(w: string, ipa: string): string {
  const a = aligned.get(w), want = target.get(w)!;
  if (!a || a.some(c => !idOf.has(c))) return '/' + ipa;
  const ids = sayIds(m.tree, toUnits(w.toLowerCase()));
  let fix = a.map((c, i) => [i, idOf.get(c)!] as const).filter(([i, c]) => ids[i] !== c);
  const str = (f: typeof fix) => f.map(([i, c]) => String.fromCharCode(48 + i) + encId(c)).join('');
  const ok = (f: typeof fix) => sig(w, chunks(m, w, str(f)).join('')) === want;
  if (!ok(fix)) return '/' + ipa;
  for (let i = fix.length - 1; i >= 0; i--) { const f = fix.filter((_, j) => j !== i); if (ok(f)) fix = f; }
  return str(fix);
}
// never looked up as they are: ALL CAPS (a shout), a capitalized weak word (Die at a sentence start is die, not the river Seine)
const caps = (w: string) => w.length > 1 && w === w.toUpperCase() || w !== w.toLowerCase() && WEAK.has(w.toLowerCase());
for (let round = 0; round < 5; round++) {
  let fixed = 0;
  for (const [w, ipa] of full) if (!caps(w) && sig(w, deIpa(w, m)) !== target.get(w)) { const e = entry(w, ipa); if (m.ex.get(w) !== e) { m.ex.set(w, e); fixed++; } }
  console.error(`round ${round}: ${m.ex.size} entries, ${fixed} new`);
  if (!fixed) break;
}
for (const [w, e] of extra) if (!fullLower.has(w.toLowerCase())) m.ex.set(w, e);
const text = head + [...m.ex].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([w, v]) => w + '\t' + v).join('\n') + '\n';
// the check, through the runtime from the text
const m2 = parseDeData(text);
const wrong = full.filter(([w]) => !caps(w) && sig(w, deIpa(w, m2)) !== target.get(w)).map(([w]) => w);
console.error(`${table.length} chunks, ${m.ex.size} entries (${[...m.ex.values()].filter(v => v[0] === '/').length} as IPA); wrong: ${wrong.length} ${wrong.slice(0, 20).join(' ')}`);
if (wrong.length) process.exit(1);
process.stdout.write(text);
