// Tests of the ears: directions, the change of pitch, and the choice of the things that sound.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { around, nearest, shift } from './space.ts';
import type { Thing } from './space.ts';

const EAR = { x: 10, y: 2, z: 10 };

/** Numbers without rounding errors. */
const round = (numbers: number[]): number[] => numbers.map((n) => Math.round(n * 1000) / 1000 + 0);

test('a thing before the player is in front, and one at the side is at that side', () => {
  // An angle of 0 looks to the south, so that the west is at the right hand.
  assert.deepEqual(round(around(EAR, 0, { x: 10, y: 5, z: 18 })), [0, 3, -8]);
  assert.deepEqual(round(around(EAR, 0, { x: 4, y: 2, z: 10 })), [6, 0, 0]);
  // After a turn to the east, the south is at the right hand.
  assert.deepEqual(round(around(EAR, Math.PI / 2, { x: 10, y: 2, z: 18 })), [8, 0, 0]);
});

test('a thing that comes near sounds higher, and one that goes away sounds lower', () => {
  assert.ok(shift(-20) > 1.05);
  assert.ok(shift(20) < 0.95);
  assert.equal(shift(0), 1);
  // A jump to a different place is no speed.
  assert.ok(shift(-9000) < 1.25);
});

test('only the eight nearest things in reach sound', () => {
  const things = Array.from({ length: 30 }, (_, i): Thing => ({ key: `${i}`, kind: 'car', at: { x: 10 + i * 4, y: 2, z: 10 } })).reverse();
  assert.deepEqual(nearest(things, EAR).map(({ thing }) => thing.key), ['0', '1', '2', '3', '4', '5', '6', '7']);
  assert.deepEqual(nearest([{ key: 'far', kind: 'train', at: { x: 10, y: 2, z: 200 } }], EAR), []);
});
