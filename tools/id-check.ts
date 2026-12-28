// How well lib/id.ts agrees with Wiktionary's Indonesian IPA (WikiPron, CC BY-SA). Fetch (into a folder outside the repo; same sources as tools/id-dict.py):
//   ind_latn_broad.tsv  https://github.com/CUNY-CL/wikipron/blob/master/data/scrape/tsv/ind_latn_broad.tsv
//   id_50k.txt          https://github.com/hermitdave/FrequencyWords/blob/master/content/2018/id/id_50k.txt
// Run: node tools/id-check.ts <that folder> [assets/id/e.txt]
// (a) the reading of each letter e (ə or e/ɛ) against WikiPron's first reading, for the words with an e: in the 30,000 most frequent subtitle words (the table's
//     words, looked up as they are) and outside them (read by the affix lookup and the ə default alone). (b) the whole kana: WikiPron's first reading through the
//     same phoneme -> kana code as the spelling's (a word with several readings that is equal to a later reading only is counted apart). What is made equal on the WikiPron
//     side is listed in the output. (c) tools/id-gold.tsv: hand-checked kana (word TAB kana) of frequent words with an e, compared with idKana.
import {readFileSync} from 'node:fs';
import {ePattern, idKana, idPhones, idPhonesKana, parseIdData} from '../lib/id.ts';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/id-check.ts <folder with ind_latn_broad.tsv and id_50k.txt> [e.txt]');
const table = parseIdData(readFileSync(process.argv[3] ?? new URL('../assets/id/e.txt', import.meta.url), 'utf8'));
const freq = readFileSync(`${dir}/id_50k.txt`, 'utf8').split('\n').map(l => l.split(' ')[0]!);
const rank = new Map<string, number>();
freq.forEach((w, i) => { if (!rank.has(w)) rank.set(w, i + 1); });

// ---- WikiPron's phonemes to the alphabet of lib/id.ts. Every change is counted (printed below): none of these is a difference in kana that is hidden by accident, but each can hide one.
const MAP: Record<string, string> = {'ŋ': 'N', 'ɲ': 'Y', 'ʃ': 'S', 'x': 'X', 't͡ʃ': 'C', 'd͡ʒ': 'J', 'j': 'y', 'ɡ': 'g', 'ʔ': 'k', 'k̚': 'k', 't̚': 't', 'p̚': 'p', 't̪': 't',
  'i̯': 'i', 'ɪ': 'i', 'u̯': 'u', 'ʊ': 'u', 'ɔ': 'o', 'a̯': 'a', 'ä': 'a', 'ɑ': 'a', 'ɛ': 'e', 'ə̂': 'ə', 'ɘ': 'ə', 'ʌ': 'ə', 'ʒ': 'J'};
const OK = new Set([...'abdfghiklmnoprstuvwzeəNYSXCJy']);
const changed = new Map<string, number>();
const refOf = (ph: string[]): string[] | null => {
  const note = (k: string) => changed.set(k, (changed.get(k) ?? 0) + 1);
  const out: string[] = [];
  ph.forEach((p, i) => {
    const nx = ph[i + 1];
    if (p === 'ʔ' && !nx && i > 0) { out.push('k'); note('ʔ>k (final)'); return; }
    if (p === 'ʔ' && (i === 0 || 'aiueoəɛɔɪʊ'.includes(nx![0]!))) { note('ʔ>(dropped: initial or between vowels)'); return; }
    if (p === 'd' && (nx === 'd͡ʒ' || nx === 'ʒ')) { note('d d͡ʒ / d ʒ>J (the d dropped)'); return; }
    const q = MAP[p] ?? p; if (q !== p) note(`${p}>${q}`);
    out.push(q);
  });
  return out.every(p => OK.has(p)) ? out : null;
};
const wp = new Map<string, string[][]>(); // word -> the readings that map
let unmapped = 0;
for (const l of readFileSync(`${dir}/ind_latn_broad.tsv`, 'utf8').split('\n')) {
  const [w, p] = l.split('\t');
  if (!w || !p || !/^[a-z]+$/.test(w)) continue;
  const r = refOf(p.split(' '));
  if (r) wp.set(w, [...(wp.get(w) ?? []), r]); else unmapped++;
}

