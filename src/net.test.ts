// Tests of the packets, of the smooth movement of guests, and of the connection with the relay.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { Guests, Link, decode, encode } from './net.ts';
import type { Stance } from './net.ts';

const still: Stance = { x: 100, y: 0.2, z: 200, heading: 1, mount: null, swing: false, air: false, nose: 0, lean: 0 };

/** Snapshot as the relay makes it: the stance bytes follow the slot of each player. */
const snapshot = (self: number, tick: number, players: Record<number, Stance>): Uint8Array =>
  Uint8Array.from([self, tick, ...Object.entries(players).flatMap(([slot, stance]) => [Number(slot), ...encode(stance).subarray(1)])]);

test('a stance comes back from its bytes', () => {
  const ride: Stance = { x: -3.21, y: 2.35, z: 399.99, heading: 6.1, mount: 'bike', swing: true, air: true, nose: -0.7, lean: 0.61 };
  const back = decode(snapshot(9, 1, { 4: ride }))!;
  assert.equal(back.self, 9);
  const got = back.stances.get(4)!;
  for (const key of ['x', 'y', 'z', 'heading', 'nose', 'lean'] as const) assert.ok(Math.abs(got[key] - ride[key]) < 0.03, key);
  assert.deepEqual([got.mount, got.swing, got.air], ['bike', true, true]);
});

test('broken packets are refused, and any bytes of the right length are safe', () => {
  assert.equal(decode(new Uint8Array(0)), null);
  assert.equal(decode(new Uint8Array(11)), null);
  const wild = decode(new Uint8Array(12).fill(255))!.stances.get(255)!;
  assert.equal(wild.mount, null);
  for (const n of [wild.x, wild.y, wild.z, wild.heading, wild.nose, wild.lean]) assert.ok(Number.isFinite(n) && Math.abs(n) < 700);
});

test('guests move evenly, also over a lost packet, and late packets change nothing', () => {
  const guests = new Guests();
  const speed = 10;
  const place = (ms: number): Stance => ({ ...still, x: 100 + (ms / 1000) * speed });
  for (let i = 0; i < 40; i++) if (i % 9 !== 5) guests.take(snapshot(0, (i + 240) & 255, { 0: still, 3: place(i * 50) }), i * 50);
  guests.take(snapshot(0, (240 + 20) & 255, { 0: still, 3: { ...still, x: 0 } }), 1955);
  let before = NaN;
  let steps = 0;
  for (let ms = 1500; ms < 1960; ms += 16) {
    const [guest, ...rest] = guests.at(ms, 0.016);
    assert.equal(rest.length, 0, 'the player does not see himself');
    assert.equal(guest.id, 3);
    if (before) assert.ok(Math.abs(guest.x - before - speed * 0.016) < 0.05, `step at ${ms}: ${guest.x - before}`);
    steps += Number(before > 0);
    before = guest.x;
  }
  assert.equal(steps, 28);
});

test('on a bad network a guest never runs backward and stays near the truth', () => {
  // Fixed seeds, so that a failure comes again.
  let looks = 0;
  for (let seed = 1; seed <= 40; seed++) {
    let state = seed;
    const random = (): number => (state = (state * 48271) % 2147483647) / 2147483647;
    const packets: { time: number; bytes: Uint8Array }[] = [];
    for (let i = 0; i < 200; i++) {
      if (random() < 0.15) continue;
      const bytes = snapshot(0, (i + 200) & 255, { 0: still, 3: { ...still, x: 100 + i * 0.5 } });
      const time = i * 50 + random() * 70;
      packets.push({ time, bytes });
      if (random() < 0.1) packets.push({ time: time + random() * 400, bytes });
    }
    packets.sort((a, b) => a.time - b.time);
    const guests = new Guests();
    let x = 0;
    let next = 0;
    for (let ms = 0; ms < 10000; ms += 16) {
      while (next < packets.length && packets[next].time <= ms) guests.take(packets[next].bytes, packets[next++].time);
      const guest = guests.at(ms, 0.016).at(0);
      if (!guest || ms < 1000) continue;
      looks++;
      assert.ok(guest.x >= x - 0.05, `seed ${seed}: from ${x} back to ${guest.x} at ${ms}`);
      assert.ok(Math.abs(guest.x - (100 + ((ms - 110) / 50) * 0.5)) < 1, `seed ${seed}: ${guest.x} at ${ms}`);
      x = guest.x;
    }
  }
  assert.ok(looks > 20000, `only ${looks} looks`);
});

