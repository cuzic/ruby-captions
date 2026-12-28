import {test} from 'vitest';
import assert from 'node:assert/strict';
import {hiKana, hiPhones, WEAK} from '../lib/hi';

const k = (w: string) => hiKana(w).map(x => x.kana).join('');
const check = (cases: [string, string][]) =>
  assert.deepEqual(cases.filter(([w, want]) => k(w) !== want).map(([w, want]) => `${w}: ${k(w)} (want ${want})`), []);

test('Hindi words in katakana', () => check([
  ['कमल', 'カマル'], ['समझना', 'サマジュナー'], ['बच्चा', 'バッチャー'], ['अच्छा', 'アッチャー'], ['नहीं', 'ナヒーン'], ['हैं', 'ヘーン'],
  ['ठीक', 'ティーク'], ['क्या', 'キャー'], ['हिंदी', 'ヒンディー'], ['आप', 'アープ'], ['बहुत', 'バフト'], ['ज्ञान', 'ギャーン'], ['यह', 'イェー'], ['कृपया', 'クリピャー'],
  ['वह', 'ヴォー'], ['हाँ', 'ハーン'], ['स्वर', 'スワル'], ['प्रधान', 'プラダーン'], ['विद्या', 'ヴィディヤー'], ['ज़रूर', 'ザルール'],
]));

test('schwa deletion: final and V C ə C V, not the first syllable', () => {
  assert.deepEqual(hiPhones('कमल'), ['k', 'ə', 'm', 'ə', 'l']);
  assert.deepEqual(hiPhones('समझना'), ['s', 'ə', 'm', 'ə', 'd͡ʒʱ', 'n', 'ɑː']);
});

test('classes: ठ is retroflex and aspirated; ख aspirated; level 1 for weak words, else 2', () => {
  assert.equal(hiKana('ठीक')[0]!.cls, 'rs ka');
  assert.equal(hiKana('खाना')[0]!.cls, 'ka');
  assert.equal(hiKana('कमल')[0]!.cls, '');
  assert.deepEqual(hiKana('में').map(x => x.level), [1]);
  assert.deepEqual(hiKana('बहुत').map(x => x.level), [2, 2]);
  assert.ok(WEAK.has('है'));
});

test('IPA as WikiPron writes it; nasal vowel with U+0303', () => {
  assert.equal(hiKana('ठीक').map(x => x.ipa).join(''), 'ʈʰiːk');
  assert.equal(hiKana('हैं').map(x => x.ipa).join(''), 'ɦɛ\u0303ː');
});

test('nukta: one-piece and letter + U+093C read the same; ZWJ and ZWNJ are ignored', () => {
  assert.equal(k('\u095B\u0930\u0942\u0930'), 'ザルール');
  assert.equal(k('\u091C\u093C\u0930\u0942\u0930'), 'ザルール');
  assert.equal(k('क\u200Dमल'), 'カマル');
});

test('not Devanagari words: no kana', () => {
  assert.deepEqual(hiKana('Hello'), []);
  assert.deepEqual(hiKana('१२३'), []);
  assert.deepEqual(hiKana('।'), []);
});

test('final a: kept only after a conjunct ending in y r v; dropped otherwise', () => check([
  ['सत्य', 'サティヤ'], ['राज्य', 'ラージャ'], ['अन्य', 'アニャ'], ['पुत्र', 'プトラ'], ['मित्र', 'ミトラ'], ['विश्व', 'ヴィシュワ'],
  ['धर्म', 'ダルム'], ['दोस्त', 'ドースト'], ['बंद', 'バンド'], ['प्राप्त', 'プラープト'],
]));

test('फ is f without the nukta too', () => check([
  ['फिर', 'フィル'], ['फोन', 'フォーン'], ['माफ', 'マーフ'], ['फिल्म', 'フィルム'], ['फल', 'ファル'],
]));
test('फ has no aspiration color', () => assert.equal(hiKana('फल')[0]!.cls, ''));


test('anusvara after a long vowel counts with the vowel for schwa deletion', () => check([
  ['हांफते', 'ハーンフテー'], ['कांपते', 'カーンプテー'], ['झांकते', 'ジャーンクテー'],
]));

test('consonant + y: small ャュョ only after a one-kana イ row', () => check([
  ['क्या', 'キャー'], ['समस्या', 'サマスィヤー'], ['विद्या', 'ヴィディヤー'], ['व्यक्ति', 'ヴィヤクティ'], ['धन्यवाद', 'ダニャヴァード'],
]));

test('wa row only for a व written in a conjunct; a व left by schwa deletion is ヴ', () => check([
  ['स्वर', 'スワル'], ['अपवित्र', 'アプヴィトラ'],
]));

test('n and m alone in an onset are ヌ ム, not ン', () => check([['नृत्य', 'ヌリティヤ'], ['अमृत', 'アムリト']]));

test('visarga, vowel r in the middle, anusvara position', () => check([
  ['दुःख', 'ドゥフク'], ['अतः', 'アタフ'], ['अमृत', 'アムリト'], ['पंडित', 'パンディト'], ['अंग्रेज़ी', 'アングレーズィー'],
]));

test('ड़ is retroflex (rs); the README and kana-hi.md examples', () => {
  assert.equal(hiKana('बड़ा')[1]!.cls, 'rs');
  assert.equal(hiKana('पढ़ना')[0]!.cls, 'rs ka');
  check([['मैं', 'メーン'], ['और', 'オール'], ['सिर', 'スィル'], ['पढ़ना', 'パルナー'], ['मुझे', 'ムジェー'], ['हम', 'ハム'], ['बात', 'バート']]);
});
