// Tests of the functions on the server.
import assert from 'node:assert/strict';
import test from 'node:test';
import { POST as consent } from '../api/consent.ts';
import { POST as error } from '../api/error.ts';

/** Request as the page sends it; `from` is the relation to the site that the browser reports. */
const request = (path: string, { from = 'same-origin', cookie = '', body = '' } = {}): Request =>
  new Request(`https://city.example${path}`, { method: 'POST', headers: { 'sec-fetch-site': from, cookie }, body });

test('a yes gives one number that stays, and a no removes it', () => {
  const ask = (given: string, cookie = ''): string => consent(request(`/api/consent?answer=${given}`, { cookie })).headers.get('set-cookie')!;
  const first = ask('yes');
  assert.match(first, /^visitor=[0-9a-f-]{36}; Path=\/; Max-Age=15552000; Secure; SameSite=Lax$/);
  assert.notEqual(ask('yes'), first);
  assert.equal(ask('yes', `other=1; ${first.split(';')[0]}`), first);
  assert.match(ask('yes', 'visitor=no'), /^visitor=[0-9a-f-]{36};/);
  assert.match(ask('no', first.split(';')[0]), /^visitor=no;/);
});

test('other sites and wrong answers change nothing', async () => {
  const refused = [consent(request('/api/consent?answer=yes', { from: 'cross-site' })), consent(request('/api/consent?answer=maybe')), consent(request('/api/consent')), await error(request('/api/error', { from: 'cross-site', body: '{}' }))];
  assert.deepEqual(refused.map((r) => r.status), [403, 400, 400, 403]);
  for (const reply of refused) assert.deepEqual(reply.headers.getSetCookie(), []);
});

test('the error log keeps the start of a long report on one line, and refuses other texts', async (t) => {
  const lines: string[] = [];
  t.mock.method(console, 'error', (line: string) => lines.push(line));
  const send = async (body: string): Promise<number> => (await error(request('/api/error', { body }))).status;
  assert.equal(await send(JSON.stringify({ name: 'Error', message: 'a\nb', stack: 'x'.repeat(50000), more: 'secret' })), 204);
  assert.equal(await send('not json'), 400);
  assert.equal(await send('null'), 204);
  assert.equal(lines.length, 2);
  assert.ok(!lines[0].includes('\n') && !lines[0].includes('secret'));
  assert.equal(JSON.parse(lines[0]).stack.length, 4000);
});
