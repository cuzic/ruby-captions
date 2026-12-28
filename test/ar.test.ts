import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {arKana, arLookup, parseArData} from '../lib/ar';
import {arLines} from '../lib/render';
import {LANGS, langFor} from '../lib/langs';
import {parseVtt} from '../lib/vtt';
import {DEFAULTS, type Settings} from '../lib/settings';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
// the table (assets/ar/ar.txt, tools/ar-dict.py)
const data = parseArData(readFileSync('assets/ar/ar.txt', 'utf8'));
const k = (w: string) => arKana(w, data).map(x => x.kana).join('');
const check = (cases: [string, string][]) =>
  assert.deepEqual(cases.filter(([w, want]) => k(w) !== want).map(([w, want]) => `${w}: ${k(w)} (want ${want})`), []);

test('words in the table: long vowels ー, ʔ before a vowel is the vowel, ʔ at the end ッ, doubled consonants ッ / ン', () => check([
  ['كتاب', 'キターブ'], ['شيء', 'シャイッ'], ['سؤال', 'スアール'], ['الله', 'アッラー'], ['محمد', 'ムハンマド'], ['عربي', 'アラビー'], ['طيب', 'タイイブ'],
  ['بيت', 'バイト'], ['يوم', 'ヤウム'], ['ثلاثة', 'サラーサ'], ['حب', 'フッブ'], ['مرحبا', 'マルハバー'], ['حتى', 'ハッター'], ['شمس', 'シャムス'],
]));

test('the article: sun letters double (ッ), moon letters al-; a prefix drops the a; ل + ال is لل', () => check([
  ['الشمس', 'アッシャムス'], ['الكتاب', 'アルキターブ'], ['والكتاب', 'ワルキターブ'], ['للكتاب', 'リルキターブ'], ['بالكتاب', 'ビルキターブ'], ['فالشمس', 'ファッシャムス'],
  ['وللكتاب', 'ワリルキターブ'], ['بالله', 'ビッラー'],
]));

test('pronoun suffixes (hi after i), ة before a suffix is ت, tanwin is an', () => check([
  ['سيارتك', 'サイヤーラトゥカ'], ['كتابهم', 'キターブフム'], ['عليه', 'アライヒ'], ['سيارتي', 'サイヤーラティー'], ['عندي', 'インディー'], ['شكراً', 'シュクラン'], ['شكرا', 'シュクラン'],
]));

test('lookup order: the word whole, then a stem as written (a suffix off before a prefix off), then normalized; a lone ك is not a prefix', () => check([
  ['سيدي', 'サイイディー'], ['كله', 'クッルフ'], ['كلها', 'クッルハー'], ['كلنا', 'クッルナー'], ['كتابي', 'キタービー'], ['الموت', 'アルマウト'], ['معي', 'マイー'],
  ['عني', 'アンニー'], ['بأي', 'ビアイイ'], ['فأنا', 'ファアナー'], ['للأبد', 'リルアバド'], ['الأمن', 'アルアムン'], ['كما', 'カマー'], ['كلا', 'カッラー'],
  ['بذلك', 'ビザーリカ'], ['وانا', 'ワアナー'], ['الأن', 'アルアーン'],
]));

test('after ال a noun reading, not the verb form that comes first (القلب)', () => {
  const ipa = (w: string) => arLookup(w, data)!.ph.join('');
  assert.deepEqual(['القلب', 'القتل', 'البحث', 'العيش', 'الرغم', 'الوضع', 'الهاتف', 'الواقع'].map(ipa),
    ['ʔalqalb', 'ʔalqatl', 'ʔalbaħθ', 'ʔalʕajʃ', 'ʔarraɣm', 'ʔalwadˤʕ', 'ʔalhaːtif', 'ʔalwaːqiʕ']);
});

test('words the table lists: لك laka, علي ʕalajja, عليك ʕalajka, الله ʔaɫɫaː, ة words lose the h, a final ي is iː', () => {
  const ipa = (w: string) => arLookup(w, data)!.ph.join('');
  assert.deepEqual(['لك', 'مني', 'رجل', 'انتظر', 'أحب', 'حب', 'فرصة', 'علي', 'عليك', 'إليه', 'الله', 'عربي', 'شركة'].map(ipa),
    ['laka', 'minniː', 'rad͡ʒul', 'ʔintaðˤir', 'ʔuħibb', 'ħubb', 'fursˤa', 'ʕalajja', 'ʕalajka', 'ʔilajhi', 'ʔaɫɫaː', 'ʕarabiː', 'ʃarika']);
});

