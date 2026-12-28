import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {zhLines} from '../lib/render';
import {LANGS} from '../lib/langs';
import {parseVtt} from '../lib/vtt';
import {DEFAULTS} from '../lib/settings';
import {markTone, parseZhData, zhKana, zhKanaBase, toneOf, zhPinyin, zhSandhi, zhSegment} from '../lib/zh';

// assets/cedict/zh.txt, built by tools/zh-dict.ts
const data = parseZhData(readFileSync('assets/cedict/zh.txt', 'utf8'));
const seg = (t: string) => zhSegment(t, data);
const py = (w: string) => zhPinyin(w, data).join('');
// a sentence as said: cut, read, tone-changed
const say = (t: string) => { const ws = seg(t); return zhSandhi(ws, ws.map(w => zhPinyin(w, data)), data).map(p => p.join('')).join(' '); };

test('words cut by the dictionary, simplified and traditional', () => {
  assert.deepEqual(seg('我们今天去北京'), ['我们', '今天', '去', '北京']);
  assert.deepEqual(seg('我們今天去北京'), ['我們', '今天', '去', '北京']);
  assert.deepEqual(seg('我喜欢你'), ['我', '喜欢', '你']);
  assert.ok(seg('他们在银行工作').includes('银行'));
  assert.ok(seg('他們在銀行工作').includes('銀行'));
});

test('text that is not Chinese passes as it is', () => {
  assert.deepEqual(seg('OK，我知道了').slice(0, 2), ['OK，', '我']);
  assert.equal(seg('OK，我知道了').join(''), 'OK，我知道了');
  assert.deepEqual(seg(''), []);
  assert.deepEqual(seg('123 abc'), ['123 abc']);
});

test('a char with several readings: the word decides, alone the usual one', () => {
  const cases: [string, string][] = [
    ['银行', 'yin2hang2'], ['行', 'xing2'], ['了', 'le5'], ['了解', 'liao3jie3'], ['长大', 'zhang3da4'], ['觉得', 'jue2de5'],
    ['睡觉', 'shui4jiao4'], ['重要', 'zhong4yao4'], ['重新', 'chong2xin1'], ['你好', 'ni3hao3'], ['女儿', 'nv3er2'], ['一下儿', 'yi1xia4r5'],
    ['頭髮', 'tou2fa5'], ['髮', 'fa4'], ['來', 'lai2'],
  ];
  assert.deepEqual(cases.filter(([w, want]) => py(w) !== want).map(([w, want]) => `${w}: ${py(w)} (want ${want})`), []);
  assert.deepEqual(zhPinyin('X好', data), ['', 'hao3']);
});

test('tone marks', () => {
  const cases: [string, string][] = [['lv4', 'lǜ'], ['xue3', 'xuě'], ['gou3', 'gǒu'], ['liu2', 'liú'], ['gui4', 'guì'], ['hao3', 'hǎo'], ['ma5', 'ma'], ['nv3', 'nǚ'],
    ['lve4', 'lüè'], ['er2', 'ér'], ['r5', 'r'], ['ni3', 'nǐ']];
  assert.deepEqual(cases.filter(([s, want]) => markTone(s) !== want).map(([s]) => `${s}: ${markTone(s)}`), []);
  assert.deepEqual(['ni3', 'ma5', 'r5', 'x'].map(toneOf), [3, 5, 5, 0]);
});

test('不 and 一 change by the next tone', () => {
  const cases: [string, string][] = [['不是', 'bu2shi4'], ['不好', 'bu4hao3'], ['一样', 'yi2yang4'], ['一天', 'yi4tian1'], ['第一', 'di4yi1'], ['一', 'yi1'],
    ['十一', 'shi2yi1'], ['一百', 'yi4bai3'], ['一千', 'yi4qian1'], ['一万', 'yi2wan4'], ['一两天', 'yi4liang3tian1'], ['一月一号', 'yi1yue4yi1hao4'], ['看一看', 'kan4yi5kan4'], ['一一', 'yi1yi1'], ['统一', 'tong3yi1'], ['不对', 'bu2dui4'], ['你好', 'ni3hao3']];
  assert.deepEqual(cases.filter(([t, want]) => say(t).replace(/ /g, '') !== want).map(([t, want]) => `${t}: ${say(t)} (want ${want})`), []);
  assert.deepEqual(zhSandhi(['一', '次'], [['yi1'], ['ci4']]), [['yi2'], ['ci4']]); // 一 alone before the next word
  assert.deepEqual(zhSandhi(['一', '个'], [['yi1'], ['ge5']], data), [['yi2'], ['ge5']]); // a neutral 个 counts as its own ge4
});

