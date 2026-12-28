// How well lib/it.ts's spelling rules agree with Wiktionary's Italian IPA (WikiPron, CC BY-SA). Fetch (into a folder outside the repo):
//   curl -L -o ita.tsv https://raw.githubusercontent.com/CUNY-CL/wikipron/d282e848a211ea31cfd730f0ced8bc8cdab9e83d/data/scrape/tsv/ita_latn_broad.tsv
//   curl -LO https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/it/it_50k.txt   (subtitle frequencies)
// Run: node tools/it-check.ts <that folder>
// Over the 10,000 most frequent subtitle words that WikiPron has: the share whose kana (WikiPron's IPA through the same IPA -> kana code)
// equals it.ts's, the commonest differences, and the stress: WikiPron has no stress marks, but ɛ and ɔ occur only in stressed syllables,
// so for words with one of them the stressed syllable (counted from the end) is compared.
import {readFileSync} from 'node:fs';
import {WEAK, itIpa, itIpaKana, itKana, itPhones} from '../lib/it.ts';
import {syllables} from '../lib/es.ts';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/it-check.ts <folder with ita.tsv and it_50k.txt>');
const TOP = 10000;
const top = readFileSync(`${dir}/it_50k.txt`, 'utf8').trim().split('\n').slice(0, TOP).map(l => l.split(' ')[0]!).filter(w => /^[a-zàèéìòù]+$/.test(w));
// subtitles often drop the accent (perche, cosi, gia, piu): leave such a form out when the accented one is in the list too
const plain = (w: string) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const accented = new Set(top.filter(w => plain(w) !== w).map(plain));
const words = top.filter(w => !accented.has(w));

// WikiPron's phonemes: ties dropped, a doubled affricate written t t͡ʃ -> tʃ tʃ, r -> ɾ, ɛ ɔ -> stressed e o (ˈe ˈo), a single ʃ between vowels is long (ʃ ʃ), gn is one ɲ
function norm(p: string[]): string[] | null {
  const q = p.join(' ').replace(/t t͡ʃ/g, 'tʃ tʃ').replace(/d d͡ʒ/g, 'dʒ dʒ').replace(/t t͡s/g, 'ts ts').replace(/d d͡z/g, 'dz dz')
    .replace(/t͡ʃ/g, 'tʃ').replace(/d͡ʒ/g, 'dʒ').replace(/t͡s/g, 'ts').replace(/d͡z/g, 'dz').replace(/ɲ ɲ/g, 'ɲ').replace(/ɛ/g, 'ˈe').replace(/ɔ/g, 'ˈo')
    .replace(/\bg\b/g, 'ɡ').replace(/\br\b/g, 'ɾ').replace(/\bt s\b/g, 'ts').split(' ');
  if (q.some(x => !/^(ˈ?[aeiou]|[bdfklmnpstvzɡɾjwʃʎɲ]|tʃ|dʒ|ts|dz)$/.test(x))) return null;
  return q.flatMap((x, i) => x === 'ʃ' && /^ˈ?[aeiou]$/.test(q[i - 1] ?? '') && q[i + 1] !== 'ʃ' && q[i - 1] !== 'ʃ' ? ['ʃ', 'ʃ'] : [x]);
}
const wp = new Map<string, string[][]>();
for (const l of readFileSync(`${dir}/ita.tsv`, 'utf8').trim().split('\n')) {
  const [w, p] = l.split('\t');
  const n = w && p && norm(p.split(' '));
  if (n) wp.set(w!, [...(wp.get(w!) ?? []), n]);
}
const fromEnd = (ph: string[]) => { const s = syllables(ph); return s.length - 1 - s.findIndex(x => x.acc); };

for (const voiced of [true, false]) {
  let n = 0, ok = 0, skipped = 0, sn = 0, sok = 0;
  const diffs = new Map<string, {n: number; ex: string[]}>(), sdiffs: string[] = [];
  for (const w of words) {
    const refs = wp.get(w);
    if (!refs) continue;
    if (!itPhones(w)) { skipped++; continue; }
    n++;
    const syl = itKana(w, {voiced}), kana = syl.map(x => x.kana).join(''), ipa = syl.map(x => x.ipa).join('');
    if (refs.some(r => itIpaKana(r) === kana)) ok++;
    else {
      const a = ipa, b = itIpa(refs[0]!.map(x => x.replace('ˈ', '')));
      let i = 0; while (i < a.length && a[i] === b[i]) i++;
      let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
      const key = `${a.slice(Math.max(0, i - 1), a.length - j) || '-'} (it.ts) / ${b.slice(Math.max(0, i - 1), b.length - j) || '-'} (WikiPron)`;
      const d = diffs.get(key) ?? {n: 0, ex: []};
      d.n++; if (d.ex.length < 4) d.ex.push(w);
      diffs.set(key, d);
    }
    if (!voiced) continue;
    const st = WEAK.has(w) ? [] : refs.filter(r => r.some(x => x.startsWith('ˈ')));
    if (st.length) {
      sn++;
      const mine = syl.length - 1 - syl.findIndex(x => x.level === 2);
      if (WEAK.has(w) || st.some(r => fromEnd(r) === mine)) sok++; else sdiffs.push(w);
    }
  }
  const pct = (x: number, y = n) => (100 * x / y).toFixed(1) + '%';
  console.log(`s between vowels ${voiced ? "voiced (ザ行, the default)" : "plain (サ行)"}: ${n} words (not Italian letters: ${skipped}); kana ${ok} = ${pct(ok)}`);
  for (const [k, d] of [...diffs].sort((x, y) => y[1].n - x[1].n).slice(0, 15)) console.log(`  ${d.n}\t${k}\t${d.ex.join(' ')}`);
  if (voiced) { console.log(`stress (words with ɛ ɔ): ${sn} words, same syllable ${sok} = ${pct(sok, sn)}; first misses: ${sdiffs.slice(0, 60).join(" ")}`); if (process.env.ALL) console.log(sdiffs.join(" ")); }
}

