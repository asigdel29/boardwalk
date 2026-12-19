// Tests for the movement of rides: the jumps must throw a bike into the air and bring it back to the street.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RAMPS, STATIONS, groundHeight } from './city.ts';
import { Ride } from './ride.ts';
import type { Reins } from './ride.ts';

const FULL: Reins = { gas: 1, steer: 0, hop: false, boost: false };
const free = (): boolean => false;

/** Drives a bike at a ramp from a distance and returns the highest point, the time in the air and the final state. */
function jump(run: number, fps: number): { top: number; air: number; ride: Ride } {
  const ramp = RAMPS[0];
  const heading = (ramp.turns * Math.PI) / 2;
  const ride = new Ride({ kind: 'bike', x: ramp.x - Math.sin(heading) * run, z: ramp.z - Math.cos(heading) * run, heading });
  let top = 0;
  let air = 0;
  for (let i = 0; i < fps * 6; i++) {
    ride.step(FULL, 1 / fps, free);
    top = Math.max(top, ride.at.y);
    air = Math.max(air, ride.air);
  }
  return { top, air, ride };
}

test('a bike accelerates, jumps from a ramp and lands', () => {
  const { top, air, ride } = jump(30, 60);
  assert.ok(ride.speed > 15, `speed ${ride.speed}`);
  assert.ok(top > 2 && top < 6, `top ${top}`);
  assert.ok(air > 0.6 && air < 2, `air ${air}`);
  assert.equal(ride.air, 0);
});

test('the jump does not depend much on the frame rate', () => {
  const [slow, fast] = [jump(30, 30), jump(30, 120)];
  assert.ok(Math.abs(slow.top - fast.top) < 1, `${slow.top} against ${fast.top}`);
});

test('a hop returns to the ground and a horse turns to the right with positive steering', () => {
  const ride = new Ride(STATIONS[0]);
  const before = ride.heading;
  ride.step({ ...FULL, hop: true }, 1 / 60, free);
  for (let i = 0; i < 90; i++) ride.step({ ...FULL, steer: 0.3 }, 1 / 60, free);
  assert.equal(ride.air, 0);
  assert.ok(Math.abs(ride.at.y - groundHeight(ride.at)) < 0.3);
  assert.ok(ride.heading < before);
});