// ---- the letter e of the first reading: the same alignment as tools/id-dict.py (spelling vs phonemes, edit distance; an e that is not paired with an e/ɛ reads ə)
const SP: [string, string][] = [['ng', 'N'], ['ny', 'Y'], ['sy', 'S'], ['kh', 'X'], ['c', 'C'], ['j', 'J'], ['y', 'y'], ['q', 'k'], ['x', 'ks']];
function skel(w: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < w.length;) {
    const sp = SP.find(([a]) => w.startsWith(a, i));
    if (sp) { out.push(...sp[1]); i += sp[0].length; } else { out.push(w[i] === 'e' ? 'E' : w[i]!); i++; }
  }
  return out;
}
function pattern(word: string, b: string[]): string {
  const a = skel(word), n = a.length, m = b.length;
  const d = Array.from({length: n + 1}, () => new Array<number>(m + 1).fill(1e9));
  d[0]![0] = 0;
  const sub = (x: string, y: string) => x === 'E' ? ('eə'.includes(y) ? 0 : 1) : x === y ? 0 : 1;
  const del = (x: string) => x === 'E' ? 0.5 : 1;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (i && j) d[i]![j] = Math.min(d[i]![j]!, d[i - 1]![j - 1]! + sub(a[i - 1]!, b[j - 1]!));
    if (i) d[i]![j] = Math.min(d[i]![j]!, d[i - 1]![j]! + del(a[i - 1]!));
    if (j) d[i]![j] = Math.min(d[i]![j]!, d[i]![j - 1]! + 1);
  }
  const res: string[] = [];
  let i = n, j = m;
  while (i || j) {
    if (i && j && d[i]![j] === d[i - 1]![j - 1]! + sub(a[i - 1]!, b[j - 1]!)) { if (a[i - 1] === 'E') res.push(b[j - 1] === 'e' ? '1' : '0'); i--; j--; }
    else if (i && d[i]![j] === d[i - 1]![j]! + del(a[i - 1]!)) { if (a[i - 1] === 'E') res.push('0'); i--; }
    else j--;
  }
  return res.reverse().join('');
}

// ---- (a) e
const pct = (x: number, n: number) => n ? (100 * x / n).toFixed(1) + '%' : '-';
type Acc = {words: number; wordsOk: number; es: number; esOk: number; allSchwa: number; viaRoot: number; viaRootOk: number};
const A: Record<string, Acc> = {};
const sanity = {n: 0, bad: 0};
for (const [w, refs] of wp) {
  if (!w.includes('e')) continue;
  const truth = pattern(w, refs[0]!);
  const g = (rank.get(w) ?? 1e9) <= 30000 ? 'in the top 30,000 (looked up in the table)' : 'outside the top 30,000 (affixes and the ə default only)';
  const a = A[g] ??= {words: 0, wordsOk: 0, es: 0, esOk: 0, allSchwa: 0, viaRoot: 0, viaRootOk: 0};
  const got = ePattern(w, table);
  a.words++; a.es += truth.length;
  if (got === truth) a.wordsOk++;
  for (let i = 0; i < truth.length; i++) if (got[i] === truth[i]) a.esOk++;
  if (truth === '0'.repeat(truth.length)) a.allSchwa++;
  if (!table.has(w) && got.includes('1')) { a.viaRoot++; if (got === truth) a.viaRootOk++; }
  if (table.has(w)) { sanity.n++; if (table.get(w) !== truth) sanity.bad++; } // words the vote of tools/id-dict.py or tools/id-extra.tsv changed, and words with several readings
}
console.log(`(a) the letter e, against WikiPron's first reading (${wp.size} lowercase words, ${unmapped} readings with a symbol not mapped are left out)`);
for (const [g, a] of Object.entries(A))
  console.log(`  ${g}: ${a.words} words with e, all e's right ${a.wordsOk} = ${pct(a.wordsOk, a.words)}; letters e ${a.es}, right ${a.esOk} = ${pct(a.esOk, a.es)}; ` +
    `words whose e's are all ə ${a.allSchwa} = ${pct(a.allSchwa, a.words)} (the default alone gets those right); read by the affix lookup ${a.viaRoot} (right ${a.viaRootOk})`);
