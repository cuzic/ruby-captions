const test = require('node:test');
const assert = require('node:assert/strict');
const {clean, DEFAULTS} = require('../extension/settings.js');

test('missing or broken storage gives defaults', () => {
  assert.deepEqual(clean(undefined), DEFAULTS);
  assert.deepEqual(clean('junk'), DEFAULTS);
  assert.deepEqual(clean({fontScale: 'abc', offsetMs: null, second: {lang: 5}}), DEFAULTS);
});

test('numbers are clamped and rounded', () => {
  const s = clean({fontScale: 999, offsetMs: -5000.4, defaultRate: 0.1});
  assert.equal(s.fontScale, 200);
  assert.equal(s.offsetMs, -2000);
  assert.equal(s.defaultRate, 0.25);
  assert.equal(clean({defaultRate: '1.25'}).defaultRate, 1.25);
});

test('kana mode and cue fall back to defaults', () => {
  assert.equal(clean({kana: 'lite'}).kana, 'lite');
  assert.equal(clean({kana: 'loud'}).kana, 'full');
  assert.equal(clean({prep: false}).prep, false);
  assert.equal(clean({prep: 'no'}).prep, true);
  assert.equal(clean({kanaScale: 999}).kanaScale, 250);
  assert.equal(clean({kanaScale: 'x'}).kanaScale, 100);
  assert.deepEqual([clean({}).rhythm, clean({rhythm: false}).rhythm, clean({gestures: 0}).gestures, clean({speedButton: false}).speedButton], [true, false, true, false]);
});

test('second subtitle keeps only lang and cc', () => {
  assert.deepEqual(clean({second: {lang: 'ja', cc: 1, extra: 'x'}}).second, {lang: 'ja', cc: true});
  assert.equal(clean({position: 'left'}).position, 'top');
  assert.equal(clean({position: 'bottom'}).position, 'bottom');
});
