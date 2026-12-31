// Picking the sense of a meaning (lib/gloss.ts pickSense) from the title's other subtitles: the Japanese one at the same time first.
import {test, vi} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {parseHTML} from 'linkedom';
import * as Kana from '../lib/kana';
import {glossOf, headOf, jaAround, jaCands, parseGloss, pickSense, senseRow, titleSenses} from '../lib/gloss';
import {PACKS} from '../lib/packs/catalog';
import {fileKey, toB64} from '../lib/packs/store';
import {cueLines} from '../lib/render';
import {DEFAULTS, type Settings} from '../lib/settings';
import {parseVtt} from '../lib/vtt';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});

test('Japanese subtitle: the words to look for are the stems, not one kana, not a one-kanji stem', () => {
  assert.deepEqual(jaCands('食べる'), ['食べ']);
  assert.deepEqual(jaCands('美しい'), ['美し']);
  assert.deepEqual(jaCands('告訴する'), ['告訴']);
  assert.deepEqual(jaCands('親切な'), ['親切']);
  assert.deepEqual(jaCands('高い'), ['高い'], '高 is in 高校');
  assert.deepEqual(jaCands('書く'), ['書く', '書き', '書い']);
  assert.deepEqual(jaCands('振る(恋人を)'), ['振る', '振り', '振っ']);
  assert.deepEqual(jaCands('男'), ['男']);
  assert.deepEqual(jaCands('頭髪の生え際'), ['頭髪の生え際', '生え際'], 'the lines say 生え際');
  assert.deepEqual([...jaCands('ね'), ...jaCands('して')], [], 'kana found in every other line');
  assert.equal(senseRow('n', 'ホステス', ['ホステス', '女主人']), 'n:ホステス|女主人', 'the gloss is looked for without being a cand');
});

const d = parseGloss('charge\t3\tn:料金|請求;n:非難|告発|告訴\nfire\t3\tn:火|炎;v:解雇する|解雇|クビ;v:発砲する\ntragedy\t3\tn:悲劇\n');
const e = d.get('charge')!;
test('Japanese subtitle: the one sense whose word is in the line, else in the lines around, else none', () => {
  assert.equal(pickSense(e, '料金は払った', ''), 0);
  assert.equal(pickSense(e, '彼を告訴する', ''), 1);
  assert.equal(pickSense(e, 'それは何だ', '前の行で告発された それは何だ'), 1, 'cut into the line before');
  assert.equal(pickSense(e, '料金を告訴', '告訴'), -1, 'two senses: none');
  assert.equal(pickSense(e, '何だ', '何だ'), -1);
  assert.equal(pickSense(d.get('tragedy')!, 'ひどい悲劇だ', ''), 0, 'a one-sense word is confirmed too');
});

test('Japanese subtitle: the cues that overlap a cue are near, with the one before and after (within 3 s) wide', () => {
  const [a, b] = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHe was fired\n\n00:00:05.000 --> 00:00:06.000\nWhat a tragedy\n');
  const ja = parseVtt('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n前\n\n00:00:01.500 --> 00:00:02.500\nクビになった\n\n00:00:02.500 --> 00:00:04.000\n本当に\n\n00:00:07.000 --> 00:00:08.000\n悲劇だ\n\n00:00:20.000 --> 00:00:21.000\n別の場面\n');
  const at = jaAround([a!, b!], ja);
  assert.deepEqual(at.get(a!), {near: 'クビになった 本当に', wide: '前 クビになった 本当に'}, '悲劇だ is 4 s after');
  assert.deepEqual(at.get(b!), {near: '', wide: '本当に 悲劇だ'});
  assert.deepEqual(glossOf('fired', d, 2, 'en', at.get(a!)), {gloss: '解雇する', sure: true});
  assert.deepEqual(glossOf('tragedy', d, 2, 'en', at.get(b!)), {gloss: '悲劇', sure: true});
  assert.deepEqual(glossOf('fire', d, 2, 'en', {near: '', wide: ''}), {gloss: '火', sure: false}, 'not picked: the first, unsure');
  assert.deepEqual(glossOf('tragedy', d, 2, 'en', {near: '', wide: ''}), {gloss: '悲劇', sure: true}, 'not picked, but two senses at most: sure');
  assert.deepEqual(glossOf('fire', d, 2, 'en'), {gloss: '火', sure: true}, 'no Japanese subtitle: as before');
});

test('Japanese subtitle: a line that says another form\'s sense, not the head\'s, gives that form', () => {
  const k = parseGloss('분해\t5\tn:分解\n분하다\t5\ta:悔しい\n');
  assert.deepEqual(glossOf('분해', k, 2, 'ko', {near: '悔しいの？', wide: ''}), {gloss: '悔しい', sure: true});
  assert.deepEqual(glossOf('분해', k, 2, 'ko', {near: '何だ', wide: '悔しい'}), {gloss: '分解', sure: true}, 'near only (one sense: sure)');
});

