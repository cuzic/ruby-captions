// How well lib/hi.ts's spelling rules agree with Wiktionary's Hindi IPA (WikiPron, CC BY-SA). Fetch (into a folder outside the repo):
//   curl -L -o hin.tsv https://raw.githubusercontent.com/CUNY-CL/wikipron/d282e848a211ea31cfd730f0ced8bc8cdab9e83d/data/scrape/tsv/hin_deva_broad.tsv
//   curl -LO https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/hi/hi_full.txt   (subtitle frequencies, "word count" lines)
// Run: node tools/hi-check.ts <that folder>
// Over the 10,000 most frequent subtitle words (Devanagari only) that WikiPron has: the share whose kana (WikiPron's IPA through the same
// IPA -> kana code) equals hi.ts's, and the commonest differences.
import {readFileSync} from 'node:fs';
import {hiIpa, hiIpaKana, hiKana, hiPhones} from '../lib/hi.ts';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/hi-check.ts <folder with hin.tsv and hi_full.txt>');
const TOP = 10000;
const words = readFileSync(`${dir}/hi_full.txt`, 'utf8').trim().split('\n').slice(0, TOP).map(l => l.split(' ')[0]!).filter(w => /^[\u0900-\u0963]+$/.test(w));

// WikiPron's phonemes: precomposed nasal vowels split, the very short ᵊ (a weak a) either dropped or read as ə (both go in as references),
// a doubled affricate written t̪ t͡ʃ / d̪ d͡ʒ -> t͡ʃ t͡ʃ / d͡ʒ d͡ʒ, w -> ʋ (and ʋ after a consonant also as w, the wa row of a written conjunct: स्व), short i u a -> ɪ ʊ ə
function norm(p: string[], keep: boolean, wa: boolean): string[] | null {
  let q = p.join(' ').normalize('NFD').replace(/ᵊ/g, keep ? ' ə' : '').replace(/t\u032A t\u0361ʃ/g, 't\u0361ʃ t\u0361ʃ').replace(/d\u032A d\u0361ʒ/g, 'd\u0361ʒ d\u0361ʒ').replace(/\bw\b/g, 'ʋ')
    .replace(/\bi\b/g, 'ɪ').replace(/\bu\b/g, 'ʊ').replace(/\ba\b/g, 'ə').replace(/ə̯/g, '');
  if (wa) q = q.replace(/([^əɑɪiʊuɛeoɔæː\u0303\s]) ʋ(?= |$)/g, '$1 w');
  const r = q.split(' ').filter(Boolean);
  if (r.some(x => !/^(?:[əɑɪiʊuɛeoɔæ]\u0303?ː?|[kɡŋɲʈɖɳnmpbjɾlɭʋwʃʂsɦqxɣzɽfʒ]|t͡ʃ|d͡ʒ|t̪|d̪)[ʰʱ]?$/.test(x))) return null;
  return r;
}
const wp = new Map<string, string[][]>();
for (const l of readFileSync(`${dir}/hin.tsv`, 'utf8').trim().split('\n')) {
  const [w, p] = l.split('\t');
  if (!w || !p) continue;
  for (const keep of [false, true]) for (const wa of [false, true]) {
    const n = norm(p.split(' '), keep, wa);
    if (n) wp.set(w, [...(wp.get(w) ?? []), n]);
  }
}

let n = 0, ok = 0, skipped = 0;
const diffs = new Map<string, {n: number; ex: string[]}>();
for (const w of words) {
  const refs = wp.get(w);
  if (!refs) continue;
  if (!hiPhones(w)) { skipped++; continue; }
  n++;
  const syl = hiKana(w), kana = syl.map(x => x.kana).join(''), ipa = syl.map(x => x.ipa).join('');
  if (refs.some(r => hiIpaKana(r) === kana)) ok++;
  else {
    const a = ipa, b = hiIpa(refs[0]!);
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    const key = `${a.slice(Math.max(0, i - 1), a.length - j) || '-'} (hi.ts) / ${b.slice(Math.max(0, i - 1), b.length - j) || '-'} (WikiPron)`;
    const d = diffs.get(key) ?? {n: 0, ex: []};
    d.n++; if (d.ex.length < 4) d.ex.push(w);
    diffs.set(key, d);
  }
}
const pct = (x: number) => (100 * x / n).toFixed(1) + '%';
console.log(`${n} of the top ${TOP} words are in WikiPron (not Hindi letters or no kana: ${skipped}); kana ${ok} = ${pct(ok)}`);
for (const [k, d] of [...diffs].sort((x, y) => y[1].n - x[1].n).slice(0, 15)) console.log(`  ${d.n}\t${k}\t${d.ex.join(' ')}`);
if (process.env.ALL) for (const [k, d] of diffs) console.log(`  ${d.n}\t${k}\t${d.ex.join(' ')}`);
