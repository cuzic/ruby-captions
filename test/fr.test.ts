import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {frKana, parseFrData} from '../lib/fr';
import {deKana, parseDeData} from '../lib/de';

// the model (assets/fr-ipa/fr.txt, tools/fr-model.ts); the words below are among its list, said as Wiktionary says them
const dict = parseFrData(readFileSync('assets/fr-ipa/fr.txt', 'utf8'));
const k = (w: string) => frKana(w, dict).map(x => x.kana).join('');
const stress = (w: string) => frKana(w, dict).findIndex(x => x.level === 2);

test('French words in the usual Japanese spelling', () => {
  const cases: [string, string][] = [
    ['bonjour', 'ボンジュール'], ['merci', 'メルスィ'], ['moi', 'モワ'], ['trois', 'トロワ'], ['vin', 'ヴァン'], ['un', 'アン'], ['bon', 'ボン'],
    ['tu', 'テュ'], ['deux', 'ドゥ'], ['petit', 'プティ'], ['cette', 'セット'], ['rouge', 'ルージュ'], ['huit', 'ユイット'], ['montagne', 'モンターニュ'],
    ['beaucoup', 'ボク'], ['aujourd\'hui', 'オジュルデュイ'], ['mère', 'メール'], ['sec', 'セック'], ['bonne', 'ボンヌ'], ['homme', 'オム'], ['femme', 'ファム'],
    ['nuit', 'ニュイ'], ['lune', 'リュヌ'], ['rose', 'ローズ'], ['bonsoir', 'ボンソワール'], ['chic', 'シック'], ['je', 'ジュ'], ['le', 'ル'],
  ];
  assert.deepEqual(cases.filter(([w, want]) => k(w) !== want).map(([w, want]) => `${w}: ${k(w)} (want ${want})`), []);
});

test('stress: the last syllable; weak words none; um for y ø œ', () => {
  assert.equal(stress('bonjour'), 1);
  assert.equal(stress('petit'), 1);
  assert.equal(stress('trois'), 0);
  assert.equal(stress('le'), -1);
  assert.equal(stress('de'), -1);
  assert.deepEqual(frKana('tu', dict).map(x => x.cls), ['um']);
  assert.deepEqual(frKana('bon', dict).map(x => x.cls), ['']);
});

test('elision, hyphen, apostrophe forms', () => {
  assert.equal(k('l\'homme'), 'ロム');
  assert.equal(k('l’homme'), 'ロム'); // typographic apostrophe
  assert.equal(k('c\'est'), 'セ');
  assert.equal(k('qu\'il'), 'キル');
  assert.equal(k('peut-être'), 'プエトル');
  assert.equal(frKana('c\'est', dict)[0]!.level, 1);
});

test('a word that is not in the list: the trie guesses; capitals; no model, no kana', () => {
  assert.equal(k('chocolatier').length > 0, true);
  assert.equal(k('Bonjour'), 'ボンジュール');
  assert.equal(k('BONJOUR'), 'ボンジュール');
  assert.deepEqual(frKana('bonjour', null), []);
  assert.deepEqual(frKana('bonjour'), []);
});

test('German is not changed by the shared model code', () => {
  const de = parseDeData(readFileSync('assets/de-ipa/de.txt', 'utf8'));
  assert.equal(deKana('Vater', de).map(x => x.kana).join(''), 'ファーター');
});
