// A dictionary read for a subtitle keeps only what the subtitle can look up (lib/wanted.ts). For each language: the same lines, drawn from the whole dictionary
// and from the kept part, must come out the same. The lines are a few real sentences and a seeded sample of the dictionary's own words (rare ones, with
// affixes, capitals ...), because a wrong filter shows on the words nobody wrote a test for.
import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {decodeDict, decodeDictSliced} from '../lib/en-dict';
import {decodeZh, decodeZhSliced} from '../lib/dict/zh-codec';
import {decodeTh, decodeThSliced} from '../lib/dict/th-codec';
import {decodeAr, decodeArSliced} from '../lib/dict/ar-codec';
import {decodeModel, decodeModelSliced} from '../lib/dict/model-codec';
import {decodeNgsl, decodeNgslSliced} from '../lib/dict/ngsl-codec';
import {arLines, deLines, frLines, kanaLines, ptLines, thLines, zhLines} from '../lib/render';
import {DEFAULTS, type Settings} from '../lib/settings';
import {parseVtt} from '../lib/vtt';
import {arWanted, enWanted, lettersWanted, thWanted, zhWanted} from '../lib/wanted';
import type {ZhData} from '../lib/zh';
import {OVERRIDES} from 'en-kana';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
const file = (p: string) => new Uint8Array(readFileSync(p));
const cue = (lines: string[]) => parseVtt(`WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${lines.join('\n')}\n`)[0]!;
let seed = 12345;
const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed % n; };
const sample = <T>(a: T[], n: number) => Array.from({length: n}, () => a[rnd(a.length)]!);
const chunk = (a: string[], n: number, sep = ' ') => Array.from({length: Math.ceil(a.length / n)}, (_, i) => a.slice(i * n, i * n + n).join(sep));
const html = (divs: HTMLDivElement[]) => divs.map(d => d.innerHTML).join('\n');
const s: Settings = {...DEFAULTS, skip: 1000, link: true};
const T = 900_000;

test('English and NGSL', async () => {
  const lines = [...chunk(sample([...decodeDict(file('assets/en/en.bin')).keys()], 900), 7), "I'm going to the station.", "Where are you? Don’t say that, o'clock", 'hanger wanted twenty button tree'];
  const full = decodeDict(file('assets/en/en.bin'));
  for (const [w, a] of Object.entries(OVERRIDES)) full.set(w, a.split(' '));
  const want = enWanted(lines), kept = new Map<string, string[]>();
  await decodeDictSliced(file('assets/en/en.bin'), kept, 1000, undefined, want);
  for (const [w, a] of Object.entries(OVERRIDES)) kept.set(w, a.split(' '));
  const ranksFull = decodeNgsl(file('assets/ngsl/ngsl.bin')), ranksKept = await decodeNgslSliced(file('assets/ngsl/ngsl.bin'), 1000, undefined, want);
  assert.ok(kept.size < full.size / 10, `kept ${kept.size} of ${full.size}`);
  for (const accent of ['us', 'uk'] as const) for (const casualT of [true, false])
    for (const l of lines) assert.equal(html(kanaLines(cue([l]), {...s, enAccent: accent, enCasualT: casualT}, {dict: kept, ranks: ranksKept})), html(kanaLines(cue([l]), {...s, enAccent: accent, enCasualT: casualT}, {dict: full, ranks: ranksFull})), l);
}, T);

const model = (lang: 'de' | 'fr' | 'pt', real: string[], draw: typeof deLines, much: boolean) => async () => {
  const bin = file(`assets/${lang}-ipa/${lang}.bin`), full = decodeModel(bin);
  const words = sample([...full.ex.keys()], 600), caps = words.map(w => w[0]!.toUpperCase() + w.slice(1));
  const lines = [...real, ...chunk([...words, ...caps, ...words.map(w => w.toUpperCase())], 7)];
  const kept = await decodeModelSliced(bin, 1000, undefined, lettersWanted(lines));
  assert.ok(much ? kept.ex.size < full.ex.size / 4 : kept.ex.size <= full.ex.size, `kept ${kept.ex.size} of ${full.ex.size}`); // French and Portuguese have a few exceptions only
  for (const l of lines) assert.equal(html(draw(cue([l]), s, kept)), html(draw(cue([l]), s, full)), l);
};
test('German', model('de', ['Ich verstehe das Mädchen nicht. [Lachen]', 'Straße Übersetzung Käse Hochzeit'], deLines as never, true), T);
test('French', model('fr', ["L'homme, c'est bon. [Rires]", 'Qu’est-ce que tu fais? Aujourd’hui peut-être'], frLines as never, false), T);
test('Portuguese', model('pt', ['Não, mãe! Obrigado. [Risos]', "d'água sua-vez coração"], ptLines as never, false), T);

test('Chinese', async () => {
  const bin = file('assets/cedict/zh.bin'), full = decodeZh(bin);
  const words = [...full.words.keys()].filter(w => /^\p{Script=Han}+$/u.test(w));
  const lines = ['[笑声]我们不是朋友', '我不知道你要去哪里，一起来吧', ...chunk(sample(words, 1500), 3, '')];
  const kept: ZhData = {words: new Map(), ranked: 0, max: 1};
  await decodeZhSliced(bin, kept, 1000, undefined, zhWanted(lines));
  assert.ok(kept.words.size < full.words.size / 4, `kept ${kept.words.size} of ${full.words.size}`);
  assert.equal(kept.ranked, full.ranked);
  assert.ok(full.max <= 14, 'zhWanted keeps substrings up to 14');
  for (const l of lines) for (const zhRuby of ['pinyin', 'kana'] as const) assert.equal(html(zhLines(cue([l]), {...s, zhRuby}, kept)), html(zhLines(cue([l]), {...s, zhRuby}, full)), l);
}, T);

test('Thai', async () => {
  const bin = file('assets/th/th.bin'), full = decodeTh(bin);
  const words = [...full.words].filter(w => /^[\u0E01-\u0E4E]+$/.test(w));
  const lines = ['เธอ ขอบคุณครับ [หัวเราะ] OK', ...chunk(sample(words, 1500), 3, ''), ...chunk(sample(words, 600), 2, ' ')];
  const kept = await decodeThSliced(bin, 1000, undefined, thWanted(lines));
  assert.ok(kept.words.size < full.words.size / 4, `kept ${kept.words.size} of ${full.words.size}`);
  for (const l of lines) assert.equal(html(thLines(cue([l]), s, kept)), html(thLines(cue([l]), s, full)), l);
}, T);

test('Arabic', async () => {
  const bin = file('assets/ar/ar.bin'), full = decodeAr(bin);
  const keys = [...full.ex.keys()], pick = sample(keys, 900);
  const words = pick.flatMap(w => [w, 'و' + w, 'ال' + w, 'بال' + w, w + 'ها', 'ل' + w + 'ك', w.replace(/ا/g, 'أ'), w.replace(/ي/g, 'ى'), w + 'َ', w + 'ً']);
  const lines = ['شكراً يا صديقي [ضحك] Hello', ...chunk(words, 6)];
  const kept = await decodeArSliced(bin, 1000, undefined, arWanted(lines));
  assert.ok(kept.ex.size < full.ex.size / 4, `kept ${kept.ex.size} of ${full.ex.size}`);
  for (const l of lines) assert.equal(html(arLines(cue([l]), s, kept)), html(arLines(cue([l]), s, full)), l);
}, T);
