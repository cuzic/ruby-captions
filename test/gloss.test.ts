// Meanings under hard words (English, Korean, Chinese): the lemmas a word may be, the level filter, the packs' rows, and on screen with and without kana
// (and Korean hanja).
import {test, vi} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {parseHTML} from 'linkedom';
import {parseCmudict} from 'en-kana';
import * as Kana from '../lib/kana';
import {enLemmas, glossOf, koLemmas, parseGloss} from '../lib/gloss';

const enGloss = (w: string, d: ReturnType<typeof parseGloss>, upTo: number) => glossOf(w, d, upTo, 'en')?.gloss ?? null;
import {PACKS} from '../lib/packs/catalog';
import {fileKey, toB64} from '../lib/packs/store';
import {cueLines, kanaLines, koLines, zhLines} from '../lib/render';
import {parseZhData} from '../lib/zh';
import {DEFAULTS, type Settings} from '../lib/settings';
import {parseVtt} from '../lib/vtt';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
const P = PACKS['gloss-en-ja']!;
const text = gunzipSync(readFileSync(P.dir + P.files[0]!.name)).toString();

test('lemmas: the word, then its -s -ed -ing -er -est and -\'s forms', () => {
  for (const [w, l] of [['Tragedies', 'tragedy'], ['muttered', 'mutter'], ['stopped', 'stop'], ['saluting', 'salute'], ['inmate\'s', 'inmate'],
    ['wept', 'wept'], ['vilest', 'vile'], ['bossier', 'bossy'], ['grudges', 'grudge']] as const)
    assert.ok(enLemmas(w).includes(l), `${w} -> ${l}: ${enLemmas(w)}`);
  assert.equal(enLemmas('dump')[0], 'dump');
  assert.ok(!enLemmas('boss').includes('bos'), 'ss is not a plural');
});

