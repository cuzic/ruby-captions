import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {ePattern, idKana, parseIdData, WEAK} from '../lib/id';
import {idLines} from '../lib/render';
import {LANGS, langFor} from '../lib/langs';
import {parseVtt} from '../lib/vtt';
import {DEFAULTS, type Settings} from '../lib/settings';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
const data = parseIdData(readFileSync('assets/id/e.txt', 'utf8')); // tools/id-dict.py
const k = (w: string, d = data) => idKana(w, d).map(x => x.kana).join('');
const check = (cases: [string, string][]) =>
  assert.deepEqual(cases.filter(([w, want]) => k(w) !== want).map(([w, want]) => `${w}: ${k(w)} (want ${want})`), []);

test('Indonesian words in katakana', () => check([
  ['saya', 'サヤ'], ['kasih', 'カシ'], ['sampai', 'サンパイ'], ['kalau', 'カラウ'], ['cinta', 'チンタ'], ['jika', 'ジカ'], ['hanya', 'ハニャ'], ['orang', 'オラン'],
  ['syukur', 'シュクル'], ['khusus', 'フスス'], ['tahun', 'タフン'], ['rakyat', 'ラクヤト'], ['sudah', 'スダ'], ['lebih', 'ルビ'], ['tidak', 'ティダッ'], ['untuk', 'ウントゥッ'],
  ['ngapain', 'ンガパイン'], ['tinggal', 'ティンガル'], ['dengan', 'ドゥンガン'], ['bangun', 'バングン'], ['oke', 'オケ'], ['boleh', 'ボレ'], ['oleh', 'オレ'],
  ['terima', 'トゥリマ'], ['seperti', 'スプルティ'], ['sekarang', 'スカラン'], ['mereka', 'ムレカ'], ['kebebasan', 'クベバサン'], ['melewati', 'ムレワティ'],
]));

test('e: the table says e/ɛ, everything else is ə, affixes are ə and the root keeps its own e', () => {
  assert.equal(ePattern('mereka', data), '01');
  assert.equal(ePattern('sekarang', data), '0');
  assert.equal(ePattern('kebebasan', data), '01'); // ke + bebas + an
  assert.equal(ePattern('melewati', data), '01'); // me + lewat + i
  assert.equal(ePattern('menelepon', data), '011'); // in the table itself
  assert.equal(ePattern('dengan', data), '0'); // not in the table: ə
  // before the table has arrived every e reads ə
  assert.equal(k('mereka', null as never), 'ムルカ');
  assert.equal(ePattern('mereka', null), '00');
});

test('affixes (M2): men mem meny pen pem peny before a vowel give the lost consonant back, men/pen before t are not cut', () => {
  const t = (rows: string) => parseIdData(rows);
  assert.equal(ePattern('peneliti', t('teliti\t1')), '01'); // pen + (t)eliti
  assert.equal(ePattern('memetik', t('petik\t1')), '01'); // mem + (p)etik
  assert.equal(ePattern('penyerang', t('serang	1')), '01'); // peny + (s)erang
  assert.equal(ePattern('menteri', t('teri\t1')), '00'); // men + teri is not cut: a word of its own
  assert.equal(ePattern('menteri', t('menteri\t01')), '01');
  assert.equal(ePattern('mengenakan', t('kena\t1')), '01'); // meng + (k)ena + kan
  assert.equal(ePattern('menyerang', t('serang\t1')), '01'); // meny + serang
});

test('real table: roots whose e is ə once affixed (M1), and frequent e words', () => {
  for (const w of 'beri serang letak serah perang dekat tembak tempel lempar desak coret kecap'.split(' ')) assert.equal(ePattern(w, data), '0'.repeat(w.split('e').length - 1), w);
  assert.equal(k('berikan'), 'ブリカン'); assert.equal(k('memberi'), 'ムンブリ'); assert.equal(k('menyerang'), 'ムニュラン'); assert.equal(k('terserah'), 'トゥルスラ');
  assert.equal(k('tertembak'), 'トゥルトゥンバッ'); assert.equal(k('melempar'), 'ムルンパル'); assert.equal(k('dekat'), 'ドゥカト'); assert.equal(k('peneliti'), 'プヌリティ');
  assert.equal(k('memetik'), 'ムムティッ'); assert.equal(k('menteri'), 'ムントゥリ');
  for (const w of 'hei hebat sistem amerika kamera eh'.split(' ')) assert.ok(data.has(w), w); // tools/id-extra.tsv
});

