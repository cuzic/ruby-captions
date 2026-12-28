// Step 2 of the French dictionary: the model lib/fr.ts says words from (run with node, which strips the types).
//   python3 -I tools/fr-dict.py fra_latn_broad.tsv fr_50k.txt 30000 > full.tsv     (sources: the script's head)
//   node tools/fr-model.ts full.tsv > assets/fr-ipa/fr.txt
// full.tsv: word \t IPA, the words to say exactly as Wiktionary does (as kana and stress). Run it again after changing the
// kana (frIpaKana) or the units. The steps (EM alignment, context trie, entries, the check of every word) are tools/ipa-model.ts's.
import {readFileSync} from 'node:fs';
import {frIpa, frIpaKana, toUnits, WEAK} from '../lib/fr.ts';
import {entryIpa} from '../lib/ipa-model.ts';
import {buildModel, makePhones} from './ipa-model.ts';

const read = (f?: string) => f ? readFileSync(f, 'utf8').trim().split('\n').map(l => l.split('\t') as [string, string]) : [];
const {text, wrong, stats} = buildModel({
  toUnits, caps: w => w !== w.toLowerCase(), say: frIpa,
  chunks: (m, w, fix) => [entryIpa(m, toUnits, w, fix)],
  phones: makePhones('aɑeɛəioɔuyøœ', ipa => ipa),
  sig: (w, ipa) => frIpaKana(ipa).map(x => (x.level === 2 && !WEAK.has(w.toLowerCase()) ? '*' : '') + x.kana).join(''),
}, read(process.argv[2]));
console.error(stats);
if (wrong.length) process.exit(1);
process.stdout.write(text);
