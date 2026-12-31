import {test} from 'vitest';
import assert from 'node:assert/strict';
import {AdGap} from '../lib/ads';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

// Prime, as seen: the title 6452 s; a 80 s preroll makes the video 6532 s, a 33 s break later 6565 s
test('the ads before now: the duration over the title, finer from the clock ticks while the duration holds', () => {
  const a = new AdGap();
  assert.equal(a.get(6532, 6452), 80);
  assert.equal(a.get(6532, 0), 0); // the title's length unknown
  a.see('0:00:41', 121.3, 6532); // shown: not a tick yet
  assert.equal(a.get(6532, 6452), 80);
  a.see('0:00:42', 122.35, 6532); // a tick 0.18 s late
  near(a.get(6532, 6452), 80.35);
  a.see('0:00:43', 123.17, 6532); // a later tick that came sooner: closer to the truth
  near(a.get(6532, 6452), 80.17);
  a.see('0:00:44', 124.4, 6532); // late again: kept
  near(a.get(6532, 6452), 80.17);
  a.see('', 125, 6532); a.see('0:28:30', 1790.17, 6532); // hidden, then shown after a seek: not ticks
  near(a.get(6532, 6452), 80.17);
  assert.equal(a.get(6565, 6452), 113); // an ad break since, with the controls hidden: the duration says
  a.see('0:28:31', 1824.2, 6565);
  near(a.get(6565, 6452), 113.2);
  a.see('0:10:00', 713.2, 6565); a.see('0:10:01', 681.2, 6565); // Prime's own seek back before that break
  near(a.get(6565, 6452), 80.2);
});
