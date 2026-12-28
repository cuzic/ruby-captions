// Packs the English dictionary into assets/en/en.bin (lib/en-dict.ts reads it): every [a-z']+ word of CMUdict plus the words en-kana
// overrides or reads by sense, each with the pronunciation parseCmudict gives, the 10000 most frequent subtitle words first.
//   curl -O https://raw.githubusercontent.com/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/en/en_full.txt
//   node tools/en-pack.ts en_full.txt [cmudict.dict]
// en_full.txt: FrequencyWords (Hermit Dave, CC BY-SA 4.0), only used to put the frequent words first and not shipped.
// cmudict.dict: default is the one en-kana ships (the same file wxt.config.ts used to bundle). Every word is read back from the
// packed file and compared; one different word and nothing is written (exit 1).
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {HOMOGRAPHS, OVERRIDES, parseCmudict} from 'en-kana';
import {PH, SEG, decodeDict, decodeDictSliced, encodeDict, type Entry} from '../lib/en-dict.ts';

const [freqFile, dictFile = createRequire(import.meta.url).resolve('en-kana/package.json').replace(/package\.json$/, 'data/cmudict.dict')] = process.argv.slice(2);
if (!freqFile) { console.error('usage: node tools/en-pack.ts en_full.txt [cmudict.dict]'); process.exit(2); }

// ---- what the app answers today: the words the reader must give back exactly
const dict = parseCmudict(readFileSync(dictFile, 'utf8'));
const keep = new Set<string>([...Object.keys(OVERRIDES), ...Object.keys(HOMOGRAPHS)]);
for (const w of dict.keys()) if (/^[a-z']+$/.test(w)) keep.add(w);
const rows = [...keep].filter(w => dict.has(w)).sort().map(w => [w, dict.get(w)!] as const);
if (rows.some(([w]) => w.length > 48)) throw new Error('a word longer than 48 letters');

// ---- which letter makes which phones: hard EM over "letter -> 0..MAXK phones", costs from counts
const MAXK = 3;
const ID = new Map(PH.map((p, i) => [p, i]));
const words = rows.map(([w, a]) => ({w, ph: a.map(p => ID.get(p.replace(/\d$/, ''))!), st: a.filter(p => /\d$/.test(p)).map(p => +p.slice(-1))}));
let cost = new Map<string, number>();
const key = (w: string, i: number, ph: number[], j: number, k: number) => w[i] + ':' + ph.slice(j, j + k).join(',');
function align(w: string, ph: number[], iter: number): number[] {
  const n = w.length, m = ph.length, INF = 1e18;
  const best = Array.from({length: n + 1}, () => new Float64Array(m + 1).fill(INF)), back = Array.from({length: n + 1}, () => new Int32Array(m + 1));
  best[0]![0] = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) {
    const b = best[i]![j]!; if (b >= INF) continue;
    for (let k = 0; j + k <= m; k++) {
      // more than MAXK phones for a letter only when nothing else fits (w -> "D AH B AH L Y UW")
      const c = b + (iter === 0 ? (k === 1 ? 0 : k === 0 ? 2 : 3 * k) + Math.abs((i + 1) / n - (j + k) / m) * 4 : cost.get(key(w, i, ph, j, k)) ?? 25) + (k > MAXK ? 50 * (k - MAXK) : 0);
      if (c < best[i + 1]![j + k]!) { best[i + 1]![j + k] = c; back[i + 1]![j + k] = k; }
    }
  }
  const ks: number[] = []; for (let i = n, j = m; i > 0; i--) { const k = back[i]![j]!; ks.unshift(k); j -= k; }
  return ks;
}
let al: number[][] = [];
for (let iter = 0; iter < 6; iter++) {
  al = words.map(x => align(x.w, x.ph, iter));
  const cnt = new Map<string, number>(), tot = new Map<string, number>();
  words.forEach((x, wi) => { let j = 0; al[wi]!.forEach((k, i) => { const k_ = key(x.w, i, x.ph, j, k), l = k_.slice(0, k_.indexOf(':')); cnt.set(k_, (cnt.get(k_) ?? 0) + 1); tot.set(l, (tot.get(l) ?? 0) + 1); j += k; }); });
  cost = new Map([...cnt].map(([k, c]) => [k, -Math.log(c / tot.get(k.slice(0, k.indexOf(':')))!)]));
}
let entries: Entry[] = words.map((x, wi) => { let j = 0; return {w: x.w, ch: al[wi]!.map(k => x.ph.slice(j, j += k)), st: x.st}; });

// ---- the SEG most frequent words first (sorted), then the rest (sorted)
const rank = new Map<string, number>();
for (const l of readFileSync(freqFile, 'utf8').split('\n')) { const w = l.split(' ')[0]!; if (/^[a-z']+$/.test(w) && !rank.has(w)) rank.set(w, rank.size + 1); }
const top = new Set(entries.map(e => e.w).sort((a, b) => (rank.get(a) ?? 1e9) - (rank.get(b) ?? 1e9) || (a < b ? -1 : 1)).slice(0, SEG));
entries = [...entries.filter(e => top.has(e.w)), ...entries.filter(e => !top.has(e.w))];

// ---- write to memory, read back (whole and in slices), compare every word
const t0 = performance.now();
const buf = encodeDict(entries);
const t1 = performance.now();
const d = decodeDict(buf), t2 = performance.now();
const d2 = new Map<string, string[]>();
await decodeDictSliced(buf, d2, 15);
let wrong = 0;
for (const m of [d, d2]) {
  for (const [w, a] of rows) if (m.get(w)?.join(' ') !== a.join(' ') && wrong++ < 5) console.error('WRONG', w, a.join(' '), '<>', m.get(w)?.join(' '));
  wrong += Math.abs(m.size - rows.length);
}
console.log(`${rows.length} words, ${buf.length} bytes (${(buf.length / 1024).toFixed(1)} KB), different: ${wrong}; pack ${Math.round(t1 - t0)} ms, read ${Math.round(t2 - t1)} ms`);
if (wrong) process.exit(1);
writeFileSync('assets/en/en.bin', buf);
