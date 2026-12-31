import {test} from 'vitest';
import assert from 'node:assert/strict';
import {clean, DEFAULTS, rulesFor} from '../lib/settings';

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
  assert.equal(clean({kana: 'ipa'}).kana, 'ipa');
  assert.equal(clean({kana: 'off'}).kana, 'off');
  assert.equal(clean({kana: 'loud'}).kana, 'kana');
  assert.equal(clean({kana: 'full'}).kana, 'kana'); // the old English notations read as kana
  assert.equal(clean({kana: 'lite'}).kana, 'kana');
  assert.equal(clean({}).kana, 'kana');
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

test('legibility choices fall back to defaults', () => {
  const d = clean({});
  assert.deepEqual([d.edge, d.subBg, d.kanaColor, d.kanaBold, d.shade, d.outside], ['stroke', 'none', 'yellow', false, false, false]);
  const s = clean({edge: 'shadow', subBg: 'line', kanaColor: 'cyan', kanaBold: true, shade: 1, outside: true});
  assert.deepEqual([s.edge, s.subBg, s.kanaColor, s.kanaBold, s.shade, s.outside], ['shadow', 'line', 'cyan', true, false, true]);
  assert.equal(clean({subBg: '<b>'}).subBg, 'none');
});

test('skip takes only the offered levels', () => {
  assert.equal(clean({}).skip, 500);
  assert.deepEqual([clean({}).link, clean({link: false}).link], [true, false]);
  assert.deepEqual([clean({}).enCasualT, clean({enCasualT: false}).enCasualT, clean({enCasualT: 0}).enCasualT], [true, false, true]);
  assert.equal(clean({skip: 0}).skip, 0);
  assert.equal(clean({skip: 2000}).skip, 2000);
  assert.equal(clean({skip: 700}).skip, 500);
});

test('enAccent is us (default), uk, au or in', () => {
  assert.deepEqual([clean({}).enAccent, clean({enAccent: 'uk'}).enAccent, clean({enAccent: 'us'}).enAccent, clean({enAccent: 'au'}).enAccent, clean({enAccent: 'in'}).enAccent], ['us', 'uk', 'us', 'au', 'in']);
  assert.deepEqual([clean({enAccent: 'nz'}).enAccent, clean({enAccent: 1}).enAccent, clean({enAccent: '<b>'}).enAccent], ['us', 'us', 'us']);
});

test('below takes only lines, pair or big', () => {
  assert.equal(clean({}).below, 'lines');
  assert.equal(clean({below: 'pair'}).below, 'pair');
  assert.equal(clean({below: 'big'}).below, 'big');
  assert.equal(clean({below: 'huge'}).below, 'lines');
});

test('side takes only right, left or off', () => {
  assert.equal(clean({}).side, 'right');
  assert.equal(clean({side: 'left'}).side, 'left');
  assert.equal(clean({side: 'off'}).side, 'off');
  assert.equal(clean({side: 'up'}).side, 'right');
});

test('sideWidth is a whole percent from 20 to 60', () => {
  assert.equal(clean({}).sideWidth, 40);
  assert.equal(clean({sideWidth: '55'}).sideWidth, 55);
  assert.equal(clean({sideWidth: 90}).sideWidth, 60);
  assert.equal(clean({sideWidth: 'x'}).sideWidth, 40);
});

test('rulesFor: the second subtitle language picks whose kana rules the UIs show', () => {
  assert.equal(rulesFor({lang: 'en', cc: true}), 'en');
  assert.equal(rulesFor({lang: 'ko', cc: false}), 'ko');
  assert.equal(rulesFor({lang: 'fr', cc: false}), 'fr');
  assert.equal(rulesFor({lang: 'zh', cc: false}), 'zh');
  assert.equal(rulesFor({lang: 'it', cc: false}), 'it');
  assert.equal(rulesFor({lang: 'hi', cc: false}), 'hi');
  assert.equal(rulesFor({lang: 'ar-EG', cc: false}), 'ar');
  assert.equal(rulesFor({lang: 'pt-BR', cc: false}), 'pt');
  assert.equal(rulesFor({lang: 'id', cc: false}), 'id');
  assert.equal(rulesFor({lang: 'vi', cc: false}), 'vi');
  assert.equal(rulesFor({lang: 'th', cc: false}), 'th');
  assert.equal(rulesFor(null), 'en'); // none yet, or the demo
});

test('zhRuby: an unknown value is pinyin', () => {
  assert.equal(clean({zhRuby: 'x'}).zhRuby, 'pinyin');
  assert.equal(clean({zhRuby: 'kana'}).zhRuby, 'kana');
});

test('viTone: on by default, false is kept', () => { assert.equal(clean({}).viTone, true); assert.equal(clean({viTone: false}).viTone, false); });
test('thTone: on by default, false is kept', () => { assert.equal(clean({}).thTone, true); assert.equal(clean({thTone: false}).thTone, false); });
test('idSchwa: false is kept', () => assert.equal(clean({idSchwa: false}).idSchwa, false));
test('itVoiced: false is kept', () => assert.equal(clean({itVoiced: false}).itVoiced, false));

test('ptNasal: false is kept', () => assert.equal(clean({ptNasal: false}).ptNasal, false));

test('hiAsp: false is kept', () => assert.equal(clean({hiAsp: false}).hiAsp, false));

test('arThroat: false is kept', () => assert.equal(clean({arThroat: false}).arThroat, false));

test('meanings: a level per subtitle language, the pack of that language', async () => {
  const {glossLang, glossPack, levelOf, packsOn} = await import('../lib/settings');
  const s = clean({gloss: true, glossLevel: {en: 'b1', ko: 'zz', 'x-y': 'a2', zh: 'c1'}, second: {lang: 'en-GB'}});
  assert.deepEqual(s.glossLevel, {en: 'b1', zh: 'c1'}); // an unknown level or language code is dropped
  assert.equal(levelOf(s, 'en'), 'b1');
  assert.equal(levelOf(s, 'ko'), 'b2'); // the default
  assert.equal(glossLang({lang: 'zh-Hant', cc: false}), 'zh');
  assert.equal(glossLang(null), 'en');
  assert.equal(glossPack({lang: 'en', cc: true}), 'gloss-en-ja');
  assert.equal(glossPack({lang: 'xx', cc: false}), null); // no pack for that language yet
  assert.deepEqual(packsOn(s), ['gloss-en-ja']);
  assert.deepEqual(packsOn({...s, second: {lang: 'xx', cc: false}, koHanja: true}), ['ko-hanja']);
});
