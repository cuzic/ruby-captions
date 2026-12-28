// How well lib/es.ts's spelling rules agree with Wiktionary's Spanish IPA (WikiPron, CC BY-SA). Fetch (into a folder outside the repo):
//   curl -LO https://raw.githubusercontent.com/CUNY-CL/wikipron/d282e848a211ea31cfd730f0ced8bc8cdab9e83d/data/scrape/tsv/spa_latn_la_broad.tsv   (Latin America)
//   curl -LO https://raw.githubusercontent.com/CUNY-CL/wikipron/d282e848a211ea31cfd730f0ced8bc8cdab9e83d/data/scrape/tsv/spa_latn_ca_broad.tsv   (Spain)
//   curl -LO https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/es/es_50k.txt     (subtitle frequencies)
// Run: node tools/es-check.ts <that folder>
// Over the 10,000 most frequent subtitle words that WikiPron has: the share whose IPA (phonemes, glides settled the same way on both
// sides) and whose kana (WikiPron's IPA through the same IPA -> kana code) equal es.ts's, and the commonest differences.
// WikiPron has no stress marks, so the stress position cannot be measured here (test/es.test.ts checks the rule).
import {readFileSync} from 'node:fs';
import {esIpa, esIpaKana, esKana, esPhones} from '../lib/es.ts';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/es-check.ts <folder with the three files>');
const TOP = 10000;
const words = readFileSync(`${dir}/es_50k.txt`, 'utf8').trim().split('\n').slice(0, TOP).map(l => l.split(' ')[0]!);

// WikiPron's phonemes: the voiced b d ɡ spelled as the allophones, ties, ʎ (la only: Latin America does not say it), x after ɡ in examen
const norm = (ph: string[], spain: boolean) => ph.map(p => p.replace('\u0361', '').replace('β', 'b').replace('ð', 'd').replace('ɣ', 'ɡ').replace('g', 'ɡ')
  .replace('w̝', 'w').replace('ʎ', spain ? 'ʎ' : 'ʝ')).join(' ').replace(/ɡ s\b/g, 'k s').split(' ');

for (const [name, file, spain] of [['Latin America', 'spa_latn_la_broad.tsv', false], ['Spain', 'spa_latn_ca_broad.tsv', true]] as const) {
  const wp = new Map<string, string[][]>();
  for (const l of readFileSync(`${dir}/${file}`, 'utf8').trim().split('\n')) {
    const [w, p] = l.split('\t');
    if (w && p) wp.set(w, [...(wp.get(w) ?? []), norm(p.split(' '), spain)]);
  }
  let n = 0, ipaOk = 0, kanaOk = 0, skipped = 0;
  const diffs = new Map<string, {n: number; ex: string[]}>();
  for (const w of words) {
    const refs = wp.get(w);
    if (!refs) continue;
    const mine = esPhones(w, spain);
    if (!mine) { skipped++; continue; }
    n++;
    const syl = esKana(w, spain), ipa = syl.map(x => x.ipa).join(''), kana = syl.map(x => x.kana).join(''); // the same path as the ruby (EXC too)
    if (refs.some(r => esIpa(r) === ipa)) ipaOk++;
    if (refs.some(r => esIpaKana(r) === kana)) kanaOk++;
    else {
      const a = ipa, b = esIpa(refs[0]!);
      let i = 0; while (i < a.length && a[i] === b[i]) i++;
      let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
      const key = `${a.slice(Math.max(0, i - 1), a.length - j) || '-'} (es.ts) / ${b.slice(Math.max(0, i - 1), b.length - j) || '-'} (WikiPron)`;
      const d = diffs.get(key) ?? {n: 0, ex: []};
      d.n++; if (d.ex.length < 4) d.ex.push(w);
      diffs.set(key, d);
    }
  }
  const pct = (x: number) => (100 * x / n).toFixed(1) + '%';
  console.log(`${name}: ${n} words (not spelled in Spanish letters: ${skipped}); IPA ${ipaOk} = ${pct(ipaOk)}, kana ${kanaOk} = ${pct(kanaOk)}`);
  for (const [k, d] of [...diffs].sort((x, y) => y[1].n - x[1].n).slice(0, 15)) console.log(`  ${d.n}\t${k}\t${d.ex.join(' ')}`);
}
