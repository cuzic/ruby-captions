// The German model's extra entries: frequent subtitle words Wiktionary has no German IPA for that are English (names, okay,
// captain), said as English (en-kana's kana) since a German speller would guess them wrong (Jack ヤック). Run with node:
//   node tools/de-extra.ts de.txt de_full.txt en_50k.txt > extra.tsv   (then: node tools/de-model.ts full.tsv extra.tsv)
// de.txt: ipa-dict's German list; de_full.txt, en_50k.txt: FrequencyWords' subtitle frequencies (word count, most frequent first).
// English: in CMUdict, and in English subtitles at least 1/20 as frequent as in German ones (names are frequent in dubbed
// German, darum nen weiss hardly in English).
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {annotate, parseCmudict} from 'en-kana';

const TOP = 100000, N = 3000; // among the TOP German subtitle words, the N most frequent missing ones
const lines = (f: string) => readFileSync(f, 'utf8').trim().split('\n');
const have = new Set(lines(process.argv[2]!).map(l => l.split('\t')[0]!.toLowerCase()));
const freq = (f: string) => { const m = new Map<string, number>(); let tot = 0; for (const l of lines(f)) { const [w, c] = l.split(' '); m.set(w!, Number(c)); tot += Number(c); } return {m, tot}; };
const de = freq(process.argv[3]!), en = freq(process.argv[4]!);
const dict = parseCmudict(readFileSync(createRequire(import.meta.url).resolve('en-kana/data/cmudict.dict'), 'utf8'));
const out: string[] = [];
let n = 0;
for (const [w, c] of [...de.m].slice(0, TOP)) {
  if (!/^[a-z]+$/.test(w) || have.has(w)) continue;
  if (++n > N) break;
  if ((en.m.get(w) ?? 0) / en.tot < 0.05 * c / de.tot) continue;
  const syl = annotate(w, dict)[0]?.syllables;
  if (!syl?.length) continue;
  // = then the syllables: kana | IPA | 2 for the primary stress (en-kana's level 3; the, and: none)
  out.push(`${w}\t=${syl.map(x => `${x.lite}|${x.ipa}|${x.level === 3 ? 2 : 1}`).join(' ')}`);
}
process.stdout.write(out.join('\n') + '\n');