test('tools/id-gold.tsv: every hand-checked word reads as written', () => {
  const gold = readFileSync('tools/id-gold.tsv', 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t') as [string, string]);
  assert.ok(gold.length > 200);
  check(gold);
});

test('doubled consonants: ッ before the second; s-saya skips the part without a vowel', () => {
  check([['takkan', 'タッカン'], ['menunjukkan', 'ムヌンジュッカン'], ['anakku', 'アナック'], ['massa', 'マッサ'], ['s-saya', 'サヤ'], ['anak-anak', 'アナッ アナッ']]);
  assert.deepEqual(idKana('s-', data), []);
});

test('ə is underlined (rs) on its own, a closing consonant is not; function words level 1', () => {
  assert.deepEqual(idKana('mereka', data).map(x => [x.kana, x.cls]), [['ム', 'rs'], ['レ', ''], ['カ', '']]);
  assert.deepEqual(idKana('seperti', data).map(x => [x.kana, x.cls]), [['ス', 'rs'], ['プ', 'rs'], ['ル', ''], ['ティ', '']]);
  assert.deepEqual(idKana('dengan', data).map(x => x.level), [1, 1]);
  assert.deepEqual(idKana('mereka', data).map(x => x.level), [2, 2, 2]);
  assert.ok(WEAK.has('yang'));
});

test('hyphenated reduplication: each part read in turn; case ignored', () => {
  assert.equal(k('anak-anak'), 'アナッ アナッ');
  assert.equal(k('Terima'), 'トゥリマ');
});

test('IPA display', () => {
  assert.equal(idKana('tinggal', data).map(x => x.ipa).join(''), 'tiŋɡal');
  assert.equal(idKana('cinta', data).map(x => x.ipa).join(''), 't͡ʃinta');
});

test('digits and other scripts: no kana', () => {
  assert.deepEqual(idKana('123', data), []);
  assert.deepEqual(idKana('日本', data), []);
});

const cue = (text: string) => parseVtt(`WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\n${text}\n`)[0]!;
test('lines: [tertawa], digits and punctuation stay plain; Latin words get ruby', () => {
  const [div] = idLines(cue('Terima kasih, 3 orang [tertawa]'), {...DEFAULTS} as Settings, data);
  assert.deepEqual([...div!.querySelectorAll('ruby rt')].map(r => r.textContent), ['トゥリマ', 'カシ', 'オラン']);
  assert.ok(div!.textContent!.includes('[tertawa]'));
  assert.ok(div!.textContent!.includes(', 3 '));
  // without the table (not arrived yet) the line still reads
  assert.deepEqual([...idLines(cue('mereka'), {...DEFAULTS} as Settings, null)[0]!.querySelectorAll('rt')].map(r => r.textContent), ['ムルカ']);
});

test('José and other accented words: no ruby, not cut at the accent; idSchwa off drops the underline; s-saya has one ruby', () => {
  const rt = (text: string, o: Partial<Settings> = {}) => [...idLines(cue(text), {...DEFAULTS, ...o} as Settings, data)[0]!.querySelectorAll('ruby rt')].map(r => r.textContent);
  assert.deepEqual(rt('Hola José saya'), ['ホラ', 'サヤ']);
  assert.deepEqual(rt('Café'), []);
  assert.deepEqual(rt('s-saya'), ['サヤ']);
  const n = (o: Partial<Settings>) => idLines(cue('dengan'), {...DEFAULTS, ...o} as Settings, data)[0]!.querySelectorAll('.rs').length;
  assert.equal(n({}), 1);
  assert.equal(n({idSchwa: false}), 0);
});

test('registered for id and id-ID, not for others', () => {
  assert.equal(langFor('id')?.code, 'id');
  assert.equal(langFor('id-ID')?.code, 'id');
  assert.equal(langFor('is'), undefined);
  assert.ok(LANGS.some(l => l.code === 'id'));
});
