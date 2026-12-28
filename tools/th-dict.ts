// Builds the Thai data lib/th.ts reads: assets/th/words.txt (the words to cut the text at) and assets/th/exc.tsv (the readings the spelling rules miss). Run with node, which strips the types:
//   node tools/th-dict.ts thaidict.txt tha_thai_broad.tsv th_50k.txt assets/th     (the report goes to stderr)
//   thaidict.txt         ICU word list (Unicode License v3), pinned commit:
//     https://raw.githubusercontent.com/unicode-org/icu/37111b824325da8a7d0500c7073372d2d65c0334/icu4c/source/data/brkitr/dictionaries/thaidict.txt
//   tha_thai_broad.tsv   WikiPron (Wiktionary readings, CC BY-SA), pinned commit:
//     https://raw.githubusercontent.com/CUNY-CL/wikipron/d282e848a211ea31cfd730f0ced8bc8cdab9e83d/data/scrape/tsv/tha_thai_broad.tsv
//   th_50k.txt           FrequencyWords (OpenSubtitles 2018, CC BY-SA), pinned commit (a line is a subtitle phrase and its count; used only to rank the exceptions):
//     https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/th/th_50k.txt
// One-letter words (WikiPron's names of the consonant letters) are left out everywhere.
// words.txt: the words of ICU and WikiPron, minus every word that is two other words joined (the cut reads such a word as its two parts: the same cut, less data).
// exc.tsv: `word TAB IPA`. For each WikiPron word (shortest first), read it the way the extension does (cut, then the rules of lib/th.ts, or an exception already found);
// if that is none of WikiPron's readings, of the readings kana can write (none: no exception) the one with the fewest syllables (the one the rules give the word whole if it is one of them, else the first) is the exception. The rules are only in lib/th.ts.
// If words.txt + exc.tsv are over 150 KB gzipped (docs/languages.md 8), the exceptions of the words least used in the frequency list are dropped.
import {readFileSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {thCut, thReadable, thReadText, thSpell, type ThData} from '../lib/th.ts';

const [icuF, wpF, freqF, outDir = 'assets/th'] = process.argv.slice(2);
if (!icuF || !wpF || !freqF) throw new Error('usage: node tools/th-dict.ts thaidict.txt tha_thai_broad.tsv th_50k.txt [assets/th]');
const LIMIT = 150_000;
const WORD = /^[\u0E01-\u0E2E\u0E30-\u0E3A\u0E40-\u0E45\u0E47-\u0E4E]+$/; // Thai letters and marks, not ฯ or ๆ (the cut treats ๆ on its own)
const gz = (s: string) => gzipSync(s, {level: 9}).length;
const log = (s: string) => console.error(s);

const icu = new Set(readFileSync(icuF, 'utf8').split('\n').map(l => l.replace(/^\uFEFF/, '').trim()).filter(l => l && !l.startsWith('#') && l.length > 1 && WORD.test(l)));
const wp = new Map<string, string[]>(); // word -> its readings, in the file's order
for (const l of readFileSync(wpF, 'utf8').split('\n')) {
  const [w, ipa] = l.split('\t');
  if (!w || !ipa || w.length < 2 || !WORD.test(w)) continue; // not a one-letter word (the names of the letters would cut ชม into ช ม)
  (wp.get(w) ?? wp.set(w, []).get(w)!).push(ipa);
}
const all = new Set([...icu, ...wp.keys()]);
const words = new Set([...all].filter(w => { for (let k = 1; k < w.length; k++) if (all.has(w.slice(0, k)) && all.has(w.slice(k))) return false; return true; }));
log(`ICU ${icu.size}, WikiPron ${wp.size}, union ${all.size}, minus two-word joins ${words.size}`);

// the exceptions, shortest word first (a word made of parts reads through their exceptions)
const sylCount = (ipa: string) => ipa.split(' ').filter(p => /^[˥˦˧˨˩]+$/.test(p)).length;
const data: ThData = {words: new Set(words), exc: new Map(), max: 0};
const refresh = () => { data.max = [...data.words].reduce((m, x) => Math.max(m, x.length), 0); };
refresh();
let noKana = 0;
for (const w of [...wp.keys()].sort((a, b) => a.length - b.length || (a < b ? -1 : 1))) {
  const rs = wp.get(w)!;
  const mine = thReadText(w, data);
  if (mine !== null && rs.includes(mine)) continue;
  const ok = rs.filter(thReadable); // only a reading kana can write (no final s f l)
  if (!ok.length) { noKana++; continue; }
  const fewest = Math.min(...ok.map(sylCount)), cand = ok.filter(r => sylCount(r) === fewest);
  data.exc.set(w, cand.find(r => r === thSpell(w)?.join(' ')) ?? cand[0]!); // the reading the rules give the whole word, if it is among the shortest
  data.words.add(w); refresh();
}
log(`exceptions ${data.exc.size} of ${wp.size} WikiPron words (${noKana} more have no reading kana can write: no exception)`);

// how often each word occurs in the frequency list (phrases are cut with the final data; mojibake lines and Latin lines are skipped)
const freq = new Map<string, number>();
for (const l of readFileSync(freqF, 'utf8').split('\n')) {
  const i = l.lastIndexOf(' '), phrase = l.slice(0, i), n = +l.slice(i + 1);
  if (!phrase || !n || phrase === 'เธ' || (phrase.match(/เ[ธน]/g) ?? []).length > 1) continue;
  for (const run of phrase.match(/[\u0E01-\u0E2E\u0E30-\u0E3A\u0E40-\u0E4E]+/g) ?? []) for (const w of thCut(run, data)) freq.set(w, (freq.get(w) ?? 0) + n);
}

const files = (keep: string[]) => {
  const ex = new Set(keep);
  return {
    words: [...words].filter(w => !ex.has(w)).sort().join('\n') + '\n',
    exc: keep.sort().map(w => `${w}\t${data.exc.get(w)}`).join('\n') + '\n',
  };
};
let excWords = [...data.exc.keys()].sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0) || (a < b ? -1 : 1));
const size = (k: number) => { const f = files(excWords.slice(0, k)); return gz(f.words) + gz(f.exc); };
if (size(excWords.length) > LIMIT) {
  let lo = 0, hi = excWords.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (size(mid) <= LIMIT) lo = mid; else hi = mid - 1; }
  log(`over ${LIMIT} bytes: keeping the ${lo} most used exceptions of ${excWords.length}`);
  excWords = excWords.slice(0, lo);
}
const out = files(excWords);
writeFileSync(`${outDir}/words.txt`, out.words);
writeFileSync(`${outDir}/exc.tsv`, out.exc);
log(`words.txt ${out.words.split('\n').length - 1} words, gzip ${gz(out.words)} bytes; exc.tsv ${excWords.length} lines, gzip ${gz(out.exc)} bytes; total ${gz(out.words) + gz(out.exc)}`);
