import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {viKana, viLine, WEAK} from '../lib/vi';
import {viLines} from '../lib/render';
import {LANGS, langFor} from '../lib/langs';
import {parseVtt} from '../lib/vtt';
import {DEFAULTS, type Settings} from '../lib/settings';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
const E = '\uE000', J = '\u2062', H = '\u2061'; // the marker, one J per kana after the first, the hint for ˀ
const full = (w: string) => viKana(w)[0]?.kana;
const check = (cases: [string, string][]) =>
  assert.deepEqual(cases.filter(([w, want]) => full(w) !== want).map(([w, want]) => `${w}: ${full(w)} (want ${want})`), []);

test('the six tones of ma: the line, and ˀ with its hint for ngã and nặng', () => check([
  ['ma', `${E}マ˧`], ['mà', `${E}マ˨˩`], ['má', `${E}マ˧˥`], ['mả', `${E}マ˧˩˧`], ['mã', `${E}マˀ${H}˧˥`], ['mạ', `${E}マˀ${H}˨˩`],
]));

test('syllables of the research note, kana with the tone line (one U+2062 per kana after the first)', () => check([
  ['Nguyễn', `${E}グエンˀ${J}${J}${H}˧˥`], ['ngày', `${E}ガイ${J}˨˩`], ['người', `${E}グオイ${J}${J}˨˩`], ['không', `${E}コン${J}˧`], ['anh', `${E}アイン${J}${J}˧`],
  ['minh', `${E}ミン${J}˧`], ['bệnh', `${E}ベンˀ${J}${H}˨˩`], ['các', `${E}カㇰ${J}˧˥`], ['học', `${E}ホㇰˀ${J}${H}˨˩`], ['sách', `${E}サイㇰ${J}${J}˧˥`],
  ['thích', `${E}ティㇰ${J}${J}˧˥`], ['lệch', `${E}レㇰˀ${J}${H}˨˩`], ['Việt', `${E}ヴィエㇳˀ${J}${J}${J}${H}˨˩`], ['một', `${E}モㇳˀ${J}${H}˨˩`],
  ['đẹp', `${E}デㇷ\u309Aˀ${J}${H}˨˩`], ['gặp', `${E}ガㇷ\u309Aˀ${J}${H}˨˩`], // ㇷ゚ is one kana
  ['hai', `${E}ハイ${J}˧`], ['tay', `${E}タイ${J}˧`], ['tôi', `${E}トイ${J}˧`], ['sao', `${E}サオ${J}˧`], ['đâu', `${E}ダウ${J}˧`], ['nhiều', `${E}ニエウ${J}${J}˨˩`],
  ['gia', `${E}ザ˧`], ['giờ', `${E}ゾ˨˩`], ['gì', `${E}ジ˨˩`], ['hoa', `${E}ホア${J}˧`], ['khoẻ', `${E}コエ${J}˧˩˧`], ['quá', `${E}クア${J}˧˥`], ['quê', `${E}クエ${J}˧`],
  ['huy', `${E}フイ${J}˧`], ['thuỷ', `${E}トゥイ${J}${J}˧˩˧`], ['phở', `${E}フォ${J}˧˩˧`], ['cần', `${E}カン${J}˨˩`], ['sân', `${E}サン${J}˧`],
  ['chuyện', `${E}チュエンˀ${J}${J}${J}${H}˨˩`], ['giêng', `${E}ジエン${J}${J}˧`], ['đi', `${E}ディ${J}˧`], ['xin', `${E}シン${J}˧`],
]));

test('hoà and hòa (the mark anywhere) read the same; upper case is read; no NFKC on the display', () => {
  assert.equal(full('hoà'), full('hòa'));
  assert.equal(full('hoà'), `${E}ホア${J}˨˩`);
  assert.equal(full('NGUYỄN'), full('Nguyễn'));
  assert.equal(full('Hòa'), full('hoà'));
  assert.equal(full('ma\u0303'), full('mã')); // decomposed input
});

test('viTone off: the kana alone, no U+E000, hint, tone letters or ˀ', () => {
  const k = (w: string) => viKana(w, false)[0]!.kana;
  assert.deepEqual(['ma', 'mã', 'mạ', 'Nguyễn', 'học', 'đẹp', 'Việt', 'hoà'].map(k), ['マ', 'マ', 'マ', 'グエン', 'ホㇰ', 'デㇷ\u309A', 'ヴィエㇳ', 'ホア']);
  for (const w of ['mã', 'học', 'ngày']) assert.ok(!/[\uE000\u2061\u2062ˀ˥˦˧˨˩]/.test(k(w)), w);
});

