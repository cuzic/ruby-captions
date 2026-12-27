import {test} from 'vitest';
import assert from 'node:assert/strict';
import {NONE, pinchMove, pinchStart} from '../lib/zoom';

const box = {left: 0, top: 0, width: 800, height: 400};

test('spreading the fingers zooms about their midpoint', () => {
  const p = pinchStart(NONE, box, {x: 350, y: 200}, {x: 450, y: 200});
  assert.deepEqual(pinchMove(p, box, {x: 300, y: 200}, {x: 500, y: 200}), {s: 2, x: -400, y: -200});
});

test('two fingers moving together pan a zoomed video, but not past its edges', () => {
  const z = {s: 2, x: -400, y: -200};
  const p = pinchStart(z, box, {x: 300, y: 200}, {x: 500, y: 200});
  assert.deepEqual(pinchMove(p, box, {x: 250, y: 250}, {x: 450, y: 250}), {s: 2, x: -450, y: -150});
  assert.deepEqual(pinchMove(p, box, {x: 900, y: 900}, {x: 1100, y: 900}), {s: 2, x: 0, y: 0});
});

test('pinching back to about 1× resets, and it never goes below 1× or above 5×', () => {
  const p = pinchStart({s: 2, x: -400, y: -200}, box, {x: 300, y: 200}, {x: 500, y: 200});
  assert.deepEqual(pinchMove(p, box, {x: 360, y: 200}, {x: 440, y: 200}), NONE);
  assert.equal(pinchMove(p, box, {x: 0, y: 200}, {x: 2000, y: 200}).s, 5);
});
