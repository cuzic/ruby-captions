import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deKana, parseDeData} from '../lib/de';

// the model (assets/de-ipa/de.txt, tools/de-model.ts); every word below is among its 70k, said as Wiktionary says it
const dict = parseDeData(readFileSync('assets/de-ipa/de.txt', 'utf8'));
const k = (w: string) => deKana(w, dict).map(x => x.kana).join('');

test('German words in the usual Japanese spelling', () => {
  const cases: [string, string][] = [
    ['Vater', 'ファーター'], ['Mutter', 'ムッター'], ['ich', 'イッヒ'], ['Bach', 'バッハ'], ['mit', 'ミット'], ['danke', 'ダンケ'],
    ['bitte', 'ビッテ'], ['haben', 'ハーベン'], ['Kinder', 'キンダー'], ['Straße', 'シュトラーセ'], ['Stadt', 'シュタット'],
    ['sprechen', 'シュプレッヒェン'], ['Sonne', 'ゾンネ'], ['Wasser', 'ヴァッサー'], ['hier', 'ヒーア'], ['nicht', 'ニヒト'],
    ['und', 'ウント'], ['ist', 'イスト'], ['König', 'ケーニヒ'], ['schön', 'シェーン'], ['über', 'ユーバー'], ['für', 'フューア'],
    ['Zeit', 'ツァイト'], ['heute', 'ホイテ'], ['Haus', 'ハウス'], ['viel', 'フィール'], ['Tag', 'ターク'], ['gut', 'グート'],
    ['sehen', 'ゼーエン'], ['Jahr', 'ヤー'], ['verstehen', 'フェアシュテーエン'], ['Bruder', 'ブルーダー'], ['Schwester', 'シュヴェスター'],
    ['Deutsch', 'ドイチュ'], ['sechs', 'ゼクス'], ['Hund', 'フント'], ['Abend', 'アーベント'], ['alle', 'アレ'], ['Frau', 'フラウ'],
  ];
  const bad = cases.filter(([w, want]) => k(w) !== want).map(([w, want]) => `${w}: ${k(w)} (want ${want})`);
  assert.deepEqual(bad, []);
});

test('stress: first syllable, after an unstressed prefix, or the ending', () => {
  const at = (w: string) => deKana(w, dict).findIndex(x => x.level === 2);
  assert.equal(at('Vater'), 0);
  assert.equal(at('verstehen'), 1);
  assert.equal(at('Bäckerei'), 2);
  assert.equal(at('studieren'), 1);
  assert.equal(at('und'), -1); // weak word
});

test('ä ö ü are marked', () => {
  assert.deepEqual(deKana('schön', dict).map(x => x.cls), ['um']);
});

test('more words: r before a consonant, ng and pf between vowels, prefixes, tz', () => {
  const cases: [string, string][] = [['Morgen', 'モルゲン'], ['Kirche', 'キルヒェ'], ['Hunger', 'フンガー'], ['Apfel', 'アプフェル'],
    ['jetzt', 'イェッツト'], ['gehen', 'ゲーエン'], ['Gesicht', 'ゲズィヒト'], ['Zimmer', 'ツィンマー'], ['habe', 'ハーベ'], ['Brot', 'ブロート']];
  assert.deepEqual(cases.filter(([w, want]) => k(w) !== want).map(([w, want]) => `${w}: ${k(w)} (want ${want})`), []);
  assert.equal(deKana('gehen', dict).findIndex(x => x.level === 2), 0);
});

test('length, stress and loanwords as Wiktionary says them', () => {
  const kd = k;
  const cases: [string, string][] = [
    ['suchen', 'ズーヘン'], ['Mädchen', 'メートヒェン'], ['Bahnhof', 'バーンホーフ'], ['natürlich', 'ナテューアリヒ'], ['Restaurant', 'レストラン'],
    ['ich', 'イッヒ'], ['König', 'ケーニヒ'], ['Mutter', 'ムッター'], ['Sonne', 'ゾンネ'], ['Hunger', 'フンガー'], ['Apfel', 'アプフェル'],
    ['jetzt', 'イェッツト'], ['verstehe', 'フェアシュテーエ'], ['Weg', 'ヴェーク'], ['weg', 'ヴェック'], ['Buch', 'ブーフ'], ['doch', 'ドッホ'],
  ];
  assert.deepEqual(cases.filter(([w, want]) => kd(w) !== want).map(([w, want]) => `${w}: ${kd(w)} (want ${want})`), []);
  assert.equal(deKana('vielleicht', dict).findIndex(x => x.level === 2), 1); // stress from the dictionary
  assert.equal(deKana('Wiedersehen', dict).length > 0, true);
  assert.equal(deKana('übersetzen', dict).findIndex(x => x.level === 2), 2); // the picked reading: translate, über·SET·zen
  assert.equal(k('Straftäter'), 'シュトラーフテーター');
});

test('words not in the 70k: the trie guesses; English ones as English; no model, no kana', () => {
  assert.equal(k('Quatschkopfgesicht').length > 0, true);
  assert.equal(k('Kartoffelsalatrezept').startsWith('カルトッフェル'), true); // a guess (Salat's long a is missed: ザラト)
  const jack = deKana('Jack', dict);
  assert.equal(jack.map(x => x.kana).join(''), 'ジェァㇰ'); // en-kana's kana, not ヤック
  assert.equal(jack[0]!.level, 2);
  assert.equal(deKana('the', dict)[0]!.level, 1);
  assert.deepEqual(deKana('Haus', null), []);
});
