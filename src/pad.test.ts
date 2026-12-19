// Tests of the controller with a false one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PAD, Pad, curve } from './pad.ts';

/** The controllers that the browser reports. */
let pads: unknown[] = [];
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads } });

/** Controller with some buttons down. */
const fake = (axes: number[], pressed: number[] = [], id = 'Xbox'): unknown => (
  { id, mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: Number(pressed.includes(i)) })) });

test('the middle of a stick is dead, its end is 1, and the way between them has no step', () => {
  assert.deepEqual(curve(0.1, -0.1), { x: 0, y: 0 });
  assert.deepEqual(curve(0, -1), { x: 0, y: 1 });
  assert.ok(curve(0.16, 0).x < 0.001);
  // A corner of a square stick is not faster than the end of a round one.
  const corner = curve(1, 1);
  assert.ok(Math.abs(Math.hypot(corner.x, corner.y) - 1) < 1e-9);
  for (let x = 0; x < 1; x += 0.01) assert.ok(curve(x + 0.01, 0).x >= curve(x, 0).x);
});

test('a button counts one time for each press', () => {
  const pad = new Pad();
  pads = [null, fake([0, 0, 0, 0], [PAD.south])];
  assert.deepEqual(pad.poll(), [PAD.south]);
  assert.deepEqual(pad.poll(), []);
  assert.ok(pad.holds(PAD.south));
  pads = [null, fake([0, 0, 0, 0])];
  assert.deepEqual(pad.poll(), []);
  pads = [null, fake([0, 0, 0, 0], [PAD.south, PAD.rightTrigger])];
  assert.deepEqual(pad.poll(), [PAD.south, PAD.rightTrigger]);
  assert.equal(pad.gas, 1);
});

test('the buttons have the names of their maker, and a page without a controller still works', () => {
  const pad = new Pad();
  pads = [fake([0, 0, 0, 0], [], 'DualSense Wireless Controller (Vendor: 054c)')];
  pad.poll();
  assert.equal(pad.name(PAD.south), 'Cross');
  pads = [];
  pad.poll();
  assert.equal(pad.name(PAD.west), 'X');
  assert.deepEqual(pad.move, { x: 0, y: 0 });
  pad.rumble(10, 1);
});
