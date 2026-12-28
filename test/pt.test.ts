import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ptKana, parsePtData} from '../lib/pt';
import {parseHTML} from 'linkedom';
import {ptLines} from '../lib/render';
import {LANGS, langFor} from '../lib/langs';
import {parseVtt} from '../lib/vtt';
import {DEFAULTS} from '../lib/settings';
import {deKana, parseDeData} from '../lib/de';

// the model (assets/pt-ipa/pt.txt, tools/pt-model.ts); the words below are among its list, said as Wiktionary says them (Brazil)
const dict = parsePtData(readFileSync('assets/pt-ipa/pt.txt', 'utf8'));
const k = (w: string) => ptKana(w, dict).map(x => x.kana).join('');
const stress = (w: string) => ptKana(w, dict).findIndex(x => x.level === 2);

test('Brazilian Portuguese words in the way of research_notes/kana-pt.md', () => {
  const cases: [string, string][] = [
    ['não', 'ナォン'], ['mãe', 'マィン'], ['tarde', 'タルジ'], ['rua', 'フア'], ['carro', 'カフ'], ['trabalho', 'トラバリョ'], ['senhor', 'セニョル'],
    ['obrigado', 'オブリガドゥ'], ['você', 'ヴォセ'], ['também', 'タンベィン'], ['Brasil', 'ブラズィウ'], ['mesmo', 'メズム'], ['sim', 'スィン'],
    ['mundo', 'ムンドゥ'], ['noite', 'ノイチ'], ['casa', 'カザ'], ['Paulo', 'パウル'], ['mais', 'マイス'], ['eu', 'エウ'], ['porta', 'ポルタ'],
    ['falar', 'ファラル'], ['café', 'カフェ'], ['música', 'ムズィカ'], ['órfão', 'オルファォン'], ['quando', 'クアンドゥ'], ['põe', 'ポィン'],
    ['cidade', 'スィダジ'], ['muito', 'ムィントゥ'],
    ['tem', 'テイン'], ['podem', 'ポデイン'], ['porque', 'プルケ'], ['rock', 'ホキ'], ['internet', 'インテルネチ'], ['oh', 'オ'], ['hey', 'ヘイ'], ['okay', 'オケイ'],
    ['bye', 'バイ'], ['fazê-lo', 'ファゼル'], ['filhos', 'フィリョス'], ['sonhos', 'ソニョス'],
  ];
  assert.deepEqual(cases.filter(([w, want]) => k(w) !== want).map(([w, want]) => `${w}: ${k(w)} (want ${want})`), []);
});

test('stress: accent mark, else second to last for a e o (+s) am em ens, else the last; weak words none', () => {
  const at: [string, number][] = [
    ['café', 1], ['falar', 1], ['cidade', 1], ['música', 0], ['órfão', 0], ['tarde', 0], ['Brasil', 1], ['você', 1], ['também', 1], ['mãe', 0], ['não', 0],
    ['obrigado', 2], ['história', 1], ['família', 1], ['água', 0], ['canção', 1], ['alguém', 1], ['falam', 0], ['ruim', 1], ['quando', 0], ['trabalho', 1],
    ['rock', 0], ['internet', 2], ['coincidência', 3], ['suicídio', 2], ['petróleo', 1], ['apto', 0], ['helicóptero', 2], ['magnésio', 2], ['tem', 0],
  ];
  assert.deepEqual(at.filter(([w, want]) => stress(w) !== want).map(([w, want]) => `${w}: ${stress(w)} (want ${want})`), []);
  for (const w of ['o', 'a', 'de', 'que', 'um', 'e', 'me', 'com', 'para', 'porque', 'lo', 'vos']) assert.equal(stress(w), -1, w);
});

test('hyphen: each part by itself, the clitic weak', () => {
  assert.deepEqual(ptKana('diga-me', dict).map(x => x.level), [2, 1, 1]);
  assert.equal(k('diga-me'), 'ジガミ');
  assert.deepEqual(ptKana('fazê-lo', dict).map(x => x.level), [1, 2, 1]);
});

test('capitals; a word that is not in the list is guessed; no model, no kana', () => {
  assert.equal(k('Cidade'), 'スィダジ');
  assert.equal(k('CIDADE'), 'スィダジ');
  assert.equal(k('chocolatinho').length > 0, true);
  assert.deepEqual(ptKana('casa', null), []);
  assert.deepEqual(ptKana('casa'), []);
});

test('German is not changed by the shared model code', () => {
  const de = parseDeData(readFileSync('assets/de-ipa/de.txt', 'utf8'));
  assert.equal(deKana('Vater', de).map(x => x.kana).join(''), 'ファーター');
});

test('nasal vowels get the na class; ptLines drops it when ptNasal is off; IPA; plain [Risos]; no model: null; pt-BR and pt match', () => {
  assert.deepEqual(ptKana('não', dict).map(x => x.cls), ['na']);
  assert.deepEqual(ptKana('casa', dict).map(x => x.cls), ['', '']);
  Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
  const cue = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nNão, mãe! [Risos]\n')[0]!;
  const lines = (s: Partial<typeof DEFAULTS>) => ptLines(cue, {...DEFAULTS, ...s}, dict);
  const html = (s: Partial<typeof DEFAULTS>) => lines(s).map(d => d.innerHTML).join('');
  assert.equal(lines({ptNasal: true}).some(d => d.querySelector('.na')), true);
  assert.equal(lines({ptNasal: false}).some(d => d.querySelector('.na')), false);
  assert.equal(html({kana: 'ipa'}).includes('nɐ̃w̃'), true);
  assert.equal(html({}).includes('[Risos]'), true);
  const pt = LANGS.find(l => l.code === 'pt')!;
  assert.equal(pt.match('pt-BR'), true);
  assert.equal(pt.match('pt'), true);
  assert.equal(pt.match('pl'), false);
  assert.equal(langFor('pt-BR')?.code, 'pt');
  assert.equal(pt.lines(cue, DEFAULTS), null);
});
