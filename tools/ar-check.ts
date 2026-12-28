// How much of the subtitle vocabulary lib/ar.ts can read, how right its readings are on the most frequent words, and where its rules had to choose. Fetch (into a folder outside the repo):
//   curl -L -o ara_arab_broad.tsv https://raw.githubusercontent.com/CUNY-CL/wikipron/master/data/scrape/tsv/ara_arab_broad.tsv
//   curl -LO https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/ar/ar_50k.txt   (subtitle frequencies, "word count" lines)
// Run: node tools/ar-check.ts <that folder>   (the table is assets/ar/ar.txt, the right readings of the top words are tools/ar-gold.tsv)
// 1. Over the N most frequent subtitle words (Arabic letters only), how many get ruby: by token (the share of what is said) and by kind (distinct words),
//    split into read as written / with a prefix or suffix taken off / with hamza-alif maqsura normalized / not at all. THIS IS NOT HOW RIGHT THE READINGS ARE:
//    a word with ruby can still be read wrongly (a verb form read as a noun, a stem's first reading).
// 2. The gold file: the right IPA (by eye, by one reader, regular Arabic in pause form) of the top 150 words; how many lib/ar.ts reads like that.
// 3. Lists to look at: words a normalization sent to a spelling that is not in the frequency list, and words read with a prefix taken off although a
//    suffix could be taken off too (a suffix reading with the stem as written is tried first, so these are the ones where it needs the stem normalized).
// (The prefix and suffix rules cannot be scored against WikiPron: a word that has its own entry there is mostly not affixed (كان is not ك + ان).
//  They are checked by the examples in test/ar.test.ts.)
import {readFileSync} from 'node:fs';
import {arIpaKana, arLookup, arParses, normSp, parseArData} from '../lib/ar.ts';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/ar-check.ts <folder with ara_arab_broad.tsv and ar_50k.txt>');
const data = parseArData(readFileSync(new URL('../assets/ar/ar.txt', import.meta.url), 'utf8'));
const freq = readFileSync(`${dir}/ar_50k.txt`, 'utf8').trim().split('\n').map(l => l.split(' ') as [string, string]);
const MARKS = /[\u064B-\u0652\u0670\u0640]/g;
const words = freq.map(([w, n]) => [w.replace(MARKS, ''), Number(n)] as const).filter(([w]) => /^[\u0621-\u064A]+$/.test(w));
const inList = new Set(freq.map(([w]) => w));
const clean = (ph: string[]) => arIpaKana(ph) ? ph : null; // null: a phoneme kana has no row for

console.log('1. words that get ruby (not: words read rightly)');
for (const N of [1000, 5000, 20000]) {
  const kinds: Record<string, number> = {}, tokens: Record<string, number> = {};
  let total = 0;
  for (const [w, n] of words.slice(0, N)) {
    const r = arLookup(w, data), k = r && clean(r.ph) ? r.how : 'none';
    kinds[k] = (kinds[k] ?? 0) + 1; tokens[k] = (tokens[k] ?? 0) + n; total += n;
  }
  const pct = (x: number, t: number) => (100 * x / t).toFixed(1) + '%';
  console.log(`top ${N} words:`, ['direct', 'strip', 'norm', 'none'].map(k => `${k} ${kinds[k] ?? 0} (${pct(kinds[k] ?? 0, N)}) / tokens ${pct(tokens[k] ?? 0, total)}`).join('; '));
  console.log(`  ruby: ${pct(total - (tokens.none ?? 0), total)} of tokens, ${pct(N - (kinds.none ?? 0), N)} of words`);
}

const gold = readFileSync(new URL('./ar-gold.tsv', import.meta.url), 'utf8').split('\n').filter(l => l.includes('\t')).map(l => l.split('\t') as [string, string]);
const wrong = gold.filter(([w, ipa]) => arLookup(w, data)?.ph.join('') !== ipa);
console.log(`\n2. gold readings (tools/ar-gold.tsv): ${gold.length - wrong.length} / ${gold.length} read as in the file (${(100 * (gold.length - wrong.length) / gold.length).toFixed(1)}%)`);
for (const [w, ipa] of wrong) console.log(`  ${w}: want ${ipa}, got ${arLookup(w, data)?.ph.join('') ?? '-'}`);

console.log('\n3a. read at a spelling that is not in the frequency list, by normalization or ة -> ت (top 20000 words)');
const seen = new Set<string>();
for (const [w] of words.slice(0, 20000)) {
  const r = arLookup(w, data);
  if (seen.has(w)) continue;
  seen.add(w);
  if (r && r.key !== r.stem && !inList.has(r.key)) console.log(`  ${w} -> ${r.key}`);
}
console.log('\n3b. read with a prefix off although a suffix could be taken off (top 5000 words): word, reading, the suffix reading');
for (const [w] of words.slice(0, 5000)) {
  const r = arLookup(w, data);
  if (r?.how !== 'strip' || !r.pre || r.suf) continue;
  const alt = arParses(w).find(p => !p.pre && p.suf && (data.norm.has(normSp(p.stem)) || (p.stem.endsWith('ت') && data.norm.has(normSp(p.stem.slice(0, -1) + 'ة')))));
  if (alt) console.log(`  ${w}: ${r.ph.join('')} (${r.pre} + ${w.slice(r.pre.length)}); suffix reading: ${alt.stem} + ${alt.suf}`);
}