test('viLine: kana, ˀ, U+2062 per extra kana, U+2061, tone letters', () => {
  assert.equal(viLine('カ', 0), `${E}カ˧`);
  assert.equal(viLine('ホㇰ', 5), `${E}ホㇰˀ${J}${H}˨˩`);
  assert.equal(viLine('ㇷ\u309A', 2), `${E}ㇷ\u309A˧˥`);
});

test('ơ â ư underline the syllable (rs), by any tone setting; level 1 for function words', () => {
  assert.equal(viKana('giờ')[0]!.cls, 'rs'); assert.equal(viKana('cần', false)[0]!.cls, 'rs'); assert.equal(viKana('chưa')[0]!.cls, 'rs');
  assert.equal(viKana('ma')[0]!.cls, ''); assert.equal(viKana('đâu')[0]!.cls, 'rs'); assert.equal(viKana('người')[0]!.cls, 'rs');
  assert.deepEqual(['là', 'Và', 'của', 'không', 'một', 'ma', 'anh'].map(w => viKana(w)[0]!.level), [1, 1, 1, 1, 1, 2, 2]);
  assert.ok(WEAK.has('những'));
});

test('IPA: the phones and Chao tones of WikiPron vie_latn_hanoi_narrow (rows copied from the data, spaces removed)', () => {
  const rows: [string, string][] = [
    ['ma', 'm aː ˧˧'] ,
    ['mà', 'm aː ˨˩'] ,
    ['má', 'm aː ˧˦'] ,
    ['mả', 'm aː ˧˩'] ,
    ['mã', 'm aː ˦ˀ˥'] ,
    ['mạ', 'm aː ˧˨ ʔ'] ,
    ['anh', 'ʔ a j ŋ̟ ˧˧'] ,
    ['sách', 's a j k̟̚ ˧˦'] ,
    ['bệnh', 'ʔ ɓ ə j ŋ̟ ˧˨ ʔ'] ,
    ['kênh', 'k ə j ŋ̟ ˧˧'] ,
    ['thích', 'tʰ ï k̟̚ ˧˦'] ,
    ['học', 'h a w k͡p̚ ˧˨ ʔ'] ,
    ['quá', 'k w aː ˧˦'] ,
    ['quốc', 'k u ə k̚ ˧˦'] ,
    ['uống', 'ʔ u ə ŋ ˧˦'] ,
    ['ông', 'ʔ ə w ŋ͡m ˧˧'] ,
    ['không', 'x ə w ŋ͡m ˧˧'] ,
    ['cung', 'k ʊ w ŋ͡m ˧˧'] ,
    ['cúc', 'k ʊ w k͡p̚ ˧˦'] ,
    ['người', 'ŋ ɨ ə j ˨˩'] ,
    ['giờ', 'z əː ˨˩'] ,
    ['tôi', 't o j ˧˧'] ,
    ['cứu', 'k i w ˧˦'] ,
    ['rượu', 'z i ə w ˧˨ ʔ'] ,
    ['ưu', 'ʔ i w ˧˧'] ,
    ['hươu', 'h i ə w ˧˧'] ,
    ['lưu', 'l i w ˧˧'] ,
    ['hữu', 'h i w ˦ˀ˥'] ,
    ['boong', 'ʔ ɓ ɔ ŋ ˧˧'] ,
    ['xoong', 's ɔ ŋ ˧˧'] ,
    ['soóc', 's ɔ k̚ ˧˦'] ,
    ['hoa', 'h w aː ˧˧'] ,
    ['chuyện', 't͡ɕ w i ə n ˧˨ ʔ'] ,
    ['đẹp', 'ʔ ɗ ɛ p̚ ˧˨ ʔ'],
  ];
  assert.deepEqual(rows.filter(([w, wp]) => viKana(w)[0]?.ipa !== wp.replaceAll(' ', '')).map(([w, wp]) => `${w}: ${viKana(w)[0]?.ipa} (want ${wp.replaceAll(' ', '')})`), []);
});

