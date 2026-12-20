// Tests of the guided tour: the guide finds each sign, stays on the streets, waits for the player, and meets nobody in the traffic.
// Each sign has a text.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three/webgpu';
import { LOTS, STATIONS, apart, centre, isStreet, toTile } from './city.ts';
import type { Point } from './city.ts';
import { Ride } from './ride.ts';
import { Streets } from './streets.ts';
import { STOPS, runsEast, signFoot, signOn } from './stops.ts';
import { Tour, road } from './tour.ts';
import type { Stop } from './stops.ts';

const TICK = 1 / 60;
const free = (): boolean => false;

/** Streets without anybody on them. */
const EMPTY = { room: (): number => Infinity, taken: free };

/** A tour at its start, and the horse of the player. */
function start(streets: ConstructorParameters<typeof Tour>[0] = EMPTY): { tour: Tour; ride: Ride } {
  const tour = new Tour(streets);
  const ride = new Ride({ ...STATIONS[0], kind: 'horse' });
  tour.lead(ride);
  return { tour, ride };
}

/** Lets the tour go on until a condition is true. */
function until(tour: Tour, ride: Ride, done: () => boolean): void {
  for (let i = 0; !done(); i++) {
    assert.ok(i < 240 / TICK, `the tour stops on the way to ${tour.stop.id}`);
    ride.step(tour.step(ride, TICK, false), TICK, free);
  }
}

test('each place in the city has a way to the first sign, and each sign to the next', () => {
  const check = (from: Point, stop: Stop): void => {
    const way = road(from, stop);
    assert.deepEqual(way.at(-1), [stop.x, stop.y]);
    way.reduce((a, b) => {
      assert.equal(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]), 1, `a gap in the way at ${b}`);
      return b;
    });
  };
  for (const { x, y } of LOTS) check(centre(x, y), STOPS[0]);
  STOPS.forEach((stop, i) => check(signFoot(stop), STOPS[(i + 1) % STOPS.length]));
});

test('a player on a street without a way out starts on one that has a way', () => {
  const tour = new Tour(EMPTY);
  const ride = new Ride({ kind: 'horse', ...centre(6, 3), heading: 0 });
  tour.lead(ride);
  assert.notEqual(toTile(ride.at.z), 3);
  until(tour, ride, () => tour.here);
});

test('the tour shows all signs from near, and both riders stay on the streets', () => {
  const { tour, ride } = start();
  const seen: string[] = [];
  let ended = 0;
  tour.onEnd = () => ended++;
  until(tour, ride, () => {
    for (const { at } of [ride, tour.guide]) assert.ok(isStreet(toTile(at.x), toTile(at.z)), `off the street before ${tour.stop.id}`);
    if (tour.here && seen.at(-1) !== tour.stop.id) {
      seen.push(tour.stop.id);
      const foot = signFoot(tour.stop);
      const look = Math.atan2(foot.x - ride.at.x, foot.z - ride.at.z) - ride.heading;
      assert.ok(Math.cos(look) > 0.9, `the player looks away from ${tour.stop.id}`);
      assert.ok(apart(foot, ride.at) > 6 && apart(foot, ride.at) < 14, `the player is too far from ${tour.stop.id}`);
      tour.next(ride);
    }
    return ended > 0;
  });
  assert.deepEqual(seen, STOPS.map(({ id }) => id));
  assert.equal(tour.on, false);
  assert.equal(tour.number, 0);
});

/** Lets the tour go on to the sign, and checks that the guide leads the player there and that both stand in their places. */
function arrive(tour: Tour, ride: Ride, from: string): void {
  const { stop, guide } = tour;
  until(tour, ride, () => {
    assert.ok(apart(guide.at, ride.at) > 3, `the guide comes too near on the way from ${from} to ${stop.id}`);
    for (const { at } of [ride, guide]) assert.ok(isStreet(toTile(at.x), toTile(at.z)), `off the street on the way from ${from} to ${stop.id}`);
    return tour.here;
  });
  for (let i = 0; i < 3 / TICK; i++) ride.step(tour.step(ride, TICK, false), TICK, free);
  const foot = signFoot(stop);
  const look = Math.atan2(foot.x - ride.at.x, foot.z - ride.at.z) - ride.heading;
  assert.ok(Math.cos(look) > 0.9, `the player from ${from} looks away from ${stop.id}`);
  assert.ok(apart(foot, ride.at) > 9 && apart(foot, ride.at) < 13, `the player from ${from} stands ${apart(foot, ride.at)} m before ${stop.id}`);
  assert.ok(apart(foot, guide.at) < 8, `the guide from ${from} is not at ${stop.id}`);
}

test('the guide leads a player from each place near a sign to the place before it', () => {
  STOPS.forEach((stop, number) => {
    const near = LOTS.filter(({ x, y }) => isStreet(x, y) && apart(centre(x, y), signFoot(stop)) < 40);
    for (const { x, y } of near) {
      for (const [dx, dz, heading] of [[0, 0, 0], [1.7, 1.7, 2], [-1.7, -1.7, 4], [3.5, -3.5, 1], [-3.5, 3.5, 5]]) {
        const c = centre(x, y);
        const tour = new Tour(EMPTY);
        const ride = new Ride({ kind: 'horse', x: c.x + dx, z: c.z + dz, heading });
        tour.number = number;
        tour.lead(ride);
        arrive(tour, ride, `${x},${y} with ${dx},${dz}`);
      }
    }
  });
});