test('Japanese subtitle: the packs have each sense\'s words', () => {
  const rows = (id: string) => { const P = PACKS[id]!; return parseGloss(gunzipSync(readFileSync(P.dir + P.files[0]!.name)).toString()); };
  const en = rows('gloss-en-ja'), ko = rows('gloss-ko-ja'), zh = rows('gloss-zh-ja');
  assert.ok(en.get('charge')!.senses.some(s => s.gloss === '料金' || s.cands.includes('料金')), 'ejdict: the other translations of the sense');
  assert.ok(ko.get('눈')!.senses[0]!.cands.includes('眼'), 'krdict: every Japanese equivalent');
  assert.ok(zh.get('东西')!.senses.some(s => s.cands.includes('モノ')), 'JMdict: the word\'s katakana');
  for (const p of [en, ko, zh]) for (const [, x] of p) for (const s of x.senses) assert.ok(s.cands.every(c => c && !/[;|\t]/.test(c)), s.gloss);
});

const vtt = (...ls: string[]) => parseVtt('WEBVTT\n\n' + ls.map((l, i) => `00:00:${String(i * 10).padStart(2, '0')}.000 --> 00:00:${String(i * 10 + 5).padStart(2, '0')}.000\n${l}\n`).join('\n'));
test('whole title: the sense its Japanese subtitle picks most, for the lines it picks none in', () => {
  const en = vtt('They fired him.', 'Fired again!', 'She got fired.', 'Fire!', 'What a fire.');
  const ja = vtt('彼をクビにした', 'またクビだ', '解雇された', '撃て！', '火事だ 火も');
  const at = jaAround(en, ja), most = titleSenses(en, d, 'en', at);
  assert.deepEqual([...most], [['fire', 1]], '解雇する in 3 of the 4 picks (撃て picks none)');
  assert.deepEqual(glossOf('Fire', d, 2, 'en', at.get(en[3]!), most), {gloss: '解雇する', sure: true}, 'the title\'s: sure');
  assert.deepEqual(glossOf('fire', d, 2, 'en', at.get(en[4]!), most), {gloss: '火', sure: true}, 'the line\'s own first');
  const once = titleSenses(en.slice(0, 1), d, 'en', at);
  assert.equal(once.size, 0, 'once is not enough');
  const split = titleSenses(en, d, 'en', jaAround(en, vtt('クビ', 'クビ', '火', '火', '炎')));
  assert.equal(split.get('fire'), 0, '3 of 5 for 火');
  assert.equal(titleSenses(en, d, 'en', jaAround(en, vtt('クビ', 'クビ', '火', '火', 'x'))).size, 0, 'half is not more than half');
});

test('whole title: a name (capitalised in mid-sentence, never in lower case) gets no meaning, without a Japanese subtitle too', () => {
  const nd = parseGloss('stark\t5\ta:全くの\nwalker\t5\tn:歩行者\ngod\t5\tn:神\nfinch\t5\tn:フィンチ\n');
  const en = vtt('This killed Stark.', 'Walker, come.', 'I met Mr. Finch.', 'Oh, my God.', 'Finch!', 'a walker', 'STARK');
  const most = titleSenses(en, nd, 'en');
  assert.equal(glossOf('Stark', nd, 2, 'en', undefined, most), null);
  assert.equal(glossOf('Finch', nd, 2, 'en', undefined, most), null, 'after Mr., and so at the start of a line too');
  assert.ok(glossOf('Walker', nd, 2, 'en', undefined, most), 'walker in lower case: a word');
  assert.ok(glossOf('God', nd, 2, 'en', undefined, most), 'capitalised by custom');
});

test('whole title: Chinese words found without spaces', () => {
  const zd = parseGloss('东西\t1\tx:東西;x:物|モノ\n东\t1\tx:東\n');
  const zh = vtt('买东西', '这个东西', '东边');
  assert.deepEqual([...titleSenses(zh, zd, 'zh', jaAround(zh, vtt('物を買う', 'このモノ', '東')))], [['东西', 1]]);
});

