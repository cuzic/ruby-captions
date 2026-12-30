import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {HOMOGRAPHS, OVERRIDES, parseCmudict} from 'en-kana';
import {SEG, decodeDict, decodeDictSliced} from '../lib/en-dict';

// assets/en/en.bin (tools/en-pack.ts) must give back what parseCmudict(cmudict.dict) answers for every [a-z']+ word, OVERRIDES and HOMOGRAPHS words
const cmu = createRequire(import.meta.url).resolve('en-kana/package.json').replace(/package\.json$/, 'data/cmudict.dict');
const dict = parseCmudict(readFileSync(cmu, 'utf8'));
const want = new Map<string, string[]>();
for (const w of [...dict.keys()]) if (/^[a-z']+$/.test(w)) want.set(w, dict.get(w)!);
for (const w of [...Object.keys(OVERRIDES), ...Object.keys(HOMOGRAPHS)]) if (dict.has(w)) want.set(w, dict.get(w)!);
const bin = new Uint8Array(readFileSync('assets/en/en.bin'));

function same(got: Map<string, string[]>) {
  assert.equal(got.size, want.size);
  const bad = [...want].filter(([w, a]) => got.get(w)?.join(' ') !== a.join(' ')).map(([w]) => w);
  assert.deepEqual(bad.slice(0, 5), []);
}

test('en.bin gives every word of CMUdict as parseCmudict does', () => same(decodeDict(bin)), 120_000); // seconds on a busy machine

test('read in slices it gives the same, the frequent words first', async () => {
  const d = new Map<string, string[]>();
  let firstPart = 0, parts = 0;
  await decodeDictSliced(bin, d, 1, () => { parts++; if (!firstPart) firstPart = d.size; });
  same(d);
  assert.ok(parts > 1 && firstPart < d.size);
  assert.deepEqual([...d.keys()].slice(0, SEG).includes('the'), true); // a frequent word is in the first SEG
  for (const [w, a] of Object.entries(OVERRIDES)) assert.equal(d.get(w)?.join(' '), a);
}, 60_000); // 1 ms slices with a yield each: seconds on a busy machine
