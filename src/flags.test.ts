// Tests of the switches, on the page and on the server.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { GET } from '../api/flags.ts';
import { fromAddress, on, take } from './flags.ts';

afterEach(() => { delete process.env.EDGE_CONFIG; });

test('every part is on until an answer turns it off', () => {
  assert.equal(on('music'), true);
  take({ music: false, photo: 'no', other: false });
  assert.deepEqual([on('music'), on('photo')], [false, true]);
  for (const answer of [null, 'text', 7, []]) take(answer);
  assert.equal(on('music'), false);
  take({ music: true });
  assert.equal(on('music'), true);
});

test('the address of the page can turn parts on and off', () => {
  assert.deepEqual(fromAddress('?flags=-music,photo'), { music: false, photo: true });
  assert.deepEqual(fromAddress('?at=1,2,3'), {});
});

test('the server gives only switches, and none without a store', async (t) => {
  assert.deepEqual(await (await GET()).json(), {});
  process.env.EDGE_CONFIG = 'https://store.example/ecfg_1?token=secret';
  const asked: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    asked.push(String(url));
    return Response.json({ music: false, key: 'private' });
  });
  const reply = await GET();
  assert.deepEqual(await reply.json(), { music: false });
  assert.match(reply.headers.get('cache-control')!, /s-maxage=60/);
  assert.deepEqual(asked, ['https://store.example/ecfg_1/item/flags?token=secret']);
});

test('a store that fails turns nothing off, and its secret stays out of the log', async (t) => {
  process.env.EDGE_CONFIG = 'https://store.example/ecfg_1?token=secret';
  const lines: string[] = [];
  t.mock.method(console, 'error', (line: string) => lines.push(line));
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('cannot reach https://store.example/ecfg_1?token=secret'); });
  const reply = await GET();
  assert.deepEqual([reply.status, await reply.json(), reply.headers.get('cache-control')], [200, {}, 'no-store']);
  assert.ok(lines.length === 1 && !lines[0].includes('secret'));
});
