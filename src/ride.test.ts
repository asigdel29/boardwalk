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

/** Drives a bike over a ramp, orders a jump some seconds after its edge (or before, if negative), and returns the highest point. */
function late(seconds: number): number {
  const ramp = RAMPS[0];
  const heading = (ramp.turns * Math.PI) / 2;
  const start = (): Ride => new Ride({ kind: 'bike', x: ramp.x - Math.sin(heading) * 30, z: ramp.z - Math.cos(heading) * 30, heading });
  const scout = start();
  let edge = 0;
  while (scout.air === 0 && edge < 600) {
    scout.step(FULL, 1 / 60, free);
    edge++;
  }
  assert.ok(edge > 60 && edge < 600, `the bike leaves the ramp in frame ${edge}`);
  const ride = start();
  let top = 0;
  for (let i = 0; i < 600; i++) {
    ride.step({ ...FULL, hop: i === edge + Math.round(seconds * 60) }, 1 / 60, free);
    top = Math.max(top, ride.at.y);
  }
  return top;
}

test('a jump at the edge of a ramp goes higher, also a little too late, but not from the air', () => {
  const [none, just, slow, never] = [late(99), late(-0.02), late(0.08), late(0.3)];
  assert.ok(just > none + 1, `${just} against ${none}`);
  assert.ok(slow > none + 1, `${slow} against ${none}`);
  assert.equal(never, none);
});

test('an order to jump shortly before the landing works at the landing, one time', () => {
  for (const [early, jumps] of [[0.1, 2], [0.3, 1]]) {
    const scout = new Ride(STATIONS[0]);
    let landing = 0;
    scout.step({ ...FULL, gas: 0, hop: true }, 1 / 60, free);
    while (scout.air) {
      scout.step({ ...FULL, gas: 0 }, 1 / 60, free);
      landing++;
    }
    const ride = new Ride(STATIONS[0]);
    let leaps = 0;
    let falls = 0;
    for (let i = 0; i < 200; i++) {
      ride.step({ ...FULL, gas: 0, hop: i === 0 || i === landing - Math.round(early * 60) }, 1 / 60, free);
      leaps += Number(ride.leapt);
      falls += Number(ride.impact > 0);
    }
    assert.deepEqual([leaps, falls], [jumps, jumps], `an order ${early} s early`);
  }
});

test('a second order just after a jump does not jump again in the air', () => {
  const ride = new Ride(STATIONS[0]);
  let leaps = 0;
  for (let i = 0; i < 20; i++) {
    ride.step({ ...FULL, gas: 0, hop: i === 0 || i === 4 }, 1 / 60, free);
    leaps += Number(ride.leapt);
  }
  assert.equal(leaps, 1);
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
