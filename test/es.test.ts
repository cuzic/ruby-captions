import {test} from 'vitest';
import assert from 'node:assert/strict';
import {esKana, WEAK} from '../lib/es';

const k = (w: string, spain = false) => esKana(w, spain).map(x => x.kana).join('');
const check = (cases: [string, string][], spain = false) =>
  assert.deepEqual(cases.filter(([w, want]) => k(w, spain) !== want).map(([w, want]) => `${w}: ${k(w, spain)} (want ${want})`), []);

test('Spanish words in katakana (Latin America)', () => check([
  ['gracias', 'グラシアス'], ['hola', 'オラ'], ['perro', 'ペロ'], ['pero', 'ペロ'], ['vino', 'ビノ'], ['llamar', 'ヤマル'], ['yo', 'ヨ'],
  ['calle', 'カイェ'], ['cerveza', 'セルベサ'], ['corazón', 'コラソン'], ['jamón', 'ハモン'], ['gente', 'ヘンテ'], ['guitarra', 'ギタラ'],
  ['pingüino', 'ピングイノ'], ['niño', 'ニニョ'], ['chico', 'チコ'], ['hombre', 'オンブレ'], ['queso', 'ケソ'], ['México', 'メヒコ'],
  ['ciudad', 'シウダド'], ['Madrid', 'マドリド'], ['español', 'エスパニョル'], ['bueno', 'ブエノ'], ['tiempo', 'ティエンポ'], ['rey', 'レイ'],
  ['hoy', 'オイ'], ['guerra', 'ゲラ'], ['qué', 'ケ'], ['zapato', 'サパト'], ['Argentina', 'アルヘンティナ'], ['señor', 'セニョル'],
  ['examen', 'エクサメン'], ['extraño', 'エクストラニョ'], ['país', 'パイス'], ['cuando', 'クアンド'], ['hijo', 'イホ'], ['muchas', 'ムチャス'],
  ['Enrique', 'エンリケ'], ['escena', 'エセナ'], ['teléfono', 'テレフォノ'],
  ['texto', 'テクスト'], ['Texas', 'テハス'], ['Xavier', 'ハビエル'], ['ÁRBOL', 'アルボル'], ['ahí', 'アイ'], ['leído', 'レイド'], ['hielo', 'イェロ'],
]));

test('Spain: z, ce and ci as θ (the same kana, the th class)', () => {
  check([['cerveza', 'セルベサ'], ['gracias', 'グラシアス'], ['corazón', 'コラソン']], true);
  assert.deepEqual(esKana('cerveza', true).map(x => x.cls), ['th', '', 'th']);
  assert.deepEqual(esKana('cerveza', false).map(x => x.cls), ['', '', '']);
});

test('stress: the accent, else vowel/n/s: next to last, else last', () => {
  const at = (w: string) => esKana(w).findIndex(x => x.level === 2);
  assert.equal(at('hablar'), 1);
  assert.equal(at('casa'), 0);
  assert.equal(at('canción'), 1);
  assert.equal(at('teléfono'), 1);
  assert.equal(at('árbol'), 0);
  assert.equal(at('examen'), 1);
  assert.equal(at('país'), 1); // í breaks the diphthong
  assert.equal(at('gracias'), 0); // ia is one syllable
  assert.equal(at('Madrid'), 1);
  assert.equal(at('rey'), 0);
  assert.equal(at('no'), 0); // no is strong
  assert.equal(at('qué'), 0);
  assert.equal(at('Él'), 0);
  assert.equal(at('ÁRBOL'), 0);
  assert.equal(at('leído'), 1); // í: le-í-do
  assert.deepEqual(esKana('rápidamente').map(x => x.level), [2, 1, 1, 2, 1]); // rá and men
});

test('weak function words: level 1 throughout', () => {
  for (const w of ['el', 'de', 'que', 'para', 'con', 'y', 'sobre']) assert.ok(WEAK.has(w) && esKana(w).every(x => x.level === 1), w);
  assert.ok(esKana('él').some(x => x.level === 2));
});

test('trilled r: rr, initial r, after n l s; off with esTrill=false', () => {
  const rr = (w: string, trill = true) => esKana(w, false, {trill}).map(x => x.cls === 'rr');
  assert.deepEqual(rr('perro'), [false, true]);
  assert.deepEqual(rr('pero'), [false, false]);
  assert.deepEqual(rr('río'), [true, false]);
  assert.deepEqual(rr('Enrique'), [false, true, false]);
  assert.deepEqual(rr('perro', false), [false, false]);
});

test('words Spanish spelling cannot say give no kana', () => assert.deepEqual(esKana('façade', false), []));