test('the first sense: the one subtitles say most (tools/gloss-prior.ts); a Korean form is read as the common word, not a rare one', () => {
  const rows = (id: string) => { const P = PACKS[id]!; return parseGloss(gunzipSync(readFileSync(P.dir + P.files[0]!.name)).toString()); };
  const en = rows('gloss-en-ja'), ko = rows('gloss-ko-ja');
  for (const [w, g] of [['tire', 'タイヤ'], ['cuff', '手錠'], ['aim', '目的']] as const) assert.equal(en.get(w)!.senses[0]!.gloss, g, w);
  assert.equal(en.get('guy')!.senses[0]!.gloss, '男', 'a word written by hand keeps its order');
  // tools/gloss-learn.ts: the words parallel subtitles say, as a sense of their own (chip チップ, then first by gloss-prior.ts) or a sense's cand
  assert.equal(en.get('chip')!.senses[0]!.gloss, 'チップ');
  assert.ok(en.get('tire')!.senses.some(x => x.gloss === 'パンク'));
  assert.ok(en.get('accomplice')!.senses.some(x => x.cands.includes('共犯') || x.gloss.includes('共犯')));
  assert.ok(en.get('mean')!.senses[0]!.cands.includes('意味'), 'a word inside a cand (を意味) is learnt too');
  // a form read as its easier lemma when subtitles say the lemma's senses: trying しようとする, not つらい; means 意味, not 方法
  assert.equal(en.get('trying')!.senses[0]!.gloss, 'しようとする');
  assert.ok(en.get('means')!.senses[0]!.gloss.startsWith('意味'));
  assert.equal(en.get('better')!.senses[0]!.gloss === en.get('bet')!.senses[0]!.gloss, false, 'not when the lemma is the harder word');
  assert.ok(en.get('damned')!.senses[0]!.gloss === 'いまわしい', 'a slang sense (《俗》) counts as spoken: comes first');
  for (const [w, g] of [['수상하다', '怪しい'], ['차', '車']] as const) assert.equal(ko.get(w)!.senses[0]!.gloss, g, w);
  // a gloss as subtitles say it, when they say another word of its sense more: stapler 製本機 → ホッチキス, 거짓말 うそ → 嘘
  assert.equal(en.get('stapler')!.senses[0]!.gloss, 'ホッチキス');
  assert.equal(ko.get('거짓말')!.senses[0]!.gloss, '嘘');
  assert.equal(ko.get('사진기')!.senses[0]!.gloss, 'カメラ', 'a kanji gloss Japanese lines do not say (写真機) goes to the word of its sense they do');
  // 우리 we (A1), not 우리다 to steep; 내가 내 + 가, not 내가다; 우린 우리 + 는; 지린 지리다, not 지리 地理 (a hard noun); 사기 itself (B1), not 사다 + 기
  for (const [w, l] of [['우리', '우리'], ['왜', '왜'], ['내가', '내'], ['우린', '우리'], ['사기', '사기'], ['수상한', '수상하다'],
    ['미로의', '미로'], ['대해', '대하다'], ['때까진', '때'], ['고양이고', '고양이'], ['연다니', '열다'], ['여기선', '여기'], ['이리와', '이리'], ['왜냐면', '왜냐면'], ["사람이'", '사람'], ['하진', '하다'], ['하오', '하다'], ['있진', '있다'], ['피고', '피다'], ['입지', '입다'], ['풀긴', '풀다'], ['감지', '감지'], ['지린', '지리다'], ['넌', '너'], ['난', '나'], ['인한', '인하다']] as const) // a noun of no level is often common: 미로 + 의, not 미 美 + 로의
    assert.equal(headOf(w, ko, 'ko'), l, w);
  for (const w of ['우리', '왜', '난']) assert.equal(glossOf(w, ko, 1, 'ko'), null, `${w}: an A1 word (난: 나 or 나다, not 欄, left out of the pack)`);
  assert.equal(headOf('최고책임자', ko, 'ko'), undefined, 'not 최다 最多: a noun in 다 is no verb\'s form');
  const hat = parseGloss('hat\t1\tn:帽子\nhate\t2\tv:憎む\nvisit\t1\tv:訪れる\nsever\t4\tv:切断する\nsevere\t3\ta:厳しい\n');
  for (const [w, l] of [['hated', 'hate'], ['hatted', 'hat'], ['hating', 'hate'], ['visited', 'visit'], ['hates', 'hate'], ['hats', 'hat'], ['severed', 'sever']] as const) assert.equal(headOf(w, hat, 'en'), l, w);
});

let stored: Record<string, unknown> = {};
vi.stubGlobal('chrome', {storage: {local: {get: async (ks: string[]) => Object.fromEntries(ks.filter(k => k in stored).map(k => [k, stored[k]]))}}});
test('Japanese subtitle on screen: the sense it picks, paler the first one it does not', async () => {
  const P = PACKS['gloss-en-ja']!;
  stored = {packs: {[P.id]: {status: 'ready', rev: P.rev}}, [fileKey(P.id, P.files[0]!.name)]: toB64(readFileSync(P.dir + P.files[0]!.name))};
  const en = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nShe works as a hostess.\n\n00:00:14.000 --> 00:00:15.000\nThe hostess smiled.\n');
  const ja = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n宿のおかみ\n\n00:00:14.000 --> 00:00:15.000\n笑った\n');
  await Kana.ensureGloss(() => {}, 'en', en, ja);
  const s: Settings = {...DEFAULTS, second: {lang: 'en', cc: false}, gloss: true, glossLevel: {en: 'b1'}};
  const gl = (i: number) => [...cueLines(en[i]!, s, null)[0]!.querySelectorAll('.gl')].map(g => [g.className, g.textContent]);
  assert.deepEqual(gl(0), [['gl', '女主人']]);
  assert.deepEqual(gl(1), [['gl unsure', 'ホステス']]);
  await Kana.ensureGloss(() => {}, 'en', en, []);
  assert.deepEqual(gl(1), [['gl', 'ホステス']], 'no Japanese subtitle: as before');
  Kana.ensureGloss(() => {}, 'en', []);
});
