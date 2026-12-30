// Korean hanja (lib/ko-hanja/): the same output as the spike it was ported from, the cue positions, the forms shown.
import {test} from 'vitest';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipText, parseKoHanja, type KoHanjaTexts} from '../lib/ko-hanja/data';
import {convertCues, convertLine} from '../lib/ko-hanja/convert';
import {findNames} from '../lib/ko-hanja/a';
import {inKatakana} from '../lib/ko-hanja/b';
import {hanjaGlyph} from '../lib/ko-hanja/glyph';
import {koWanted} from '../lib/wanted';
import {parseVtt} from '../lib/vtt';

const texts: KoHanjaTexts = Object.fromEntries(await Promise.all(['ko', 'hj', 'freq', 'chars'].map(async f =>
  [f, await gunzipText(new Uint8Array(readFileSync(`assets/ko/${f}.tsv.gz`)))]))) as never;
const full = await parseKoHanja(texts);
const gold = readFileSync('tools/ko-hanja-gold.tsv', 'utf8').trim().split('\n').filter(l => l[0] !== '#').map(l => l.split('\t') as [string, string, string, string, string, string, string, string]);

// test/ko-hanja-spike.tsv: the spike's combo.ts in the same setup on the same lines (tools/ko-hanja-check.ts --spike). Checked the same way outside
// this repository on all 6,814 lines of the spike's docs.json and its 150 real subtitle lines (OPUS, not to be copied here): no line differs.
test('the same lines as the spike, from the whole tables and from the rows the lines can look up', async () => {
  const spike = new Map(readFileSync('test/ko-hanja-spike.tsv', 'utf8').trim().split('\n').filter(l => l[0] !== '#').map(l => { const [id, a, b] = l.split('\t') as [string, string, string]; return [id, [a, b]]; }));
  const docs = new Map<string, string[]>();
  for (const [, , , ko, , , doc, line] of gold) (docs.get(doc) ?? docs.set(doc, []).get(doc)!)[+line] = ko;
  const kept = await parseKoHanja(texts, koWanted(gold.map(r => r[3])), 15);
  assert.ok(kept.cand.size < full.cand.size / 20, `kept ${kept.cand.size} of ${full.cand.size}`);
  for (const d of [full, kept]) {
    const names = new Map([...docs].map(([k, ls]) => [k, findNames(d, ls.join('\n'))]));
    assert.equal(spike.size, 664);
    for (const k of [0, 1]) { // with the line's Japanese, with an empty one (the dictionary alone)
      const out = (ko: string, ja: string, doc: string) => convertLine(d, ko, k ? ' ' : ja, names.get(doc));
      assert.deepEqual(gold.filter(([id, , , ko, ja, , doc]) => out(ko, ja, doc) !== spike.get(id)![k]).map(([id, , , ko, ja, , doc]) => `${id} ${out(ko, ja, doc)} (spike ${spike.get(id)![k]})`), []);
    }
  }
});

const cues = (vtt: string) => parseVtt('WEBVTT\n\n' + vtt);
test('cues: where each hanja goes, and only with a Japanese subtitle', async () => {
  const ko = cues('00:00:01.000 --> 00:00:03.000\n학교에서 만나자\n- 사기 당했어?\n\n00:00:05.000 --> 00:00:06.000\n학교에서');
  const ja = cues('00:00:01.000 --> 00:00:03.000\n学校で会おう。 詐欺に遭ったの？\n\n00:00:02.900 --> 00:00:05.050\n[笑い声] 学校');
  const [a, b] = await convertCues(ko, {ja}, full);
  assert.deepEqual(a!.lines[0]!.map((h, p) => `${p}${h!.ch}${h!.how}`).filter(Boolean), ['0學ja', '1校ja']);
  assert.deepEqual(a!.lines[1]!.map((h, p) => `${p}${h!.ch}${h!.how}`).filter(Boolean), ['2詐ja', '3欺ja', '5當ja']); // after "- "; 當했어 is right too (its gloss 遭う)
  // the second Japanese cue only touches it (50 ms, under 30 % of 1 s): no Japanese line, only what the dictionary is sure of
  assert.deepEqual(b!.lines[0]!.map((h, p) => `${p}${h!.ch}${h!.how}`).filter(Boolean), ['0學dict', '1校dict']);
  assert.deepEqual((await convertCues(ko, {}, full)).map(c => c.lines.flat().filter(Boolean)), [[], []]);
});

test('names in katakana stay Hangul', () => {
  for (const [w, k] of [['철수', 'チョルス'], ['재석', 'ジェソク'], ['연수', 'ヨンス'], ['장미', 'チャンミ'], ['명관', 'ミョングァン'], ['성공', 'ソンゴン'], ['사인', 'サイン'], ['이순신', 'イ・スンシン'], ['아파트', 'アパート'], ['지수', 'ジス']] as const)
    assert.ok(inKatakana(w, k), w + k);
  assert.ok(!inKatakana('사기', 'サッカー'));
  assert.ok(!inKatakana('의사', 'ドア'));
});

test('hanja forms: shinjitai, simplified, Taiwan', () => {
  const f = (h: string) => (['jp', 'hans', 'hant'] as const).map(x => hanjaGlyph(full, h, x)).join(' ');
  assert.equal(f('學校'), '学校 学校 學校');
  assert.equal(f('醫師'), '医師 医师 醫師');
  assert.equal(f('敎室'), '教室 教室 教室'); // the Korean form is not Taiwan's
  assert.equal(f('硏究'), '研究 研究 研究');
  assert.equal(f('爲'), '為 为 為');
  assert.equal(f('\uF914'), '楽 乐 樂'); // a compatibility ideograph (樂)
  assert.equal(f('媤'), '媤 媤 媤'); // made in Korea: shown as it is
});
