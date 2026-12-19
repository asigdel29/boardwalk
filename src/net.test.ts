// Tests of the packets and of the smooth movement of guests.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Guests, decode, encode } from './net.ts';
import type { Stance } from './net.ts';

const still: Stance = { x: 100, y: 0.2, z: 200, heading: 1, mount: null, swing: false, air: false, nose: 0, lean: 0 };

/** Snapshot as the relay makes it: the stance bytes follow the slot of each player. */
const snapshot = (self: number, tick: number, players: Record<number, Stance>): Uint8Array =>
  Uint8Array.from([self, tick, ...Object.entries(players).flatMap(([slot, stance]) => [Number(slot), ...encode(stance, 0).subarray(1)])]);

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
