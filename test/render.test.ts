import {test} from 'vitest';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {parseCmudict} from 'en-kana';
import {cueLines, kanaLines, skipRuby, type KanaCtx} from '../lib/render';
import {DEFAULTS, type Settings} from '../lib/settings';
import {LANGS} from '../lib/langs';
import {parseVtt} from '../lib/vtt';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
const dict = parseCmudict('i AY1\nlove L AH1 V\nthe DH AH0\nsea S IY1\nhello HH AH0 L OW1\n');
const cue = (text: string) => parseVtt(`WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${text}\n`)[0]!;
// English kana as a registry entry would give it
const en = (ranks: Map<string, number> | null = null): KanaCtx => ({code: 'en', match: () => true, lines: (c, st) => kanaLines(c, st, {dict, ranks})});
const s = (over: Partial<Settings>) => ({...DEFAULTS, ...over});
// [word, its kana] for each ruby of the first line
const rubies = (divs: HTMLDivElement[]) => [...divs[0]!.querySelectorAll('ruby')].map(r => [r.firstChild!.textContent, r.querySelector('rt')!.textContent]);

test('no kana: the VTT ruby as is', () => {
  const d = cueLines(cue('<c><c>海</c><c>(うみ)</c></c>へ'), DEFAULTS, null);
  assert.deepEqual(rubies(d), [['海', 'うみ']]);
  assert.equal(d[0]!.textContent, '海うみへ');
});

test('kana on English words; sounds and unknown words stay plain', () => {
  const d = cueLines(cue('[laughs] I love the sea, zork.'), s({skip: 0, prep: false}), en());
  assert.deepEqual(rubies(d).map(([w]) => w), ['I', 'love', 'the', 'sea']);
  assert.ok(rubies(d).every(([, k]) => k), 'every word has kana');
  assert.match(d[0]!.textContent!, /^\[laughs\] I/);
  assert.match(d[0]!.textContent!, /zork\.$/);
});

test('one div per line, words counted across lines', () => {
  const d = cueLines(cue('hello\nthe sea'), s({skip: 0}), en());
  assert.equal(d.length, 2);
  assert.deepEqual(rubies(d.slice(1)).map(([w]) => w), ['the', 'sea']);
});

test('skip: weak words and basic words get an empty rt', () => {
  const ranks = new Map([['sea', 300], ['love', 800]]), k = en(ranks);
  const kana = (skip: Settings['skip']) => Object.fromEntries(rubies(cueLines(cue('I love the sea'), s({skip, link: false, prep: false}), k)).map(([w, r]) => [w, !!r]));
  assert.deepEqual(kana(0), {I: true, love: true, the: true, sea: true});
  assert.deepEqual(kana(1), {I: false, love: true, the: false, sea: true});
  assert.deepEqual(kana(500), {I: false, love: true, the: false, sea: false});
  assert.equal(skipRuby('Sea', 3, 1000, ranks), true);
  assert.equal(skipRuby('sea', 3, 1, ranks), false);
});

test('kana ipa: IPA ruby, no ナ・ウ cue', () => {
  const d = cueLines(cue('I love the sea'), s({skip: 0, link: false, kana: 'ipa'}), en());
  assert.deepEqual(rubies(d), [['I', 'aɪ'], ['love', 'lʌv'], ['the', 'ðə'], ['sea', 'si']]);
});

test('Spanish: es-ES marks θ (th), other Spanish does not', () => {
  const es = LANGS.find(l => l.code === 'es')!;
  const th = (lang: string) => es.lines(cue('cerveza'), s({second: {lang, cc: false}}))![0]!.querySelectorAll('.th').length;
  assert.equal(th('es-ES'), 2);
  assert.equal(th('es'), 0);
});

test('Italian: l\'amico is one word; itVoiced switches s between vowels; IPA', () => {
  const it = LANGS.find(l => l.code === 'it')!;
  const rt = (text: string, o: Partial<Settings> = {}) => [...it.lines(cue(text), s(o))![0]!.querySelectorAll('rt')].map(r => r.textContent);
  assert.deepEqual(rt("l'amico [Risate]"), ['ラミコ']);
  assert.deepEqual(rt('casa'), ['カザ']);
  assert.deepEqual(rt('casa', {itVoiced: false}), ['カサ']);
  assert.deepEqual(rt('ciao', {kana: 'ipa'}), ['tʃao']);
  assert.deepEqual(rt('l’amico'), ['ラミコ']); // right single quotation mark
  assert.deepEqual(rt('È tardi'), ['エ', 'タルディ']); // capital with an accent
});

