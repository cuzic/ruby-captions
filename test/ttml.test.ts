import {test} from 'vitest';
import assert from 'node:assert/strict';
import {parseTtml} from '../lib/ttml';

// Same shape as Prime Video's TTMLv2 (styles s5-s7 mark the ruby); the wording is made up.
const SAMPLE = `<?xml version="1.0" encoding="utf-8" standalone="no"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:tts="http://www.w3.org/ns/ttml#styling" ttp:version="2" xml:lang="jp">
 <head><styling>
   <style tts:textAlign="center" xml:id="s1"></style>
   <style tts:textAlign="start" xml:id="s2"></style>
   <style tts:ruby="container" xml:id="s5"></style>
   <style tts:ruby="base" xml:id="s6"></style>
   <style tts:ruby="text" tts:rubyPosition="before" xml:id="s7"></style>
   <style tts:ruby="text" tts:rubyPosition="after" xml:id="s9"></style>
 </styling></head>
 <body region="r" xml:space="preserve">
  <div>
   <p begin="00:09:22.833" end="00:09:25.125" style="s1"><span style="s2"><span style="s5"><span style="s6">挨拶</span><span style="s7">あいさつ</span></span>すらしない</span></p>
   <p begin="00:07:59.291" end="00:08:03.208" style="s1"><span style="s2">置いたら すぐに &amp; 戻れ<br />天気が荒れそうだ</span></p>
   <p begin="00:29:34.375" end="00:29:39.583"><span style="s2">“<span style="s5"><span style="s6">分析</span><span style="s9">ＴＨＥＡ</span></span>”</span></p>
   <p begin="00:30:00.000" end="00:30:01.000"> </p>
  </div>
 </body>
</tt>`;

test('Prime TTMLv2: cues in time order, <br/> lines, entities, ruby', () => {
  const c = parseTtml(SAMPLE);
  assert.equal(c.length, 3);
  assert.deepEqual(c[0], {start: 479.291, end: 483.208, lines: [[{text: '置いたら すぐに & 戻れ'}], [{text: '天気が荒れそうだ'}]]});
  assert.deepEqual(c[1]!.lines, [[{base: '挨拶', rt: 'あいさつ'}, {text: 'すらしない'}]]);
  assert.equal(c[1]!.start, 562.833);
  assert.deepEqual(c[2]!.lines, [[{text: '“'}, {base: '分析', rt: 'ＴＨＥＡ'}, {text: '”'}]]);
});

test('DFXP: ticks, offsets, dur and tts:ruby on the span', () => {
  const c = parseTtml(`<tt ttp:tickRate="10000000"><body><div>
<p begin="15000000t" end="30000000t">Hello<br/>there</p>
<p begin="5s" dur="500ms"><span tts:ruby="container"><span tts:ruby="base">東京</span><span tts:ruby="text">とうきょう</span></span></p>
<p begin="00:00:10:15" end="00:00:11.000">frames</p>
</div></body></tt>`);
  assert.deepEqual(c.map(x => [x.start, x.end]), [[1.5, 3], [5, 5.5], [10.5, 11]]);
  assert.deepEqual(c[0]!.lines, [[{text: 'Hello'}], [{text: 'there'}]]);
  assert.deepEqual(c[1]!.lines, [[{base: '東京', rt: 'とうきょう'}]]);
});
