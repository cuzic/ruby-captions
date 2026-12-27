// node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const {parseVtt, activeCues, repeatCues, overlapText} = require('../extension/vtt.js');

// Same shape as Netflix webvtt-lssdh-ios8 files; the wording is made up.
const SAMPLE = `WEBVTT

NOTE Netflix
NOTE Profile: webvtt-lssdh-ios8

NOTE SegmentIndex
NOTE Segment=596.554 38109@499 182
NOTE /SegmentIndex

1
00:00:09.676 --> 00:00:16.057 position:50.00%,middle align:middle size:80.00% line:79.33%
<c.japanese><c.bg_transparent>&lrm;一行目です</c.bg_transparent></c.japanese>
<c.japanese><c.bg_transparent>&lrm;二行目 &amp; 記号</c.bg_transparent></c.japanese>

2
00:05:04.178 --> 00:05:06.097 position:50.00%,middle align:middle size:80.00% line:84.67%
<c.japanese><c.bg_transparent>&lrm;本を</c.bg_transparent></c.japanese><c.japanese><c.bg_transparent>&lrm;<c.bg_transparent>賭</c.bg_transparent><c.bg_transparent>(か)</c.bg_transparent></c.bg_transparent></c.japanese><c.japanese><c.bg_transparent>&lrm;けて走る</c.bg_transparent></c.japanese>

3
00:05:05.000 --> 00:05:07.000
<c>同時に出る(笑)</c>

4
01:02.500 --> 01:03.000
<i>-Hello.</i>
-Hi.
`;

test('parses times, skips NOTE blocks, sorts by start', () => {
  const cues = parseVtt(SAMPLE);
  assert.deepEqual(cues.map(c => [c.start, c.end]), [[9.676, 16.057], [62.5, 63], [304.178, 306.097], [305, 307]]);
});

test('keeps line breaks, strips tags and decodes entities', () => {
  const [c] = parseVtt(SAMPLE);
  assert.deepEqual(c.lines, [[{text: '一行目です'}], [{text: '二行目 & 記号'}]]);
  assert.deepEqual(parseVtt(SAMPLE)[1].lines, [[{text: '-Hello.'}], [{text: '-Hi.'}]]);
});

test('turns Netflix ruby into {base, rt}', () => {
  const c = parseVtt(SAMPLE)[2];
  assert.deepEqual(c.lines, [[{text: '本を'}, {base: '賭', rt: 'か'}, {text: 'けて走る'}]]);
});

test('parentheses that are not ruby stay text', () => {
  assert.deepEqual(parseVtt(SAMPLE)[3].lines, [[{text: '同時に出る(笑)'}]]);
});

test('activeCues finds overlapping cues', () => {
  const cues = parseVtt(SAMPLE);
  assert.deepEqual(activeCues(cues, 305.5).map(c => c.start), [304.178, 305]);
  assert.deepEqual(activeCues(cues, 20), []);
  assert.deepEqual(activeCues(cues, 9.676).map(c => c.start), [9.676]);
});

test('demo.vtt parses and loops', () => {
  const cues = parseVtt(require('node:fs').readFileSync(`${__dirname}/../extension/demo.vtt`, 'utf8'));
  assert.equal(cues.length, 8);
  assert.ok(cues.at(-1).end <= 40);
  const all = repeatCues(cues, 40, 120);
  assert.equal(all.length, 24);
  assert.deepEqual([all[8].start, all[8].lines], [40, cues[0].lines]);
  assert.equal(activeCues(all, 81)[0].lines[0][0].text, 'Look at that cat in the kitchen.');
});

test('overlapText joins the cues that overlap in time, ruby as its base', () => {
  const ja = [{start: 0, end: 2, lines: [[{text: 'いち'}]]}, {start: 2, end: 4, lines: [[{base: '二', rt: 'に'}, {text: 'です'}], [{text: '続き'}]]}, {start: 5, end: 6, lines: [[{text: 'ご'}]]}];
  assert.equal(overlapText(ja, {start: 1.5, end: 3}), 'いち 二です 続き');
  assert.equal(overlapText(ja, {start: 4, end: 5}), '');
});