test('Hindi: Devanagari words get kana, [हँसी] / Latin / । stay plain, hiAsp off drops the ka class; IPA', () => {
  const hi = LANGS.find(l => l.code === 'hi')!;
  const line = (text: string, o: Partial<Settings> = {}) => hi.lines(cue(text), s(o))![0]!;
  const rt = (text: string, o: Partial<Settings> = {}) => [...line(text, o).querySelectorAll('rt')].map(r => r.textContent);
  assert.deepEqual(rt('आप [हँसी] Hello।'), ['アープ']);
  assert.equal(line('खाना').querySelectorAll('.ka').length, 1);
  assert.equal(line('खाना', {hiAsp: false}).querySelectorAll('.ka').length, 0);
  assert.equal(line('ठीक', {hiAsp: false}).querySelectorAll('.rs').length, 1);
  assert.deepEqual(rt('ठीक', {kana: 'ipa'}), ['ʈʰiːk']);
});

test('simple kana: l hiragana, r katakana, the l cue in hiragana; a short vowel before a voiced consonant has its kana in .lg', () => {
  const d2 = parseCmudict('light L AY1 T\nright R AY1 T\nbad B AE1 D\nbat B AE1 T\nbath B AE1 TH\nbutton B AH1 T AH0 N\n');
  const k: KanaCtx = {code: 'en', match: () => true, lines: (c, st) => kanaLines(c, st, {dict: d2, ranks: null})};
  const text = (w: string, o: Partial<Settings> = {}) => rubies(cueLines(cue(w), s({skip: 0, link: false, ...o}), k))[0]![1]!;
  assert.equal(text('light'), 'ならイㇳ', 'l: hiragana ら, with the hiragana cue な');
  assert.equal(text('right'), 'ウライㇳ');
  assert.equal(text('bad'), 'ベァㇳ゙');
  const lg = (w: string) => [...cueLines(cue(w), s({skip: 0}), k)[0]!.querySelectorAll('.lg')].map(e => e.textContent);
  assert.deepEqual([lg('bad'), lg('bat')], [['ァ'], []]);
  assert.equal(text('bath').at(-1), '\uE100', 'small す is a private-use glyph');
  assert.equal(text('button', {enCasualT: false}), 'バタン');
  assert.equal(text('button'), 'バッン', 'casual t is on by default');
  assert.equal(text('bad', {kana: 'ipa'}), 'bæd');
  const d3 = parseCmudict('tree T R IY1\n');
  const k3: KanaCtx = {code: 'en', match: () => true, lines: (c, st) => kanaLines(c, st, {dict: d3, ranks: null})};
  const tree = (o: Partial<Settings>) => rubies(cueLines(cue('tree'), s({skip: 0, link: false, ...o}), k3))[0]![1];
  assert.deepEqual([tree({}), tree({enCasualT: false})], ['チュィー', 'ㇳリー']);
});

