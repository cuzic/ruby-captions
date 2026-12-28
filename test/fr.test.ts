import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {frKana, parseFrData} from '../lib/fr';
import {parseHTML} from 'linkedom';
import {frLines} from '../lib/render';
import {LANGS} from '../lib/langs';
import {parseVtt} from '../lib/vtt';
import {DEFAULTS} from '../lib/settings';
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

test('the reading picked among WikiPron\'s several; ー only after a lone r; affricates as one sound; frequent words', () => {
  const cases: [string, string][] = [
    ['votre', 'ヴォトル'], ['notre', 'ノトル'], ['beau', 'ボ'], ['hier', 'イェール'], ['content', 'コンタン'], ['président', 'プレズィダン'], ['œufs', 'ウ'],
    ['porte', 'ポルト'], ['carte', 'カルト'], ['merde', 'メルド'], ['Sartre', 'サルトル'], ['mère', 'メール'],
    ['match', 'マッチ'], ['jazz', 'ジャズ'], ['tchèque', 'チェック'], ['pizza', 'ピッツァ'], ['bd', 'ベデ'], ['ko', 'カオ'], ['a-t-il', 'アティル'], ['a-t-on', 'アトン'],
  ];
  assert.deepEqual(cases.filter(([w, want]) => k(w) !== want).map(([w, want]) => `${w}: ${k(w)} (want ${want})`), []);
  assert.deepEqual(frKana('a-t-il', dict).map(x => x.kana), ['ア', 'ティル']);
});

test('stress: the last syllable; weak words none; um for y ø œ', () => {
  assert.equal(stress('bonjour'), 1);
  assert.equal(stress('petit'), 1);
  assert.equal(stress('trois'), 0);
  assert.equal(stress('le'), -1);
  assert.equal(stress('de'), -1);
  assert.deepEqual(frKana('tu', dict).map(x => x.cls), ['um']);
  assert.deepEqual(frKana('rouge', dict).map(x => x.cls), ['']);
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

test('nasal vowels get the na class; frLines drops it when frNasal is off; IPA; plain [Rires]; no model: null', () => {
  assert.deepEqual(frKana('bon', dict).map(x => x.cls), ['na']);
  assert.deepEqual(frKana('bonne', dict).map(x => x.cls), ['']);
  Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
  const cue = parseVtt("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nL'homme bon [Rires]\n")[0]!;
  const lines = (s: Partial<typeof DEFAULTS>) => frLines(cue, {...DEFAULTS, ...s}, dict);
  const html = (s: Partial<typeof DEFAULTS>) => lines(s).map(d => d.innerHTML).join('');
  assert.equal(lines({frNasal: true}).some(d => d.querySelector('.na')), true);
  assert.equal(lines({frNasal: false}).some(d => d.querySelector('.na')), false);
  assert.equal(html({kana: 'ipa'}).includes('bɔ̃'), true);
  assert.equal(html({}).includes('[Rires]'), true);
  const fr = LANGS.find(l => l.code === 'fr')!;
  assert.equal(fr.match('fr-CA'), true);
  assert.equal(fr.lines(cue, DEFAULTS), null);
});
