import {describe, test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {LANGS, PRONPACK, binPath, compare, decode, decodeSliced, encode, parse, type Lang} from '../tools/dict-pack.ts';

// assets/**/<lang>.bin (tools/dict-pack.ts) must give back every entry, in order, that parseXxData gives for the text it was made from.
// (c) fails when a text was changed and its .bin not packed again: node tools/dict-pack.ts <lang>
const SLOW: Partial<Record<Lang, number>> = {zh: 120_000, th: 120_000, de: 60_000}; // packing and 1 ms slices with a yield each: seconds on a busy machine
for (const lang of LANGS) describe(lang, () => {
  const ms = SLOW[lang] ?? 60_000;
  const bin = () => new Uint8Array(readFileSync(binPath(lang)));
  const same = (got: Parameters<typeof compare>[1]) => { const r = compare(lang, got, parse(lang)); assert.deepEqual(r.first, []); assert.ok(r.compared > 0); };
  test('(a) read whole it gives what the text gives', () => same(decode(lang, bin())), ms);
  test('(b) read in slices it gives the same', async () => {
    let parts = 0;
    same(await decodeSliced(lang, bin(), 1, () => parts++));
    assert.ok(parts > 1 || lang === 'zh'); // zh.bin is not unpacked: nothing to slice
  }, ms);
  // zh is written by pronpack (PRONPACK= or on the PATH); without it (c) is skipped for zh, (a) still checks every word
  test.skipIf(lang === 'zh' && spawnSync(PRONPACK).error)('(c) the .bin is what dict-pack writes today', () => assert.ok(Buffer.from(encode(lang)).equals(bin())), ms);
});
