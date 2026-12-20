// Tests of the walls: what stops a walker, a jump, a look and a tap.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Walls, passes } from './walls.ts';

const walls = new Walls();
walls.add({ x0: 100, x1: 110, z0: 100, z1: 110, height: 3 });
walls.add({ x0: 120, x1: 130, z0: 100, z1: 110, height: -1 });

test('a house pushes a walker back to its side, and a bike can fly over it', () => {
  const walker = { x: 99.8, y: 0, z: 105 };
  assert.ok(walls.push(walker, 0.5, true));
  assert.deepEqual(walker, { x: 99.5, y: 0, z: 105 });
  assert.equal(walls.push(walker, 0.5, true), false);
  const inside = { x: 109, y: 0, z: 105 };
  walls.push(inside, 0.5, true);
  assert.equal(inside.x, 110.5);
  assert.equal(walls.push({ x: 105, y: 4, z: 105 }, 0.5, false), false);
});

test('water stops only what is on the ground, and nobody leaves the map', () => {
  assert.equal(walls.push({ x: 125, y: 0, z: 100.2 }, 0.5, true), true);
  assert.equal(walls.push({ x: 125, y: 0, z: 100.2 }, 0.5, false), false);
  const lost = { x: -20, y: 0, z: 5 };
  walls.push(lost, 0.5, true);
  assert.equal(lost.x, 0.5);
});

test('a ray ends at the house in its way, and goes on above it', () => {
  const east = { x: 1, y: 0, z: 0 };
  assert.ok(Math.abs(walls.castRay({ x: 80, y: 1, z: 105 }, east, 200) - 20) < 1e-6);
  assert.equal(walls.castRay({ x: 80, y: 4, z: 105 }, east, 200), 200);
  assert.equal(walls.castRay({ x: 80, y: 1, z: 105 }, east, 15), 15);
  assert.deepEqual(passes({ x: 80, y: 1, z: 105 }, east, { x: 90, y: 4, z: 109 }), { along: 10, miss: 5 });
});