test('zhLines: pinyin per word with tone classes, sandhi, [ ] plain, zhTone off, traditional; registry', () => {
  Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
  const lines = (text: string, s: Partial<typeof DEFAULTS> = {}) => zhLines(parseVtt(`WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${text}\n`)[0]!, {...DEFAULTS, ...s}, data);
  const rts = (d: HTMLElement[]) => d.flatMap(x => [...x.querySelectorAll('rt')]);
  const [simp, trad] = [lines('我们不是朋友'), lines('我們不是朋友')];
  assert.deepEqual(rts(simp).map(r => r.textContent), ['wǒmen', 'búshì', 'péngyou']);
  assert.deepEqual(rts(simp).flatMap(r => [...r.querySelectorAll('span')].map(x => x.className)), ['z3', 'z5', 'z2', 'z4', 'z2', 'z5']);
  assert.deepEqual(rts(trad).map(r => r.textContent), ['wǒmen', 'búshì', 'péngyou']);
  assert.equal(rts(lines('我们不是朋友', {zhTone: false})).some(r => [...r.querySelectorAll('span')].some(x => x.className)), false);
  const br = lines('[笑声]你好')[0]!;
  assert.equal(br.querySelectorAll('ruby').length, 1);
  assert.equal(br.textContent!.startsWith('[笑声]'), true);
  assert.equal(rts(lines('西安'))[0]!.textContent, "xī'ān");
  for (const l of ['zh-Hans', 'zh-Hant', 'zh-TW', 'zh']) assert.equal(LANGS.find(x => x.code === 'zh')!.match(l), true);
  assert.equal(LANGS.find(x => x.code === 'zh')!.lines(parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n你好\n')[0]!, DEFAULTS), null);
});

// pinyin (tone digit) -> kana, the tone line not counted
test('kana: Japanese press and textbook spellings', () => {
  const k = (t: string) => t.split(' ').map(s => zhKanaBase(s).kana).join(' ');
  assert.equal(k('bei3 jing1'), 'ベイ ジン'); // 北京
  assert.equal(k('xi2 jin4 ping2'), 'シ ジン ピン'); // 习近平
  assert.equal(k('shang4 hai3'), 'シャン ハイ');
  assert.equal(k('zhong1 guo2'), 'ジョン グオ');
  assert.equal(k('xie4 xie5'), 'シエ シエ');
  assert.equal(k('ni3 hao3'), 'ニ ハオ');
  assert.equal(k('lv4 nve4 ju2 qu4 xu1 yu2'), 'リュ ニュエ ジュ チュ シュ ユ');
  assert.equal(k('zi3 ci2 si1 zhi1 chi1 shi4 ri4'), 'ズ ツ ス ジ チ シ リ');
  assert.equal(k('er2 yi1 wu3 wo3 ya1 you3 e4'), 'アル イ ウ ウォ ヤ ヨウ オ');
  assert.equal(k('bo1 po1 de5 te4 xuan3 jun1 dui4 liu2'), 'ボ ポ デ テ シュエン ジュン ドゥイ リウ');
  assert.equal(zhKanaBase('zhi1').cls, 'rs'); assert.equal(zhKanaBase('ri4').cls, 'rs'); assert.equal(zhKanaBase('xi1').cls, '');
});

test('kana: tone line is U+E000, kana, U+2062 per extra kana, tone letters; none for the neutral tone', () => {
  assert.equal(zhKana('ma1').kana, '\uE000マー\u2062˥'); // one beat: ー
  assert.equal(zhKana('ma2').kana, '\uE000マー\u2062˧˥');
  assert.equal(zhKana('ma3').kana, '\uE000マー\u2062˨˩˦');
  assert.equal(zhKana('hao4').kana, '\uE000ハオ\u2062˥˩');
  assert.equal(zhKana('xian1').kana, '\uE000シエン\u2062\u2062˥');
  assert.equal(zhKana('ma5').kana, 'マ');
});

test('kana: ー after a one-beat syllable of tone 1-4 only; iao is ャオ; erhua ル', () => {
  const k = (t: string) => t.split(' ').map(s => zhKana(s).kana.replace(/[\uE000\u2062\u02E5-\u02E9]/g, '')).join(' ');
  assert.equal(k('ni3 hao3'), 'ニー ハオ');
  assert.equal(k('xi2 jin4 ping2'), 'シー ジン ピン');
  assert.equal(k('wo3 zhu4 lv4 ge4 yi1'), 'ウォー ジュー リュー ゴー イー');
  assert.equal(k('zi3 guo2 er2 ma5 le5'), 'ズー グオ アル マ レ'); // 2+ beats and the neutral tone: none
  assert.equal(k('xiao3 jiao4 qiao2 liao3 miao2 biao3 piao4 niao3'), 'シャオ ジャオ チャオ リャオ ミャオ ビャオ ピャオ ニャオ');
  assert.equal(k('diao4 yao4'), 'ディアオ ヤオ');
  assert.equal(zhKana('xiao3').kana, '\uE000シャオ\u2062\u2062˨˩˦');
  assert.equal(zhKana('hui4', 'ル').kana, '\uE000フイル\u2062\u2062˥˩');
});

test('kana: every syllable x tone fits: at most 5 kana, body 9 chars', () => {
  const sylls = new Set<string>();
  for (const e of data.words.values()) for (const m of e.py.match(/[a-z\u00ea]+\d/g) ?? []) sylls.add(m);
  const bad: string[] = [];
  for (const s of sylls) for (const t of [1, 2, 3, 4]) for (const suf of ['', 'ル']) {
    const body = zhKana(s.replace(/\d$/, String(t)), suf).kana.replace(/[\uE000\u02E5-\u02E9]/g, '');
    if ([...body].filter(c => c !== '\u2062').length > 5 || [...body].length > 9) bad.push(s + t + suf);
  }
  assert.deepEqual(bad, []);
});

test('kana: every syllable of the dictionary has kana', () => {
  const sylls = new Set<string>();
  for (const e of data.words.values()) for (const m of e.py.match(/[a-z\u00ea]+\d/g) ?? []) sylls.add(m);
  assert.ok(sylls.size > 400);
  const none = [...sylls].filter(s => !zhKana(s).kana);
  assert.deepEqual(none, []);
});

test('zhLines with zhRuby kana: kana with the tone line, class z + rs', () => {
  const cue = parseVtt('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n不是\n')[0]!;
  Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
  const rts = zhLines(cue, {...DEFAULTS, zhRuby: 'kana'}, data).map(d => [...d.querySelectorAll('rt span')].map(x => [x.className, x.textContent]));
  assert.deepEqual(rts[0], [['z2', '\uE000ブー\u2062˧˥'], ['z4 rs', '\uE000シー\u2062˥˩']]);
});

test('zhLines: erhua ル joins the syllable before; （） and 【】 stay plain; the pinyin keeps r', () => {
  Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
  const lines = (text: string, s: Partial<typeof DEFAULTS> = {}) => zhLines(parseVtt(`WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${text}\n`)[0]!, {...DEFAULTS, ...s}, data);
  const rt = (text: string, s: Partial<typeof DEFAULTS> = {}) => lines(text, s).flatMap(d => [...d.querySelectorAll('rt')].map(r => r.textContent));
  assert.deepEqual(rt('一会儿', {zhRuby: 'kana'}).map(t => t!.replace(/[\uE000\u2062\u02E5-\u02E9]/g, '')), ['イーフイル']);
  assert.equal(rt('一会儿')[0], 'yíhuìr');
  const d = lines('（笑声）你好【音乐】')[0]!;
  assert.equal(d.querySelectorAll('ruby').length, 1);
  assert.equal(d.textContent!.startsWith('（笑声）'), true);
  assert.equal(d.textContent!.includes('【音乐】'), true);
});
