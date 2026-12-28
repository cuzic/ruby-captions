// Step 2 of the French dictionary: the model lib/fr.ts says words from (run with node, which strips the types).
//   python3 -I tools/fr-dict.py fra_latn_broad.tsv fr_50k.txt 30000 > full.tsv     (sources: the script's head)
//   node tools/fr-model.ts full.tsv > assets/fr-ipa/fr.txt
// full.tsv: word \t IPA [IPA ...]: the words to say as Wiktionary does (as kana and stress). A word with several readings
// (WikiPron lists them alphabetically, so none is "first") takes the one nearest, by phone edit distance, to what a model learned
// from the one-reading words says: the model is built twice, first from those words alone, then from all with the picks.
// Run it again after changing the kana (frIpaKana) or the units. The steps (EM alignment, context trie, entries, the check of
// every word) are tools/ipa-model.ts's.
import {readFileSync} from 'node:fs';
import {frIpa, frIpaKana, toUnits, WEAK} from '../lib/fr.ts';
import {entryIpa, parseModel, type ModelData} from '../lib/ipa-model.ts';
import {buildModel, makePhones} from './ipa-model.ts';

const rows = readFileSync(process.argv[2]!, 'utf8').trim().split('\n').map(l => { const [w, v] = l.split('\t') as [string, string]; return [w, v.split(' ')] as const; });
const lang = {
  toUnits, caps: (w: string) => w !== w.toLowerCase(), say: frIpa,
  chunks: (m: ModelData, w: string, fix: string) => [entryIpa(m, toUnits, w, fix)],
  phones: makePhones('aɑeɛəioɔuyøœ', ipa => ipa),
  sig: (w: string, ipa: string) => frIpaKana(ipa).map(x => (x.level === 2 && !WEAK.has(w.toLowerCase()) ? '*' : '') + x.kana).join(''),
};
const dist = (a: string[], b: string[]) => {
  let row = b.map((_, j) => j + 1).reduce((r, x) => (r.push(x), r), [0]);
  for (let i = 0; i < a.length; i++) { const next = [i + 1]; for (let j = 0; j < b.length; j++) next.push(Math.min(row[j + 1]! + 1, next[j]! + 1, row[j]! + (a[i] === b[j] ? 0 : 1))); row = next; }
  return row[b.length]!;
};
// pass 1: the one-reading words alone; pass 2: all, the several-reading ones as their nearest reading to pass 1's guess
const guess = parseModel(buildModel(lang, rows.filter(([, v]) => v.length === 1).map(([w, v]) => [w, v[0]!] as [string, string])).text);
const full = rows.map(([w, v]) => {
  const g = lang.phones(frIpa(w, guess));
  return [w, v.length === 1 ? v[0]! : v.map(c => [dist(g, lang.phones(c)), c] as const).sort((a, b) => a[0] - b[0])[0]![1]] as [string, string];
});
const {text, wrong, stats} = buildModel(lang, full);
console.error(stats);
if (wrong.length) process.exit(1);
process.stdout.write(text);
