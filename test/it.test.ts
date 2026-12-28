import {test} from 'vitest';
import assert from 'node:assert/strict';
import {itKana, WEAK} from '../lib/it';

const k = (w: string, voiced = true) => itKana(w, {voiced}).map(x => x.kana).join('');
const check = (cases: [string, string][], voiced = true) =>
  assert.deepEqual(cases.filter(([w, want]) => k(w, voiced) !== want).map(([w, want]) => `${w}: ${k(w, voiced)} (want ${want})`), []);
const at = (w: string) => itKana(w).findIndex(x => x.level === 2);

test('Italian words in katakana', () => check([
  ['ciao', 'チャオ'], ['grazie', 'グラッツィエ'], ['prego', 'プレゴ'], ['buongiorno', 'ブオンジョルノ'], ['ragazzo', 'ラガッツォ'], ['pizza', 'ピッツァ'],
  ['figlio', 'フィッリョ'], ['gnocchi', 'ニョッキ'], ['scena', 'シェナ'], ['chiesa', 'キエザ'], ['perché', 'ペルケ'], ['città', 'チッタ'],
  ['macchina', 'マッキナ'], ['parlano', 'パルラノ'], ['famiglia', 'ファミッリャ'], ['giorno', 'ジョルノ'], ['acqua', 'アックア'], ['cosa', 'コザ'],
  ['notte', 'ノッテ'], ['terra', 'テッラ'], ['anno', 'アンノ'], ['mamma', 'マンマ'], ['bella', 'ベッラ'], ['pesce', 'ペッシェ'], ['sciare', 'シャレ'],
  ['quando', 'クアンド'], ['guerra', 'グエッラ'], ['scuola', 'スクオラ'], ['zero', 'ゼロ'], ['zio', 'ツィオ'], ['mezzo', 'メッゾ'], ['vino', 'ヴィノ'],
  ['hanno', 'アンノ'], ['che', 'ケ'], ['ghiaccio', 'ギアッチョ'], ['gli', 'リ'], ['sbagliato', 'ズバッリャト'], ['causa', 'カウザ'], ['mai', 'マイ'],
  ["l'amico", 'ラミコ'], ['CIAO', 'チャオ'],
]));

test('s between vowels: ザ行 by default, サ行 with itVoiced off; before a voiced consonant always ザ行', () => {
  check([['casa', 'カサ'], ['rosa', 'ロサ'], ['sbaglio', 'ズバッリョ'], ['sera', 'セラ']], false);
  check([['casa', 'カザ'], ['sera', 'セラ'], ['spesso', 'スペッソ']]);
});

test('double consonants: ッ, except nn and mm (ン)', () => check([['otto', 'オット'], ['cappello', 'カッペッロ'], ['faccia', 'ファッチャ'], ['maggio', 'マッジョ'], ['sette', 'セッテ']]));

test('stress: the accent, else the next to last syllable', () => {
  assert.equal(at('parlare'), 1);
  assert.equal(at('casa'), 0);
  assert.equal(at('città'), 1);
  assert.equal(at('perché'), 1);
  assert.equal(at('ciao'), 0);
  assert.equal(at('famiglia'), 1);
  assert.equal(at('farmacia'), 2); // the i of -cia is said
  assert.equal(at('amici'), 1);
  assert.equal(at('buongiorno'), 1);
  assert.equal(at("l'amico"), 1);
});

test('stress on the third syllable from the end: a few words, -ano/-ono, -ico, -bile', () => {
  for (const [w, i] of [['macchina', 0], ['telefono', 1], ['subito', 0], ['musica', 0], ['essere', 0], ['prendere', 0], ['credere', 0], ['parlano', 0], ['tecnica', 0],
    ['possibile', 1], ['vorrei', 1], ['amica', 1], ['italiano', 2], ['Milano', 1], ['Parlano', 0],
    ['mangiano', 0], ['sbagliano', 0], ['cambiano', 0], ['potrebbero', 1], ['fossero', 0], ['sciopero', 0], ['magia', 1], ['materia', 1], ['psicologo', 1], ['dialogo', 0]] as const) assert.equal(at(w), i, w);
});

test('weak function words: level 1 throughout', () => {
  for (const w of ['il', 'di', 'che', 'non', 'della', 'per']) assert.ok(WEAK.has(w) && itKana(w).every(x => x.level === 1), w);
  assert.ok(itKana('sono').some(x => x.level === 2));
});

test('words Italian spelling cannot say give no kana', () => assert.deepEqual(itKana('façade'), []));

test('hiatus (zio, mio): two syllables, the first stressed', () => {
  assert.deepEqual(itKana('zio').map(x => [x.kana, x.level]), [['ツィ', 2], ['オ', 1]]);
  assert.deepEqual(itKana('mio').map(x => [x.kana, x.level]), [['ミ', 2], ['オ', 1]]);
});