console.log(`  (the table's own words: ${sanity.n}, differing from the first reading: ${sanity.bad} - by the readings' majority, the inflected words' vote and id-extra.tsv)`);

// ---- (b) kana
console.log('\n(b) the whole kana: the spelling through lib/id.ts vs the first WikiPron reading through the same phoneme -> kana code');
const diffs = new Map<string, {n: number; ex: string[]}>();
const G: Record<string, {n: number; ok: number}> = {};
const multi = {n: 0, first: 0, later: 0}; // words with several readings: equal to the first / only to a later one
const bad: string[] = [];
const sorted = [...wp.keys()].sort((x, y) => (rank.get(x) ?? 1e9) - (rank.get(y) ?? 1e9));
for (const w of sorted) {
  const r = rank.get(w) ?? 1e9, g = r <= 5000 ? 'top 5,000' : r <= 30000 ? 'top 5,001-30,000' : 'outside the top 30,000';
  const mine = idPhones(w, table);
  if (!mine) continue;
  const kana = idKana(w, table).map(x => x.kana).join('');
  const refs = wp.get(w)!.map(idPhonesKana);
  const acc = G[g] ??= {n: 0, ok: 0};
  acc.n++;
  if (refs.length > 1) { multi.n++; if (refs[0] === kana) multi.first++; else if (refs.includes(kana)) multi.later++; }
  if (refs[0] === kana) { acc.ok++; continue; }
  if (r <= 30000) bad.push(`${w} ${kana} / ${refs[0]} (${mine.join('')} / ${wp.get(w)![0]!.join('')})`);
  const a = mine.join(''), b = wp.get(w)![0]!.join('');
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const key = `${a.slice(Math.max(0, i - 1), a.length - j) || '-'} (id.ts) / ${b.slice(Math.max(0, i - 1), b.length - j) || '-'} (WikiPron)`;
  const dd = diffs.get(key) ?? {n: 0, ex: []};
  dd.n++; if (dd.ex.length < 4) dd.ex.push(w);
  diffs.set(key, dd);
}
let tn = 0, tok = 0;
for (const [g, a] of Object.entries(G)) { tn += a.n; tok += a.ok; console.log(`  ${g}: ${a.n} words, kana equal ${a.ok} = ${pct(a.ok, a.n)}`); }
console.log(`  all: ${tn} words, kana equal ${tok} = ${pct(tok, tn)}`);
console.log(`  (of these, ${multi.n} words have several readings: equal to the first ${multi.first}, equal to a later one only ${multi.later} - not counted as equal above)`);
console.log('\nmade equal on the WikiPron side (phoneme > phoneme: how many times; ʔ at the end of a word or before a consonant and k̚ read as k (ッ at the end of a word); ʔ at the start or between vowels dropped; i̯ u̯ ɪ ʊ ɔ ɛ as i u i u o e):');
console.log('  ' + [...changed].sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join('  '));
console.log('\ncommonest differences (first reading; spelling-derived phonemes / WikiPron):');
for (const [k, d] of [...diffs].sort((x, y) => y[1].n - x[1].n).slice(0, 15)) console.log(`  ${d.n}\t${k}\t${d.ex.join(' ')}`);
console.log('\n30 differing words among the 30,000 most frequent (by frequency; kana from the spelling / kana from WikiPron):');
for (const l of bad.slice(0, 30)) console.log('  ' + l);

// ---- (c) the gold table
const gold = readFileSync(new URL('./id-gold.tsv', import.meta.url), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t') as [string, string]);
const goldBad = gold.filter(([w, kana]) => idKana(w, table).map(x => x.kana).join('') !== kana);
console.log(`\n(c) tools/id-gold.tsv: ${gold.length} words, kana equal ${gold.length - goldBad.length} = ${pct(gold.length - goldBad.length, gold.length)}`);
for (const [w, kana] of goldBad) console.log(`  ${w} ${idKana(w, table).map(x => x.kana).join('')} (gold ${kana})`);
