// Japanese: the engine bundled in the extension (assets/ja/pronpack_ja.wasm) over the pack's dictionary (assets/ja/ja.bin), and the lines
// drawn from it: kana per word, a line over each high mora (h), the downstep (f), undecided words (u).
import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {initJaSync, jaAnalyzer, jaPieces} from '../lib/ja';
import {jaLines} from '../lib/render';
import {LANGS, langFor} from '../lib/langs';
import {parseVtt} from '../lib/vtt';
import {DEFAULTS, clean} from '../lib/settings';

initJaSync(readFileSync('assets/ja/pronpack_ja.wasm'));
const analyze = jaAnalyzer(readFileSync('assets/ja/ja.bin'));
const lines = (text: string) => {
  Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
  return jaLines(parseVtt(`WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${text}\n`)[0]!, DEFAULTS, analyze);
};
// a line as text: each word `written(kana)` with the kana marked ꜛ where the line goes up (over the line, not the word), ꜜ after the downstep, ~ over an undecided word's
// high moras; the rest as it is
const shown = (text: string) => lines(text).map(div => { let prev = false; return [...div.childNodes].map(n => {
  if (n.nodeName !== 'RUBY') { prev = false; return n.textContent; } // punctuation breaks the line
  const r = n as Element, u = r.className === 'u';
  const kana = [...r.querySelectorAll('rt span')].map(m => {
    const h = m.className.includes('h'), s = (h && !prev ? 'ꜛ' : '') + (h && u ? '~' : '') + m.textContent + (m.className.includes('f') ? 'ꜜ' : '');
    prev = h;
    return s;
  }).join('');
  return `${r.querySelector('.b')!.textContent}(${kana})`;
}).join(''); }).join('\n');

test('箸 橋 端: the three accents of hashi, told apart by the line and the downstep', () => {
  assert.equal(shown('箸が'), '箸(ꜛハꜜシ)が(ガ)'); // atamadaka: high first, down after it
  assert.equal(shown('橋が'), '橋(ハꜛシꜜ)が(ガ)'); // odaka: up, down before the particle
  assert.equal(shown('端が'), '端(ハꜛシ)が(ガ)'); // heiban: up and staying up
});

test('sentences: readings, phrases, punctuation kept', () => {
  assert.equal(shown('東京へ行きました'), '東京(トꜛーキョー)へ(エ)行き(イꜛキ)まし(マꜜシ)た(タ)');
  assert.equal(shown('今日はいい天気ですね'), '今日(ꜛキョꜜー)は(ワ)いい(ꜛイꜜイ)天気(ꜛテꜜンキ)です(デス)ね(ネ)');
  assert.equal(shown('（笑い）ちょっと 待って!'), '（笑い(ワꜛライ)）ちょっと(ꜛチョꜜット) 待っ(ꜛマꜜッ)て(テ)!');
});

test('text the analyzer writes its own way is found again in the line', () => {
  // OK is ＯＫ to the analyzer, 3 is 三: the line keeps its own letters
  assert.equal(shown('OK、3人で'), 'OK(ꜛオꜜーケイ)、3(サꜛンꜜ)人(ニン)で(デ)');
  assert.deepEqual(jaPieces('♪～', analyze('♪～')), ['♪～']);
  assert.deepEqual(jaPieces('', analyze('')), []);
});

test('an undecided word: its rise, dashed, and no downstep', () => {
  // a word NAIST-jdic and UniDic or speech disagree on (tools/ja-marks.py in pronpack)
  const a = analyze('言葉の力'), w = a.words.find(w => w.undecided);
  assert.ok(w, JSON.stringify(a.words));
  const html = lines('言葉の力')[0]!.querySelector('ruby.u')!;
  assert.equal(html.querySelector('.b')!.textContent, w!.surface);
  assert.equal(html.querySelectorAll('rt .f').length, 0);
});

test('registered for a Japanese second subtitle, only with jaAccent on (off by default)', () => {
  const ja = langFor('ja')!;
  assert.equal(ja.code, 'ja');
  assert.ok(LANGS.includes(ja));
  assert.equal(DEFAULTS.jaAccent, false);
  assert.equal(ja.on!(DEFAULTS), false);
  assert.equal(ja.on!(clean({jaAccent: true})), true);
  assert.equal(clean({jaAccent: 'yes'}).jaAccent, false);
});
