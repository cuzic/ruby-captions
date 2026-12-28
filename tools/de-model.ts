// Step 2 of the German dictionary: the model lib/de.ts says words from (run with node, which strips the types).
//   python3 tools/de-dict.py de.txt de_full.txt > full.tsv
//   node tools/de-extra.ts ... > extra.tsv
//   node tools/de-model.ts full.tsv extra.tsv > assets/de-ipa/de.txt
// full.tsv: word \t IPA, the 70k words to say exactly as Wiktionary does (as kana and stress). extra.tsv: word \t entry, entries
// added as they are (English words). Run it again after changing the kana (deIpaKana) or the units.
// The steps (EM alignment, context trie, entries, the check of every word) are tools/ipa-model.ts's.
import {readFileSync} from 'node:fs';
import {chunks, deIpa, deIpaKana, toUnits, WEAK} from '../lib/de.ts';
import {buildModel, makePhones} from './ipa-model.ts';

const read = (f?: string) => f ? readFileSync(f, 'utf8').trim().split('\n').map(l => l.split('\t') as [string, string]) : [];
// never looked up as they are: ALL CAPS (a shout), a capitalized weak word (Die at a sentence start is die, not the river Seine)
const caps = (w: string) => w.length > 1 && w === w.toUpperCase() || w !== w.toLowerCase() && WEAK.has(w.toLowerCase());
const {text, wrong, stats} = buildModel({
  toUnits, caps, say: deIpa, chunks,
  phones: makePhones('aɐeɛəiɪoɔuʊyʏøœɑæʌɒɚ', ipa => ipa.replace(/[ʔ.‿̪̺̑]/g, '').replace(/ŋ̍|m̩/g, 'n̩')),
  sig: (w, ipa) => deIpaKana(ipa).map(x => (x.level === 2 && !WEAK.has(w.toLowerCase()) ? '*' : '') + x.kana).join(''),
}, read(process.argv[2]), read(process.argv[3]));
console.error(stats);
if (wrong.length) process.exit(1);
process.stdout.write(text);
