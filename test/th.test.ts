import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {parseThData, thCut, thKana, thLine, thReadText, thRuby, thSpell} from '../lib/th';
import {thLines} from '../lib/render';
import {LANGS, langFor} from '../lib/langs';
import {parseVtt} from '../lib/vtt';
import {DEFAULTS, type Settings} from '../lib/settings';

Object.assign(globalThis, {document: parseHTML('<html><body></body></html>').document});
const E = '\uE000', J = '\u2062', H = '\u2063'; // the marker, one J per kana after the first, one H per ʰ
const data = parseThData(readFileSync('assets/th/words.txt', 'utf8'), readFileSync('assets/th/exc.tsv', 'utf8'));
const rule = (w: string) => thSpell(w)?.join(' ');
const run = (w: string) => thReadText(w, data);
const kana = (w: string) => thRuby(w, data, false).flatMap(x => x.syl).map(s => s.kana).join(' ');
const check = (f: (w: string) => string | null | undefined, cases: [string, string][]) =>
  assert.deepEqual(cases.filter(([w, want]) => f(w) !== want).map(([w, want]) => `${w}: ${f(w)} (want ${want})`), []);

test('tools/th-gold.tsv (the table of the research note): IPA and kana of every word, by the whole path of the extension', () => {
  const gold = readFileSync('tools/th-gold.tsv', 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t') as [string, string, string]);
  assert.ok(gold.length >= 26);
  check(run, gold.map(([w, ipa]) => [w, ipa]));
  check(kana, gold.map(([w, , k]) => [w, k]));
});

test('the tone line: U+E000, kana with ʰ, U+2062 per kana after the first, U+2063 per ʰ, Chao letters (rising ˩˦)', () => {
  assert.equal(thLine('クʰラㇷ\u309A', '˦˥'), `${E}クʰラㇷ\u309A${J}${J}${H}˦˥`);
  assert.equal(thLine('カʰ', '˥˩'), `${E}カʰ${H}˥˩`);
  assert.equal(thLine('ノム', '˩˩˦'), `${E}ノム${J}˩˦`);
  assert.equal(thLine('ワㇳ', '˨˩'), `${E}ワㇳ${J}˨˩`);
  assert.equal(thLine('ア', '˧'), `${E}ア˧`);
  assert.deepEqual(thKana('ขอบ', data).map(x => x.kana), [`${E}コʰーㇷ\u309A${J}${J}${H}˨˩`]);
  assert.deepEqual(thKana('ขนม', data).map(x => x.kana), [`${E}カʰ${H}˨˩`, `${E}ノム${J}˩˦`]);
  assert.deepEqual(thKana('ขนม', data, false).map(x => x.kana), ['カʰ', 'ノム']); // thTone off: the kana alone
  assert.equal(thKana('เขียว', data)[0]!.kana, `${E}キʰアオ${J}${J}${H}˩˦`);
});

test('consonant classes: the tone of a live and of a dead short syllable tells mid, high and low apart', () => {
  const MID = 'กจฎฏดตบปอ', HIGH = 'ขฃฉฐถผฝศษสห';
  const LOW = 'คฅฆงชซฌญฑฒณทธนพฟภมยรลวฬฮ';
  const bad: string[] = [];
  for (const c of [...MID, ...HIGH, ...LOW]) {
    // กา live, กะ dead short (a ʔ ends the word): mid ˧ ˨˩, high ˩˩˦ ˨˩, low ˧ ˦˥. (ห and อ before a vowel mark are the initial itself; ร ว ล ย ญ ง ม น take the same vowels.)
    const live = rule(c + 'า')?.split(' ').at(-1), dead = rule(c + 'ะ')?.split(' ').at(-1);
    const want = MID.includes(c) ? ['˧', '˨˩'] : HIGH.includes(c) ? ['˩˩˦', '˨˩'] : ['˧', '˦˥'];
    if (live !== want[0] || dead !== want[1]) bad.push(`${c}: ${live} ${dead}`);
  }
  assert.deepEqual(bad, []);
});

test('initial and final consonants (the table of the note)', () => {
  const ini: [string, string][] = [['ก', 'k'], ['ข', 'kʰ'], ['ฃ', 'kʰ'], ['ค', 'kʰ'], ['ฅ', 'kʰ'], ['ฆ', 'kʰ'], ['ง', 'ŋ'], ['จ', 't͡ɕ'], ['ฉ', 't͡ɕʰ'], ['ช', 't͡ɕʰ'], ['ฌ', 't͡ɕʰ'], ['ซ', 's'], ['ศ', 's'], ['ษ', 's'], ['ส', 's'],
    ['ญ', 'j'], ['ย', 'j'], ['ฎ', 'd'], ['ด', 'd'], ['ฏ', 't'], ['ต', 't'], ['ฐ', 'tʰ'], ['ฑ', 'tʰ'], ['ฒ', 'tʰ'], ['ถ', 'tʰ'], ['ท', 'tʰ'], ['ธ', 'tʰ'], ['ณ', 'n'], ['น', 'n'], ['บ', 'b'], ['ป', 'p'],
    ['ผ', 'pʰ'], ['พ', 'pʰ'], ['ภ', 'pʰ'], ['ฝ', 'f'], ['ฟ', 'f'], ['ม', 'm'], ['ร', 'r'], ['ล', 'l'], ['ฬ', 'l'], ['ว', 'w'], ['ห', 'h'], ['ฮ', 'h'], ['อ', 'ʔ']];
  check(c => rule(c + 'า')?.split(' ')[0], ini);
  const fin: [string, string][] = [['ก', 'k̚'], ['ข', 'k̚'], ['ค', 'k̚'], ['ฆ', 'k̚'], ['ง', 'ŋ'], ['จ', 't̚'], ['ช', 't̚'], ['ซ', 't̚'], ['ด', 't̚'], ['ต', 't̚'], ['ถ', 't̚'], ['ท', 't̚'], ['ธ', 't̚'], ['ศ', 't̚'], ['ษ', 't̚'], ['ส', 't̚'],
    ['ญ', 'n'], ['ณ', 'n'], ['น', 'n'], ['ร', 'n'], ['ล', 'n'], ['ฬ', 'n'], ['บ', 'p̚'], ['ป', 'p̚'], ['พ', 'p̚'], ['ฟ', 'p̚'], ['ภ', 'p̚'], ['ม', 'm'], ['ย', 'j'], ['ว', 'w']];
  check(c => rule('กา' + c)?.split(' ')[2], fin);
});

test('the tone table: every cell (class x live / dead short / dead long x mark)', () => {
  const t = (w: string) => rule(w)?.split(' ').at(-1);
  // mid (ก): live ˧, dead short ˨˩, dead long ˨˩; ่ ˨˩, ้ ˥˩, ๊ ˦˥, ๋ ˩˩˦
  check(t, [['กา', '˧'], ['กะ', '˨˩'], ['กาก', '˨˩'], ['ก่า', '˨˩'], ['ก้า', '˥˩'], ['ก๊า', '˦˥'], ['ก๋า', '˩˩˦'], ['กาน', '˧'], ['ก่าก', '˨˩'], ['ก้าม', '˥˩']]);
  // high (ข): live ˩˩˦, dead ˨˩; ่ ˨˩, ้ ˥˩
  check(t, [['ขา', '˩˩˦'], ['ขะ', '˨˩'], ['ขาด', '˨˩'], ['ขาน', '˩˩˦'], ['ข่า', '˨˩'], ['ข้า', '˥˩'], ['ขั้น', '˥˩']]);
  // low (ค): live ˧, dead short ˦˥, dead long ˥˩; ่ ˥˩, ้ ˦˥
  check(t, [['คา', '˧'], ['คะ', '˦˥'], ['คาด', '˥˩'], ['คัด', '˦˥'], ['คาน', '˧'], ['ค่า', '˥˩'], ['ค้า', '˦˥'], ['ค่าด', '˥˩']]);
  // a short vowel with a live ending is live; a long vowel with a stop ending is dead
  check(t, [['กัน', '˧'], ['กาย', '˧'], ['กิก', '˨˩'], ['กีก', '˨˩'], ['คุณ', '˧'], ['คูด', '˥˩']]);
});

test('segmentation: the fewest dictionary words', () => {
  assert.deepEqual(thCut('อะไรนะ', data), ['อะไร', 'นะ']);
  assert.deepEqual(thCut('เกิดอะไรขึ้น', data), ['เกิด', 'อะไร', 'ขึ้น']);
  assert.deepEqual(thCut('ไม่เป็นไร', data), ['ไม่', 'เป็น', 'ไร']);
  assert.deepEqual(thCut('ขอบคุณครับ', data), ['ขอบ', 'คุณ', 'ครับ']);
  assert.equal(thCut('ขอบคุณครับ', data).join(''), 'ขอบคุณครับ');
  check(run, [['อะไรนะ', 'ʔ a ˨˩ r a j ˧ n a ʔ ˦˥'], ['เกิดอะไรขึ้น', 'k ɤː t̚ ˨˩ ʔ a ˨˩ r a j ˧ kʰ ɯ n ˥˩'], ['ไม่เป็นไร', 'm a j ˥˩ p e n ˧ r a j ˧']]);
  // letters no word covers are one chunk, read by the rules; a word that cannot be read gets no kana
  assert.deepEqual(thCut('กขคงฉซ', {...data, words: new Set(), max: 0}), ['กขคงฉซ']);
  assert.deepEqual(thKana('ะะ', data), []);
});

test('ๆ repeats the reading of the word before it', () => {
  const r = thRuby('เด็กๆ', data, false);
  assert.deepEqual(r.map(x => x.text), ['เด็ก', 'ๆ']);
  assert.deepEqual(r[1]!.syl, r[0]!.syl);
  assert.deepEqual(r[0]!.syl.map(x => x.kana), ['デㇰ']);
  assert.deepEqual(thRuby('ๆ', data), [{text: 'ๆ', syl: []}]); // nothing before it: plain
});

test('์ (garan): the letter is silent, and a consonant before it with no vowel after a final', () => {
  check(rule, [['จันทร์', 't͡ɕ a n ˧'], ['ศาสตร์', 's aː t̚ ˨˩'], ['พิมพ์', 'pʰ i m ˧'], ['สิทธิ์', 's i t̚ ˨˩'], ['ศักดิ์', 's a k̚ ˨˩'], ['ฟอร์ม', 'f ɔː m ˧'], ['เซิร์ฟ', 's ɤː p̚ ˥˩']]);
});

test('รร, ห before a low sonorant, อย, ฤ', () => {
  check(rule, [['ธรรม', 'tʰ a m ˧'], ['กรรม', 'k a m ˧'], ['บรรจุ', 'b a n ˧ t͡ɕ u ʔ ˨˩'], ['สรร', 's a n ˩˩˦']]);
  check(rule, [['หมา', 'm aː ˩˩˦'], ['หนึ่ง', 'n ɯ ŋ ˨˩'], ['ไหม', 'm a j ˩˩˦'], ['ใหญ่', 'j a j ˨˩'], ['หวัง', 'w a ŋ ˩˩˦'], ['หลาย', 'l aː j ˩˩˦'], ['หก', 'h o k̚ ˨˩'], ['หวง', 'h u a̯ ŋ ˩˩˦']]);
  check(rule, [['อย่า', 'j aː ˨˩'], ['อยู่', 'j uː ˨˩'], ['อย่าง', 'j aː ŋ ˨˩'], ['อยาก', 'j aː k̚ ˨˩']]);
  check(rule, [['ฤดู', 'r ɯ ˦˥ d uː ˧'], ['อังกฤษ', 'ʔ a ŋ ˧ k r i t̚ ˨˩']]);
});

test('the unwritten a, and the class a low sonorant takes from the consonant before it', () => {
  check(rule, [['ตลาด', 't a ˨˩ l aː t̚ ˨˩'], ['สบาย', 's a ˨˩ b aː j ˧'], ['สนุก', 's a ˨˩ n u k̚ ˨˩'], ['ขนม', 'kʰ a ˨˩ n o m ˩˩˦'], ['สเปน', 's a ˨˩ p eː n ˧'], ['ตลอด', 't a ˨˩ l ɔː t̚ ˨˩'], ['ผลิต', 'pʰ l i t̚ ˨˩']]);
  assert.deepEqual(thKana('ตลาด', data).map(x => x.level), [1, 2]); // the unwritten a is level 1
  assert.deepEqual(thKana('ครับ', data).map(x => x.level), [2]);
  assert.equal(rule('ปลา'), 'p l aː ˧'); // a real cluster is not an unwritten a
});

test('vowels of the table (C = ก, F = ง or ด)', () => {
  check(rule, [['กะ', 'k a ʔ ˨˩'], ['กัง', 'k a ŋ ˧'], ['กา', 'k aː ˧'], ['กิ', 'k i ʔ ˨˩'], ['กี', 'k iː ˧'], ['กึ', 'k ɯ ʔ ˨˩'], ['กือ', 'k ɯː ˧'], ['กุ', 'k u ʔ ˨˩'], ['กู', 'k uː ˧'],
    ['เกะ', 'k e ʔ ˨˩'], ['เก็ด', 'k e t̚ ˨˩'], ['เก', 'k eː ˧'], ['แกะ', 'k ɛ ʔ ˨˩'], ['แก็ด', 'k ɛ t̚ ˨˩'], ['แก', 'k ɛː ˧'], ['โกะ', 'k o ʔ ˨˩'], ['โก', 'k oː ˧'], ['กด', 'k o t̚ ˨˩'], ['โกด', 'k oː t̚ ˨˩'],
    ['เกาะ', 'k ɔ ʔ ˨˩'], ['ก็อด', 'k ɔ t̚ ˨˩'], ['กอ', 'k ɔː ˧'], ['เกอะ', 'k ɤ ʔ ˨˩'], ['เกอ', 'k ɤː ˧'], ['เกิด', 'k ɤː t̚ ˨˩'], ['เกีย', 'k i a̯ ˧'], ['เกียะ', 'k i a̯ ʔ ˨˩'], ['เกือ', 'k ɯ a̯ ˧'], ['กัว', 'k u a̯ ˧'], ['กวด', 'k u a̯ t̚ ˨˩'],
    ['กำ', 'k a m ˧'], ['ไก', 'k a j ˧'], ['ใก', 'k a j ˧'], ['กัย', 'k a j ˧'], ['กาย', 'k aː j ˧'], ['กอย', 'k ɔː j ˧'], ['เกย', 'k ɤː j ˧'], ['กุย', 'k u j ˧'], ['โกย', 'k oː j ˧'], ['กวย', 'k u a̯ j ˧'], ['เกือย', 'k ɯ a̯ j ˧'],
    ['กิว', 'k i w ˧'], ['เกว', 'k eː w ˧'], ['แกว', 'k ɛː w ˧'], ['กาว', 'k aː w ˧'], ['เกา', 'k a w ˧'], ['เกียว', 'k i a̯ w ˧']]);
});

test('clusters, silent ร, ทร', () => {
  check(rule, [['ครับ', 'kʰ r a p̚ ˦˥'], ['กลาง', 'k l aː ŋ ˧'], ['ความ', 'kʰ w aː m ˧'], ['ตรง', 't r o ŋ ˧'], ['ปรับ', 'p r a p̚ ˨˩'], ['พลัง', 'pʰ l a ŋ ˧'], ['ขวา', 'kʰ w aː ˩˩˦'], ['จริง', 't͡ɕ i ŋ ˧'], ['สร้าง', 's aː ŋ ˥˩'], ['ทราบ', 's aː p̚ ˥˩'], ['ศรี', 's iː ˩˩˦'], ['แปล', 'p l ɛː ˧'], ['ใกล้', 'k l a j ˥˩'], ['พร', 'pʰ ɔː n ˧']]);
});

test('the kana of the research note: the vowel row, ʰ after the first kana, ー, w and the rs underline', () => {
  const k = (w: string) => thKana(w, data, false).map(x => x.kana).join(' ');
  const rs = (w: string) => thKana(w, data, false).map(x => x.cls).join(' ');
  check(k, [['ครับ', 'クʰラㇷ\u309A'], ['ค่ะ', 'カʰ'], ['เมือง', 'ムアン'], ['เธอ', 'トʰー'], ['หิว', 'ヒウ'], ['เขา', 'カʰオ'], ['ขาว', 'カʰーオ'], ['แมว', 'メーオ'], ['ตัว', 'トゥア'], ['เรียน', 'リアン'], ['สัตว์', 'サㇳ'], ['ความ', 'クʰワーム'], ['ปลา', 'プラー'], ['ตรง', 'トロン'], ['ไม่', 'マイ'], ['ง่าย', 'ガーイ']]);
  check(rs, [['เมือง', 'rs'], ['เธอ', 'rs'], ['หนึ่ง', 'rs'], ['เงิน', 'rs'], ['ตัว', ''], ['เรียน', ''], ['ครับ', '']]);
});

test('the IPA display: phones and the tone of WikiPron joined', () => {
  assert.equal(thKana('ครับ', data)[0]!.ipa, 'kʰrap̚˦˥');
  assert.equal(thKana('เขียว', data)[0]!.ipa, 'kʰia̯w˩˩˦');
});

const cue = (text: string) => parseVtt(`WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\n${text}\n`)[0]!;
test('lines: one ruby per word with a span per syllable; [หัวเราะ], English, digits and ๆ without a reading stay plain', () => {
  const rt = (text: string, o: Partial<Settings> = {}) => [...thLines(cue(text), {...DEFAULTS, ...o} as Settings, data)[0]!.querySelectorAll('ruby')].map(r => [r.firstChild!.textContent, r.querySelector('rt')!.textContent]);
  assert.deepEqual(rt('ขอบคุณครับ [หัวเราะ] OK 3'), [['ขอบ', `${E}コʰーㇷ\u309A${J}${J}${H}˨˩`], ['คุณ', `${E}クʰン${J}${H}˧`], ['ครับ', `${E}クʰラㇷ\u309A${J}${J}${H}˦˥`]]);
  assert.ok(thLines(cue('ครับ [หัวเราะ] OK'), DEFAULTS as Settings, data)[0]!.textContent!.includes('[หัวเราะ] OK'));
  assert.deepEqual(rt('ไม่', {thTone: false}), [['ไม่', 'マイ']]);
  assert.deepEqual(rt('ไม่', {kana: 'ipa'}), [['ไม่', `maj˥˩`]]);
  const spans = (o: Partial<Settings>) => [...thLines(cue('อะไร เมือง'), {...DEFAULTS, ...o} as Settings, data)[0]!.querySelectorAll('rt span')].map(s => s.className);
  assert.deepEqual(spans({}), ['l2', 'l2', 'l2 rs']); // อะ is a written a: level 2 (only an unwritten a is level 1); ライ; ムアン underlined
  assert.deepEqual(spans({thTone: false}), ['l2', 'l2', 'l2 rs']);
});

test('registered for th and th-TH, not for others', () => {
  assert.equal(langFor('th')?.code, 'th');
  assert.equal(langFor('th-TH')?.code, 'th');
  assert.equal(langFor('tha'), undefined);
  assert.ok(LANGS.some(l => l.code === 'th'));
});

test('review fixes: no boundary before a mark or after a vowel written first; one-letter words are not words', () => {
  for (const w of ['เฮ้', 'จอห์น', 'โอ๊ะ', 'ไมค์', 'แจ็ค', 'ไมเคิล', 'ชาร์ลี', 'อื้ม', 'เอ้า']) {
    const cut = thCut(w, data);
    assert.equal(cut.join(''), w);
    assert.ok(cut.every(x => !/^[\u0E30-\u0E3A\u0E45\u0E47-\u0E4E]/.test(x) && !/[เแโใไ]$/.test(x)), `${w}: ${cut.join('/')}`);
  }
  assert.deepEqual(thCut('ชม', data), ['ชม']);
  assert.deepEqual(thCut('คน', data), ['คน']);
  assert.ok(![...data.words].some(w => w.length === 1) && ![...data.exc.keys()].some(w => w.length === 1));
  for (const w of ['มิส', 'เคน', 'ขออภัย']) assert.ok(thCut(w, data).every(x => x.length > 1), w);
  assert.ok(thRuby('พอตเตอร์', data).every(x => x.syl.length)); // the stray ต joins the word before it
});

test('review fixes: words whose reading has no kana still get ruby (an exception only with a reading kana can write)', () => {
  for (const w of ['บอส', 'บอล', 'เอส', 'เชฟ', 'ชีส', 'คริสต์มาส']) assert.ok(thRuby(w, data).every(x => x.syl.length), w);
});

test('review fixes: ์ keeps a consonant that is not a final after a vowel (วงศ์ ประสงค์ หงส์ ณรงค์)', () => {
  check(rule, [['วงศ์', 'w o ŋ ˧'], ['ประสงค์', 'p r a ˨˩ s o ŋ ˩˩˦'], ['หงส์', 'h o ŋ ˩˩˦'], ['ณรงค์', 'n a ˦˥ r o ŋ ˧'], ['จันทร์', 't͡ɕ a n ˧'], ['ศาสตร์', 's aː t̚ ˨˩']]);
});

test('review fixes: C+ว after a vowel written first, ผร not a cluster after it, เหว', () => {
  check(rule, [['แขวน', 'kʰ w ɛː n ˩˩˦'], ['แกว่ง', 'k w ɛː ŋ ˨˩'], ['เคว้ง', 'kʰ w eː ŋ ˦˥'], ['เหว', 'h eː w ˩˩˦'], ['แผ่รังสี', 'pʰ ɛː ˨˩ r a ŋ ˧ s iː ˩˩˦']]);
});

test('review fixes: level 1 only for an unwritten a; ๆ after a space repeats the word before it', () => {
  assert.deepEqual(thKana('อะไร', data).map(x => x.level), [2, 2]);
  assert.deepEqual(thKana('ขนม', data).map(x => x.level), [1, 2]);
  const d = thLines(cue('ดี ๆ'), DEFAULTS as Settings, data)[0]!;
  const rts = [...d.querySelectorAll('rt')].map(r => r.textContent);
  assert.equal(rts.length, 2);
  assert.equal(rts[0], rts[1]);
});