test('the guide does not ride at the player who presses "Next" on the way', () => {
  for (let number = 0; number < STOPS.length - 1; number++) {
    for (let seconds = 1; seconds < 24; seconds += 1.5) {
      const { tour, ride } = start();
      Object.assign(ride.at, signFoot(STOPS.at(number - 1)!));
      tour.number = number;
      tour.on = false;
      tour.lead(ride);
      for (let i = 0; i < seconds / TICK && !tour.here; i++) ride.step(tour.step(ride, TICK, false), TICK, free);
      tour.next(ride);
      arrive(tour, ride, `${STOPS[number].id} after ${seconds} s`);
    }
  }
});

test('the tour waits while the player reads, and goes on by itself after that', () => {
  const { tour, ride } = start();
  until(tour, ride, () => tour.here);
  for (let i = 0; i < 60 / TICK; i++) ride.step(tour.step(ride, TICK, true), TICK, free);
  assert.equal(tour.number, 0);
  until(tour, ride, () => tour.number === 1);
  assert.equal(tour.here, false);
});

test('after a break at a sign, the tour goes on with the next one; after a break on the way, with the same one', () => {
  const { tour, ride } = start();
  tour.pause();
  assert.equal(tour.number, 0);
  Object.assign(ride.at, { x: 5, z: 5 });
  tour.lead(ride);
  assert.ok(isStreet(toTile(ride.at.x), toTile(ride.at.z)), 'a ride beside the street starts on it');
  until(tour, ride, () => tour.here);
  tour.pause();
  assert.equal(tour.number, 1);
});

test('a ride that cannot move starts again from the middle of the street', () => {
  const { tour, ride } = start();
  const { x, z } = ride.at;
  for (let i = 0; i < 9 / TICK; i++) {
    tour.step(ride, TICK, false);
    ride.speed = 0;
  }
  assert.ok(apart(ride.at, centre(toTile(x), toTile(z))) < 0.1);
});

for (const seed of [1, 2, 3]) {
  test(`the riders touch no car and no person in the traffic of day ${seed}, and never wait for long`, (t) => {
    let dice = seed * 7919;
    t.mock.method(Math, 'random', () => (dice = (dice * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
    const streets = new Streets();
    const { tour, ride } = start(streets);
    const hero = new Vector3();
    let still = 0;
    until(tour, ride, () => {
      streets.step(TICK, hero.set(ride.at.x, 0, ride.at.z), ride, tour);
      for (const { at } of [ride, tour.guide]) {
        // A rider in a circle of 0.5 m, a car of 4.6 by 1.9 m and a person in a circle of 0.3 m.
        for (const car of streets.cars) {
          const [dx, dz, sin, cos] = [at.x - car.at.x, at.z - car.at.z, Math.sin(car.heading), Math.cos(car.heading)];
          assert.ok(Math.abs(dx * sin + dz * cos) > 2.8 || Math.abs(dx * cos - dz * sin) > 1.45, `a car touches a rider before ${tour.stop.id}`);
        }
        for (const one of [...streets.citizens, ...streets.pawns]) assert.ok(apart(one.at, at) > 0.8, `a person touches a rider before ${tour.stop.id}`);
      }
      still = tour.here || ride.speed > 0.5 ? 0 : still + TICK;
      assert.ok(still < 6, `the player stands on the way to ${tour.stop.id}`);
      return !tour.on;
    });
  });
}

test('a tap meets the board of a sign, and not the street under it, the house before it or the sign behind it', () => {
  for (const stop of STOPS) {
    const foot = signFoot(stop);
    const back = runsEast(stop) ? { x: 20, z: 0 } : { x: 0, z: 20 };
    const from = { x: foot.x + back.x, y: 3, z: foot.z + back.z };
    const aim = (height: number): { x: number; y: number; z: number } => ({ x: -back.x / 20, y: (height - 3) / 20, z: -back.z / 20 });
    assert.equal(signOn(from, aim(5.6), 4000), stop.id);
    assert.equal(signOn(from, aim(1.4), 22), null);
    assert.equal(signOn(from, aim(5.6), 15), null);
  }
});

test('each sign has a section on the page about the maker, with a title, a text and letters of the typeface', () => {
  const page = readFileSync(new URL('../about.html', import.meta.url), 'utf8');
  assert.deepEqual([...page.matchAll(/<section id="([^"]+)"/g)].map(([, id]) => id), STOPS.map(({ id }) => id));
  for (const [, section] of page.matchAll(/<section id="[^"]+">(.*?)<\/section>/gs)) assert.match(section, /^\s*<h([12])>[^<]+<\/h\1>\s*<p>[^<]+<\/p>/);
  assert.match(page, /^[\n -~]+$/);
});