test('suffix after a consonant has the linking u (not ي, not من عن); -in + ي is iː; إن لكن double the n', () => {
  const ipa = (w: string) => arLookup(w, data)!.ph.join('');
  assert.deepEqual(['نفسك', 'حياتك', 'اسمه', 'قلته', 'أخبرتني', 'أمك', 'منك', 'عنك', 'الماضي', 'ولكنه', 'ولكني', 'إني'].map(ipa),
    ['nafsuka', 'ħajaːtuka', 'ismuhu', 'qultuhu', 'ʔaxbartuniː', 'ʔummuka', 'minka', 'ʕanka', 'ʔalmaːdˤiː', 'walaːkinnahu', 'walaːkinniː', 'ʔinniː']);
});

test('ʕ closing a syllable: the vowel again after a short vowel, ア after a long vowel or a consonant, small at the end of the word', () => check([
  ['بعد', 'バアド'], ['أعتقد', 'アアタキド'], ['أربع', 'アルバァ'], ['أربعة', 'アルバア'], ['رائع', 'ラーイィ'], ['أستطيع', 'アスタティーァ'], ['بعض', 'バアド'],
]));

test('vowel marks on the last letter: ـِ ـَ ـُ replace a short final vowel, ـْ drops it', () => check([
  ['أنتِ', 'アンティ'], ['أنتَ', 'アンタ'], ['أنتْ', 'アント'], ['أحبكِ', 'ウヒッブキ'],
]));

test('normalization and diacritics: hamza and alif maqsura, vowel marks and tatweel are ignored', () => {
  assert.equal(k('ان'), k('أن')); // ان is read as the more frequent أن
  assert.equal(k('كَتَاب'), 'キターブ');
  assert.equal(k('كـتـاب'), 'キターブ');
  assert.equal(k('حتى'), k('حتي'));
  assert.equal(k('أنت'), k('\u0627\u0654نت')); // a hamza written as a separate mark
});

test('the right IPA of the 150 most frequent words (tools/ar-gold.tsv)', () => {
  const gold = readFileSync('tools/ar-gold.tsv', 'utf8').split('\n').filter(l => l.includes('\t')).map(l => l.split('\t') as [string, string]);
  assert.equal(gold.length, 150);
  assert.deepEqual(gold.filter(([w, ipa]) => arLookup(w, data)?.ph.join('') !== ipa).map(([w]) => w), []);
});

test('a word the table lacks gets no kana (no guessed vowels); Latin and digits too', () => {
  assert.deepEqual(arKana('ظظظظ', data), []);
  assert.deepEqual(arKana('abc', data), []);
  assert.deepEqual(arKana('كتاب', null), []);
  assert.equal(arLookup('ظظظظ', data), null);
});

test('classes: throat consonants ka, emphatic ones rs; level 1 for function words, else 2', () => {
  assert.deepEqual(arKana('عربي', data).map(x => x.cls), ['ka', '', '']);
  assert.deepEqual(arKana('طيب', data).map(x => x.cls), ['rs', '']);
  assert.equal(arKana('كتاب', data)[0]!.cls, '');
  assert.deepEqual(arKana('في', data).map(x => x.level), [1]);
  assert.deepEqual(arKana('على', data).map(x => x.level), [1, 1]);
  assert.deepEqual(arKana('كتاب', data).map(x => x.level), [2, 2]);
});

test('IPA per syllable', () => assert.equal(arKana('الكتاب', data).map(x => x.ipa).join('.'), 'ʔal.ki.taːb'));

test('registry: ar and ar-EG subtitles, Arabic words get kana, [ضحك] / Latin / digits / ، stay plain, arThroat off drops ka, IPA', () => {
  assert.equal(langFor('ar')?.code, 'ar');
  assert.equal(langFor('ar-EG')?.code, 'ar');
  const lang = LANGS.find(l => l.code === 'ar')!;
  const cue = (text: string) => parseVtt(`WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${text}\n`)[0]!;
  const line = (text: string, o: Partial<Settings> = {}) => arLines(cue(text), {...DEFAULTS, ...o}, data)[0]!;
  const rt = (text: string, o: Partial<Settings> = {}) => [...line(text, o).querySelectorAll('rt')].map(r => r.textContent);
  assert.deepEqual(rt('شكراً [ضحك] Hello 12، كتاب'), ['シュクラン', 'キターブ']);
  assert.ok(line('شكراً [ضحك] Hello 12، كتاب').textContent!.includes(' [ضحك] Hello 12، '));
  assert.equal(line('عربي').querySelectorAll('.ka').length, 1);
  assert.equal(line('عربي', {arThroat: false}).querySelectorAll('.ka').length, 0);
  assert.equal(line('طيب', {arThroat: false}).querySelectorAll('.rs').length, 1);
  assert.deepEqual(rt('الكتاب', {kana: 'ipa'}), ['ʔalkitaːb']);
  assert.equal(lang.lines(cue('كتاب'), {...DEFAULTS}), null); // the table is not loaded in this test: plain lines
});
