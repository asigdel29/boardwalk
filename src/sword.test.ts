// Tests of the sword: which pawns a blow and a fast ride meet, and when.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three/webgpu';
import type { Pawn } from './streets.ts';
import { Sword } from './sword.ts';

/** A fight against pawns at some distances to the east. The log has the noises. */
function fight(...distances: number[]): { log: string[]; pawns: Pawn[]; sword: Sword; run: (seconds: number, speed?: number, height?: number) => (Pawn | null)[] } {
  const log: string[] = [];
  const sword = new Sword({ swing: () => log.push('swing'), hit: () => log.push('hit') });
  const pawns = distances.map((x) => ({ at: new Vector3(x, 0, 0), burst: 0 }) as Pawn);
  const run = (seconds: number, speed = 0, height = 0): (Pawn | null)[] =>
    Array.from({ length: Math.round(seconds * 60) }, () => sword.step(1 / 60, new Vector3(0, height, 0), speed, pawns.filter(({ burst }) => !burst)));
  return { log, pawns, sword, run };
}

test('a blow meets the pawns in reach when the blade comes down, and no others', () => {
  const { log, pawns, sword, run } = fight(2.4, 3);
  sword.order();
  run(0.15);
  assert.deepEqual(log, ['swing']);
  run(0.3);
  assert.deepEqual(log, ['swing', 'hit']);
  assert.deepEqual(pawns.map(({ burst }) => burst > 0), [true, false]);
  assert.equal(sword.swing, 0);
});

test('an order during a blow starts one more after it', () => {
  const { log, sword, run } = fight();
  for (let i = 0; i < 3; i++) sword.order();
  run(2);
  assert.deepEqual(log, ['swing', 'swing']);
});

test('a pawn that comes too near starts a fight without an order', () => {
  const { log, pawns, run } = fight(1.5);
  const foes = run(0.5).filter(Boolean);
  assert.deepEqual(foes, [pawns[0]]);
  assert.deepEqual(log, ['swing', 'hit']);
});

test('a fast ride knocks a pawn over without the sword, but not from high in the air', () => {
  const { log, run } = fight(1.5);
  run(1 / 60, 9, 3);
  assert.ok(!log.includes('hit'));
  const low = fight(1.5);
  low.run(1 / 60, 9);
  assert.deepEqual(low.log, ['hit']);
});