test('the pack: every row a lemma, a CEFR-J level and senses', () => {
  const d = parseGloss(text);
  assert.equal(d.size, text.trim().split('\n').length);
  for (const [w, e] of d) {
    assert.match(w, /^[a-z][a-z' -]*$/);
    assert.ok(e.level >= 0 && e.level <= 6 && e.senses.length && e.senses.every(s => /^[nvaibpcx]$/.test(s.pos) && s.gloss && !/[()（）〈〉…【】;\t]/.test(s.gloss.replace(/\([^()]+\)$/, ''))), w);
  }
  assert.ok(d.size >= 15000, `${d.size} words`);
  assert.equal(d.get('tragedy')?.level, 3); // B1
  assert.equal(d.get('subpoena')?.level, 0); // not in the lists: rare
  assert.equal(d.get('sue')?.senses[0]?.gloss, '告訴する', 'ejdict\'s 〈人〉を cut');
  assert.equal(d.get('guy')?.senses[0]?.gloss, '男', 'the spoken sense first');
  assert.equal(d.get('went')?.senses[0]?.gloss, '行く', 'an irregular form takes its lemma\'s senses');
  assert.ok(!d.has('michael') && !d.has('sarah'), 'no names');
});

test('only words harder than what the viewer knows; the note in brackets left for later', () => {
  const d = parseGloss('tragedy\t3\tn:悲劇\ndump\t3\tv:捨てる;v:振る(恋人を)\nsubpoena\t0\tn:召喚状\nsteed\t6\tn:馬(乗用の)\n');
  assert.equal(enGloss('tragedies', d, 2), '悲劇');
  assert.equal(enGloss('tragedy', d, 3), null);
  assert.equal(enGloss('Subpoena', d, 4), '召喚状');
  assert.equal(enGloss('steed', d, 4), '馬');
  assert.equal(enGloss('dumped', d, 2), '捨てる');
  assert.equal(enGloss('zork', d, 0), null);
});

let stored: Record<string, unknown> = {};
vi.stubGlobal('chrome', {storage: {local: {get: async (ks: string[]) => Object.fromEntries(ks.filter(k => k in stored).map(k => [k, stored[k]]))}}});
const cue = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nWhat a tragedy, they muttered.\n')[0]!;
const s = (over: Partial<Settings>): Settings => ({...DEFAULTS, second: {lang: 'en', cc: false}, gloss: true, glossLevel: {en: 'b1'}, skip: 0, ...over});
// [word, meaning] of each column; the word keeps its kana ruby
const glosses = (divs: HTMLDivElement[]) => [...divs[0]!.querySelectorAll('.sw')].map(r => [r.firstChild!.firstChild!.textContent, r.lastChild!.textContent]);

test('on screen: under the word, with its kana or without; nothing without the pack or the setting', async () => {
  const dict = parseCmudict('what W AH1 T\na AH0\ntragedy T R AE1 JH AH0 D IY0\nthey DH EY1\nmuttered M AH1 T ER0 D\n');
  const withKana = (st: Settings) => kanaLines(cue, st, {dict, ranks: null});
  await Kana.ensureGloss(() => {}, 'en', [cue]);
  assert.equal(Kana.gloss, null);
  assert.deepEqual(glosses(withKana(s({}))), []);
  stored = {packs: {[P.id]: {status: 'ready', rev: P.rev}}, [fileKey(P.id, P.files[0]!.name)]: toB64(readFileSync(P.dir + P.files[0]!.name))};
  let loads = 0;
  await Kana.ensureGloss(() => loads++, 'en', [cue]); // another cue array: read again
  assert.equal(loads, 1);
  const got = Kana.gloss as {d: Map<string, unknown>} | null; // the assert above narrowed it
  assert.ok(got?.d.has('tragedy') && got.d.has('mutter') && !got.d.has('dump'), 'only the lemmas the subtitle can be');
  assert.deepEqual(glosses(withKana(s({}))), [['tragedy', '悲劇'], ['muttered', 'つぶやく']]);
  assert.ok(withKana(s({}))[0]!.querySelector('.sw > ruby > rt')!.textContent, 'the kana stays over the word');
  assert.deepEqual(glosses(withKana(s({glossLevel: {en: 'b2', ko: 'a2'}}))), [['muttered', 'つぶやく']]); // tragedy is B1
  assert.deepEqual(glosses(withKana(s({gloss: false}))), []);
  const plain = cueLines(cue, s({}), null);
  assert.deepEqual([...plain[0]!.querySelectorAll('.sw')].map(r => [r.firstChild!.textContent, r.lastChild!.textContent]), [['tragedy', '悲劇'], ['muttered', 'つぶやく']]);
  assert.equal(plain[0]!.textContent, 'What a tragedy悲劇, they mutteredつぶやく.');
});

test('Korean lemmas: the noun before its particles, the verb or adjective of a form', () => {
  for (const [w, l] of [['사람들이', '사람'], ['학교에서', '학교'], ['했어요', '하다'], ['사랑해요', '사랑하다'], ['먹었어', '먹다'], ['갔다', '가다'],
    ['봐', '보다'], ['써요', '쓰다'], ['몰라', '모르다'], ['도와줘', '돕다'], ['추운', '춥다'], ['들었어', '듣다'], ['아는', '알다'], ['가셨어요', '가다'], ['연다니', '열다'], ['풀긴', '풀다']] as const)
    assert.ok(koLemmas(w).includes(l), `${w} -> ${l}: ${koLemmas(w)}`);
  assert.ok(!koLemmas('주역이').includes('주다'), 'what follows 주 is no ending');
  assert.ok(!koLemmas('꽉').includes('꼬다'), 'a contraction (꼬 + 았 → 꽈) ends the syllable');
  assert.ok(!koLemmas('베시').includes('베다') && koLemmas('베시고').includes('베다'), '시 ends no verb form: a name (베시)');
  for (const w of ['폐하', '폐하께서']) assert.ok(!koLemmas(w).includes('폐하다'), `${w}: 께 follows a verb only as -ㄹ께, a stem in 하 is no word alone`);
  assert.ok(koLemmas('할께').includes('하다'));
  assert.ok(koLemmas('사람들이').indexOf('사람들') < koLemmas('사람들이').indexOf('사람'), 'the longest first');
});

test('a Korean form is read as a verb before a noun (가는: 가다, not 가 "edge"), as a whole word before a part (사기, not 사다 + 기)', () => {
  const d = parseGloss('가\t5\tn:端\n가다\t1\tv:行く\n주역\t6\tn:主役\n사기\t3\tn:詐欺\n사다\t1\tv:買う\n');
  assert.equal(glossOf('사기', d, 2, 'ko')?.gloss ?? null, '詐欺');
  assert.equal(glossOf('가는', d, 2, 'ko')?.gloss ?? null, null);
  assert.equal(glossOf('주역이', d, 4, 'ko')?.gloss ?? null, '主役');
});

const KP = PACKS['gloss-ko-ja']!, koText = gunzipSync(readFileSync(KP.dir + KP.files[0]!.name)).toString();
test('the Korean pack: krdict headwords, levels from its own, Japanese meanings', () => {
  const d = parseGloss(koText);
  assert.ok(d.size > 40_000, `${d.size} words`);
  for (const [w, e] of d) {
    assert.match(w, /^[가-힣]+$/);
    assert.ok(e.level >= 0 && e.level <= 6 && e.senses.length && e.senses.every(s => /^[nvabix]$/.test(s.pos) && s.gloss && !/[【】;\t]/.test(s.gloss)), w);
  }
  assert.equal(d.get('학교')?.level, 1); // 초급, frequent: A1
  assert.equal(d.get('사랑하다')?.level, d.get('사랑')?.level, 'a 하다 verb krdict gives no level: its noun\'s');
  assert.equal(d.get('사기')?.senses[0]?.gloss, '詐欺');
  assert.ok(d.get('사과')?.senses.some(x => [x.gloss, ...x.cands].includes('りんご')), 'kana for a kanji outside the jōyō list (林檎; the gloss: リンゴ, as subtitles say)');
  assert.equal(d.get('차')?.senses[0]?.gloss, '車', 'the sense subtitles say most first (tools/gloss-prior.ts)');
});

test('Korean on screen: under the word with its kana, under its hanja, and with no kana', async () => {
  const ko = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n학교에서 만나자\n- 사기 당했어?\n')[0]!;
  stored = {packs: {[KP.id]: {status: 'ready', rev: KP.rev}}, [fileKey(KP.id, KP.files[0]!.name)]: toB64(readFileSync(KP.dir + KP.files[0]!.name))};
  await Kana.ensureGloss(() => {}, 'ko', [ko]);
  const st = (over: Partial<Settings>) => s({second: {lang: 'ko', cc: false}, glossLevel: {ko: 'a2'}, ...over}); // a viewer who knows A1
  const cols = (divs: HTMLDivElement[]) => divs.flatMap(d => [...d.querySelectorAll('.sw')].map(r => [r.firstChild!.firstChild!.textContent, r.lastChild!.textContent]));
  assert.deepEqual(cols(koLines(ko, st({}))), [['사기', '詐欺'], ['당했어', '遭う']]);
  assert.match(koLines(ko, st({}))[1]!.querySelector('.sw > ruby > rt')!.textContent!, /^サギ$/, 'the kana stays over the word');
  assert.deepEqual(cols(koLines(ko, st({glossLevel: {ko: 'b2'}}))), [['당했어', '遭う']]); // 사기 B1, 당하다 B2
  assert.deepEqual(cols(koLines(ko, st({glossLevel: {ko: 'c1'}}))), []);
  const hanja = {d: {glyph: new Map()} as never, at: new WeakMap([[ko, {lines: [[], [, , {ch: '詐'}, {ch: '欺'}, , {ch: '當'}]]} as never]])};
  const withHanja = koLines(ko, st({}), hanja);
  assert.equal(withHanja[1]!.querySelector('.sw')!.textContent, '詐欺サギ詐欺', 'the hanja word gets its meaning too');
  assert.equal(cueLines(ko, st({kana: 'off'}), null)[1]!.textContent, '- 사기詐欺 당했어遭う?');
  Kana.ensureGloss(() => {}, 'ko', []);
});

const ZP = PACKS['gloss-zh-ja']!, zhText = gunzipSync(readFileSync(ZP.dir + ZP.files[0]!.name)).toString();
test('the Chinese pack: CC-CEDICT words in both scripts, levels by frequency, Japanese by the dictionaries\' English', () => {
  const d = parseGloss(zhText);
  assert.ok(d.size > 15_000, `${d.size} rows`);
  for (const [w, e] of d) assert.ok(/^\p{Script=Han}+$/u.test(w) && e.level >= 0 && e.level <= 4 && e.senses.length && e.senses.every(s => /^[vx]$/.test(s.pos) && s.gloss), w);
  assert.equal(d.get('医院')?.senses[0]?.gloss, '病院', 'by English: hospital');
  assert.equal(d.get('汽车')?.senses[0]?.gloss, '自動車', 'not the Japanese 汽車 (a steam train)');
  assert.deepEqual(d.get('汽車'), d.get('汽车'), 'the traditional form too');
  assert.equal(d.get('学生')?.senses[0]?.gloss, '学生', 'the same word');
  assert.equal(d.get('去')?.senses[0]?.gloss, '行く', 'not the humble 参る');
});

test('Chinese on screen: under the word, its pinyin over it', async () => {
  const zh = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n我们坐汽车去吧\n')[0]!;
  stored = {packs: {[ZP.id]: {status: 'ready', rev: ZP.rev}}, [fileKey(ZP.id, ZP.files[0]!.name)]: toB64(readFileSync(ZP.dir + ZP.files[0]!.name))};
  await Kana.ensureGloss(() => {}, 'zh', [zh]);
  const data = parseZhData(readFileSync('assets/cedict/zh.txt', 'utf8'));
  const st = (over: Partial<Settings>) => s({second: {lang: 'zh', cc: false}, glossLevel: {zh: 'a2'}, ...over}); // a viewer who knows A1
  const cols = (divs: HTMLDivElement[]) => divs.flatMap(d => [...d.querySelectorAll('.sw')].map(r => [r.firstChild!.firstChild!.textContent, r.lastChild!.textContent]));
  assert.deepEqual(cols(zhLines(zh, st({}), data)), [['汽车', '自動車']]); // 汽车 is A2 by its frequency, the rest A1
  assert.ok(zhLines(zh, st({}), data)[0]!.querySelector('.sw > ruby > rt')!.textContent, 'the pinyin stays over the word');
  assert.deepEqual(cols(zhLines(zh, st({glossLevel: {zh: 'b2'}}), data)), []);
  Kana.ensureGloss(() => {}, 'zh', []);
});