test('a guest that leaves is gone, and silence stops the movement', () => {
  const guests = new Guests();
  guests.take(snapshot(0, 1, { 3: still }), 0);
  guests.take(snapshot(0, 2, { 3: { ...still, x: 101 } }), 50);
  assert.ok(guests.at(5000, 0.016)[0].x <= 100 + 1 + 5.1);
  guests.take(snapshot(0, 3, {}), 5050);
  assert.equal(guests.at(5200, 0.016).length, 0);
  // After seven silent seconds the tick has gone around past the half, and looks older than the last one.
  guests.take(snapshot(0, 143, { 3: still }), 12050);
  assert.equal(guests.at(12200, 0.016).length, 1);
});

/** A connection whose other end is the test. */
class Wire {
  static all: Wire[] = [];
  onmessage: ((e: { data: ArrayBuffer }) => void) | null = null;
  onclose: (() => void) | null = null;
  bufferedAmount = 0;
  closed = false;
  sent = 0;
  constructor() { Wire.all.push(this); }
  send(): void { this.sent++; }
  close(): void { this.closed = true; }
  /** Gives a snapshot without guests. */
  news(): void { this.onmessage?.({ data: new Uint8Array([0, Math.floor(Date.now() / 50) & 255]).buffer }); }
}

/** A page with a clock of its own. Run lets it draw for some seconds, while these connections give news. */
function page(t: TestContext): { link: Link; place: Stance; run: (seconds: number, ...alive: number[]) => void } {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  t.mock.method(performance, 'now', () => Date.now());
  Wire.all = [];
  Object.assign(globalThis, { WebSocket: Wire, location: { origin: 'http://here' } });
  const link = new Link();
  const place = { ...still };
  const run = (seconds: number, ...alive: number[]): void => {
    for (let i = 0; i < seconds * 10; i++) {
      t.mock.timers.tick(100);
      link.send(() => place);
      for (const n of alive) Wire.all[n]?.news();
    }
  };
  return { link, place, run };
}

test('a page changes to a new connection before the host ends the old one', (t) => {
  const { link, place, run } = page(t);
  for (place.x = 1; place.x < 29; place.x++) run(10, 0);
  run(2, 0);
  assert.equal(Wire.all.length, 2);
  assert.ok(link.live && !Wire.all[0].closed, 'the old connection stays until the new one gives news');
  run(0.2, 1);
  assert.ok(link.live && Wire.all[0].closed && !Wire.all[1].closed);
});

test('the end of the old connection does not disturb the new one', (t) => {
  const { link, place, run } = page(t);
  for (place.x = 1; place.x < 29; place.x++) run(10, 0);
  run(2, 0);
  Wire.all[0].onclose?.();
  run(2.5);
  assert.equal(Wire.all.length, 2, 'one new connection is enough');
  run(0.2, 1);
  assert.ok(link.live && !Wire.all[1].closed);
});

test('after refused calls, the end of the old connection leads to a new try at once', (t) => {
  const { link, place, run } = page(t);
  for (place.x = 1; place.x < 30; place.x++) {
    run(10, 0);
    Wire.all.slice(1).forEach((wire) => wire.onclose?.());
  }
  const tries = Wire.all.length;
  Wire.all[0].onclose?.();
  assert.ok(tries > 2 && !link.live);
  run(3.2, tries);
  assert.ok(link.live);
});

test('a player who does nothing leaves, and comes back with the next move', (t) => {
  const { link, place, run } = page(t);
  const all = Array.from({ length: 9 }, (_, n) => n);
  run(595, ...all);
  assert.ok(link.live);
  run(10, ...all);
  const calls = Wire.all.length;
  assert.ok(!link.live && Wire.all.every((wire) => wire.closed));
  run(600, ...all);
  assert.equal(Wire.all.length, calls);
  place.x++;
  run(2, ...all);
  assert.ok(link.live);
});
