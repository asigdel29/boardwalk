// Tests of the relay over real connections: who may come in, what each guest gets, and that no guest can harm the others.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test, { afterEach } from 'node:test';
import { WebSocket } from 'ws';
import relay from '../api/world.ts';
import { decode, encode } from './net.ts';

relay.listen(0, '127.0.0.1').unref();
await once(relay, 'listening');
const host = `127.0.0.1:${(relay.address() as AddressInfo).port}`;
const open = new Set<WebSocket>();

/** Random number of a page. */
const number = (): string => crypto.randomUUID().replaceAll('-', '');

/** Connects a guest. */
function call({ name = number(), origin = `http://${host}`, address = '203.0.113.7' } = {}): WebSocket {
  const socket = new WebSocket(`ws://${host}/api/world?guest=${name}`, { origin, headers: { 'x-real-ip': address } });
  open.add(socket);
  return socket;
}

/** Next snapshot of a guest that fits. */
async function snapshot(socket: WebSocket, fits = (_packet: Buffer): boolean => true): Promise<Buffer> {
  for (;;) {
    const [packet] = await once(socket, 'message') as [Buffer];
    if (fits(packet)) return packet;
  }
}

/** Status of a refused call. */
const refused = async (socket: WebSocket): Promise<number> => {
  const [error] = await once(socket, 'error') as [Error];
  return Number(/\d+$/.exec(error.message)?.[0]);
};

/** Stance with the same number in each byte. */
const stance = (n: number): Buffer => Buffer.alloc(10, n);

afterEach(async () => {
  const leaving = [...open].filter((socket) => socket.readyState === WebSocket.OPEN);
  open.clear();
  await Promise.all(leaving.map((socket) => { socket.close(); return once(socket, 'close'); }));
});

test('guests see each other, and a guest who leaves is gone', async () => {
  const [a, b] = [call(), call()];
  const [[slotA], [slotB]] = await Promise.all([snapshot(a), snapshot(b)]);
  assert.notEqual(slotA, slotB);
  a.send(stance(7));
  b.send(stance(9));
  const both = await snapshot(a, (packet) => packet.length === 22);
  assert.equal(both[0], slotA);
  const stances = [both.subarray(2, 12), both.subarray(12)];
  assert.deepEqual(stances.find(([slot]) => slot === slotB), Buffer.from([slotB, ...stance(9).subarray(1)]));
  b.close();
  assert.equal((await snapshot(a, (packet) => packet.length === 12))[2], slotA);
});

test('the relay carries the packets of the page', async () => {
  const [a, b] = [call(), call()];
  await Promise.all([snapshot(a), snapshot(b)]);
  b.send(encode({ x: 120, y: 2, z: 250, heading: 1, mount: 'horse', swing: true, air: false, nose: 0, lean: 0 }));
  const { self, stances } = decode(await snapshot(a, (packet) => packet.length === 12))!;
  const [[slot, { x, z, mount, swing }]] = stances;
  assert.notEqual(slot, self);
  assert.deepEqual([Math.round(x), Math.round(z), mount, swing], [120, 250, 'horse', true]);
});

test('snapshots have numbers that follow each other, and a lonely guest gets one a second', async () => {
  const a = call();
  const first = await snapshot(a);
  assert.equal(((await snapshot(a))[1] - first[1]) & 255, 20);
  await snapshot(call());
  const ticks: number[] = [];
  while (ticks.length < 30) {
    const [, tick] = await snapshot(a);
    if (tick !== ticks.at(-1)) ticks.push(tick);
  }
  // A busy computer misses some beats. A relay that plans the wrong beat misses all of them.
  const steps = ticks.slice(2).map((tick, i) => (tick - ticks[i + 1]) & 255);
  assert.ok(steps.filter((step) => step === 1).length > steps.length / 2, String(steps));
});

test('a new connection of the same page keeps the slot and the stance', async () => {
  const name = number();
  const [watcher, old] = [call(), call({ name })];
  const [[slot]] = await Promise.all([snapshot(old), snapshot(watcher)]);
  old.send(stance(5));
  await snapshot(watcher, (packet) => packet.length === 12);
  const fresh = call({ name });
  const packet = await snapshot(fresh);
  assert.deepEqual([packet[0], packet.length], [slot, 12]);
  old.close();
  await once(old, 'close');
  for (let i = 0; i < 4; i++) assert.equal((await snapshot(watcher)).length, 12, 'the guest must not blink');
  fresh.send(stance(6));
  await snapshot(watcher, (next) => next[3] === 6);
});

test('one page cannot hold many connections, and many calls do not cause many snapshots', async () => {
  const watcher = call();
  await snapshot(watcher);
  let snapshots = 0;
  watcher.on('message', () => snapshots++);
  const name = number();
  const pile = Array.from({ length: 50 }, () => call({ name }));
  await Promise.all(pile.map((socket) => once(socket, 'open')));
  assert.ok(snapshots < 25, String(snapshots));
  const left = (): number => pile.filter((socket) => socket.readyState === WebSocket.OPEN).length;
  while (left() > 1) await once(watcher, 'message');
  await snapshot(watcher);
  assert.equal(left(), 1, 'the newest connection stays');
});

test('other sites, calls without a name and too many guests from one address stay out', async () => {
  assert.equal(await refused(call({ origin: 'https://evil.example' })), 403);
  assert.equal(await refused(call({ origin: 'null' })), 403);
  assert.equal(await refused(call({ name: 'me' })), 403);
  assert.equal((await fetch(`http://${host}/api/world`)).status, 426);
  for (const address of ['2001:db8::', '203.0.113.7']) {
    // The guests with the long address come from one home.
    const own = (i: number): string => address.endsWith(':') ? `${address}${i}` : address;
    await Promise.all(Array.from({ length: 20 }, (_, i) => snapshot(call({ address: own(i) }))));
    assert.equal(await refused(call({ address: own(20) })), 503);
  }
  assert.equal(await refused(call({ address: '203.0.113.9' })), 503, 'the world is full');
  const here = /[0-9a-f]{32}$/.exec([...open].find((socket) => socket.readyState === WebSocket.OPEN)!.url)![0];
  await snapshot(call({ name: here }));
});

test('a guest without packets for more than ten seconds has to leave', async (t) => {
  const [talker, silent] = [call(), call()];
  await Promise.all([snapshot(talker), snapshot(silent)]);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 9000 });
  talker.send(stance(1));
  await snapshot(talker, (packet) => packet.length === 12);
  t.mock.timers.tick(2000);
  await once(silent, 'close');
  await snapshot(talker);
});

test('broken packets harm nobody', async () => {
  const [good, bad] = [call(), call()];
  await Promise.all([snapshot(good), snapshot(bad)]);
  good.send(stance(3));
  bad.send('');
  bad.send(stance(0).subarray(1));
  await snapshot(good, (packet) => packet.length === 12);
  bad.send(Buffer.alloc(11));
  assert.equal((await once(bad, 'close'))[0], 1009);
  await snapshot(good, (packet) => packet.length === 12 && packet[3] === 3);
});