test('British English: the kana, the IPA, the stretch and the casual t follow enAccent', () => {
  const d = parseCmudict('car K AA1 R\nhot HH AA1 T\ngo G OW1\nbath B AE1 TH\nbetter B EH1 T ER0\ntune T UW1 N\ncard K AA1 R D\n');
  const k: KanaCtx = {code: 'en', match: () => true, lines: (c, st) => kanaLines(c, st, {dict: d, ranks: null})};
  const text = (w: string, o: Partial<Settings> = {}) => rubies(cueLines(cue(w), s({skip: 0, link: false, ...o}), k))[0]![1]!;
  const uk = (w: string, o: Partial<Settings> = {}) => text(w, {enAccent: 'uk', ...o});
  assert.deepEqual(['car', 'hot', 'go', 'better'].map(w => [text(w), uk(w)]), [['カ〜', 'カー'], ['ハーㇳ', 'ホッ'], ['ゴウ', 'ゴウ'], ['ベラ〜', 'ベタ']]);
  assert.equal(uk('hot', {enCasualT: false}), 'ホㇳ');
  assert.equal(uk('bath'), 'バー\uE100');
  assert.equal(uk('tune'), 'チューン', 'casual: tj is チュ');
  assert.equal(uk('tune', {enCasualT: false}), 'ティューン');
  assert.deepEqual([uk('car', {kana: 'ipa'}), uk('hot', {kana: 'ipa', enCasualT: false}), uk('go', {kana: 'ipa'})], ['kɑː', 'hɒt', 'gəʊ']);
  assert.equal(text('car', {kana: 'ipa'}), 'kɑr', 'American IPA keeps the r');
  const lg = (w: string) => [...cueLines(cue(w), s({skip: 0, enAccent: 'uk'}), k)[0]!.querySelectorAll('.lg')].map(e => e.textContent);
  assert.deepEqual(lg('card'), ['ー'], 'the ー of a long vowel stretches before a voiced consonant');
});

test('Australian and Indian English: kana, IPA, the retroflex underline and the small る follow enAccent', () => {
  const d = parseCmudict('day D EY1\ngo G OW1\nnow N AW1\nbetter B EH1 T ER0\ntune T UW1 N\nvery V EH1 R IY0\nwet W EH1 T\nthree TH R IY1\nfeel F IY1 L\ndead D EH1 D\nwater W AO1 T ER0\n');
  const k: KanaCtx = {code: 'en', match: () => true, lines: (c, st) => kanaLines(c, st, {dict: d, ranks: null})};
  const text = (w: string, o: Partial<Settings>) => rubies(cueLines(cue(w), s({skip: 0, link: false, ...o}), k))[0]![1]!;
  const au = (w: string, o: Partial<Settings> = {}) => text(w, {enAccent: 'au', ...o});
  const ind = (w: string, o: Partial<Settings> = {}) => text(w, {enAccent: 'in', ...o});
  assert.deepEqual(['day', 'go', 'now'].map(w => au(w)), ['デァイ', 'ガウ', 'ナオ']);
  assert.deepEqual([au('better'), au('better', {enCasualT: false}), au('tune'), au('tune', {enCasualT: false})], ['ベラ', 'ベタ', 'チューン', 'ティューン'], 'casual: the flap and チュ');
  assert.deepEqual([au('day', {kana: 'ipa'}), au('go', {kana: 'ipa'})], ['dæɪ', 'gəʉ']);
  assert.deepEqual(['day', 'go', 'very', 'wet', 'three'].map(w => ind(w)), ['デー', 'ゴー', 'ウェリ', 'ウェㇳ', 'ㇳリー']);
  assert.equal(ind('feel'), 'ふィー\uE103', 'a clear l with no vowel: the private-use small る');
  assert.deepEqual([ind('wet', {kana: 'ipa'}), ind('three', {kana: 'ipa'}), ind('very', {kana: 'ipa'})], ['ʋɛʈ', 't̪ɾiː', 'ʋɛɾi']);
  const rs = (w: string) => [...cueLines(cue(w), s({skip: 0, enAccent: 'in'}), k)[0]!.querySelectorAll('.rs')].map(e => e.textContent);
  assert.deepEqual([rs('day'), rs('wet'), rs('three')], [['デ'], ['ㇳ'], []], 'retroflex t d underlined, dental th not');
  const dead = cueLines(cue('dead'), s({skip: 0, enAccent: 'in'}), k)[0]!.querySelector('rt span')!;
  assert.deepEqual([...dead.children].map(e => [e.className, e.textContent]), [['lg rs', 'デ'], ['rs', 'ㇳ゙']], 'stretched and underlined at once');
  const lv = (w: string, a: Settings['enAccent']) => [...cueLines(cue(w), s({skip: 0, enAccent: a}), k)[0]!.querySelectorAll('rt > span')].map(e => e.className);
  assert.deepEqual([lv('water', 'uk'), lv('water', 'in')], [['l3', 'l1'], ['l3', 'l3']], 'Indian: syllable-timed, no weak syllable in a strong word');
});
