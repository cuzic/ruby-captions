import {test} from 'vitest';
import assert from 'node:assert/strict';
import {createTouching} from '../lib/touching';

const ev = (type: string, pointerId: number) => Object.assign(new Event(type), {pointerId});

test('whenIdle runs at once when nothing is down', () => {
  const t = createTouching(new EventTarget(), 0);
  let n = 0;
  t.whenIdle(() => n++);
  assert.equal(n, 1);
});

test('whenIdle waits for every finger to go up, then runs once', async () => {
  const target = new EventTarget();
  const t = createTouching(target, 0);
  let n = 0;
  target.dispatchEvent(ev('pointerdown', 1));
  target.dispatchEvent(ev('pointerdown', 2));
  t.whenIdle(() => n++);
  t.whenIdle(() => n++);
  assert.equal(t.down(), true);
  target.dispatchEvent(ev('pointerup', 1));
  await new Promise(r => setTimeout(r, 10));
  assert.equal(n, 0, 'one finger is still down');
  target.dispatchEvent(ev('pointercancel', 2));
  assert.equal(n, 0, 'not in the same breath as the up');
  await new Promise(r => setTimeout(r, 10));
  assert.equal(n, 2);
  assert.equal(t.down(), false);
});

test('a new touch before the settle time keeps it waiting', async () => {
  const target = new EventTarget();
  const t = createTouching(target, 30);
  let n = 0;
  target.dispatchEvent(ev('pointerdown', 1));
  t.whenIdle(() => n++);
  target.dispatchEvent(ev('pointerup', 1));
  target.dispatchEvent(ev('pointerdown', 2)); // the second tap of a double tap
  await new Promise(r => setTimeout(r, 60));
  assert.equal(n, 0);
  target.dispatchEvent(ev('pointerup', 2));
  await new Promise(r => setTimeout(r, 60));
  assert.equal(n, 1);
});