test('ưu and ươu read with i (Hanoi), no underline; oo reads as o', () => {
  check([['cứu', `${E}キウ${J}˧˥`], ['lưu', `${E}リウ${J}˧`], ['hữu', `${E}ヒウˀ${J}${H}˧˥`], ['rượu', `${E}ジエウˀ${J}${J}${H}˨˩`], ['hươu', `${E}ヒエウ${J}${J}˧`], ['ưu', `${E}イウ${J}˧`],
    ['boong', `${E}ボン${J}˧`], ['xoong', `${E}ソン${J}˧`], ['soóc', `${E}ソㇰ${J}˧˥`], ['giễu', `${E}ジエウˀ${J}${J}${H}˧˥`]]);
  for (const w of ['cứu', 'lưu', 'hữu', 'rượu', 'hươu', 'ưu']) assert.equal(viKana(w)[0]!.cls, '', w);
  assert.equal(viKana('ưng')[0]!.cls, 'rs'); assert.equal(viKana('ươn')[0]!.cls, 'rs');
});

test('hyphenated word: one token, ruby only when every part reads', () => {
  assert.deepEqual(viKana('ba-mươi').map(x => x.kana), [`${E}バ˧`, `${E}ムオイ${J}${J}˧`]);
  assert.deepEqual(viKana('e-mail'), []);
  assert.deepEqual(viKana('xin-chào').length, 2);
  const rt = (text: string) => [...viLines(cue(text), DEFAULTS as Settings)[0]!.querySelectorAll('ruby')].map(r => r.firstChild!.textContent);
  assert.deepEqual(rt('Gửi e-mail ba-mươi'), ['Gửi', 'ba-mươi']);
});

test('the limit: an English word that happens to read as a syllable gets a ruby (no dictionary)', () => {
  for (const w of ['the', 'to', 'in', 'man']) assert.ok(viKana(w).length > 0, w);
});

test('types vi-check finds: English spellings with letters or endings Vietnamese lacks get no ruby (nick fan web golf live game team chip)', () => {
  for (const w of ['nick', 'fan', 'web', 'golf', 'live', 'game', 'team', 'chip', 'file', 'code', 'check', 'cap', 'dzô', 'quào']) assert.deepEqual(viKana(w), [], w);
});

test('what is not a Vietnamese syllable gets no ruby: English, digits, a closing stop with a wrong tone, spelling that breaks the c/k, g/gh rules', () => {
  for (const w of ['OK', '123', 'hello', 'not', 'that', 'xyz', 'Netflix', 'cê', 'ce', 'ghoa', 'nghay', 'qa', 'hot', 'cát\u0300']) assert.deepEqual(viKana(w), [], w);
  assert.equal(full('kể')?.includes('ケ'), true);
  assert.equal(full('ghi')?.includes('ギ'), true);
  assert.equal(full('nghe')?.includes('ゲ'), true);
});

test('tools/vi-gold.tsv: every hand-checked syllable reads as written', () => {
  const gold = readFileSync('tools/vi-gold.tsv', 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t') as [string, string, string]);
  assert.ok(gold.length >= 300);
  check(gold.map(([w, kana, t]) => [w, viLine(kana, +t)]));
});

const cue = (text: string) => parseVtt(`WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\n${text}\n`)[0]!;
test('lines: one ruby per syllable; [cười], digits, English and punctuation stay plain', () => {
  const rt = (text: string, o: Partial<Settings> = {}) => [...viLines(cue(text), {...DEFAULTS, ...o} as Settings)[0]!.querySelectorAll('ruby rt')].map(r => r.textContent);
  assert.deepEqual(rt('Tôi là Nguyễn, OK 3 [cười] không'), [`${E}トイ${J}˧`, `${E}ラ˨˩`, `${E}グエンˀ${J}${J}${H}˧˥`, `${E}コン${J}˧`]);
  assert.ok(viLines(cue('Tôi [cười] OK'), DEFAULTS as Settings)[0]!.textContent!.includes('[cười] OK'));
  assert.deepEqual(rt('Tôi là', {viTone: false}), ['トイ', 'ラ']);
  assert.deepEqual(rt('Tôi', {kana: 'ipa'}), ['toj˧˧']);
  assert.deepEqual(rt('Tôi\u0302 quá'), [`${E}クア${J}˧˥`]); // a stray combining mark: tôi + ˆ is not a syllable, the rest still reads
});

test('lines: ơ â ư get the rs class, even with the tone line off', () => {
  const n = (o: Partial<Settings>) => viLines(cue('giờ cần ma'), {...DEFAULTS, ...o} as Settings)[0]!.querySelectorAll('.rs').length;
  assert.equal(n({}), 2); assert.equal(n({viTone: false}), 2);
});

test('registered for vi and vi-VN, not for others', () => {
  assert.equal(langFor('vi')?.code, 'vi');
  assert.equal(langFor('vi-VN')?.code, 'vi');
  assert.equal(langFor('vie'), undefined);
  assert.ok(LANGS.some(l => l.code === 'vi'));
});
