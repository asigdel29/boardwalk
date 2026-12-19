// Tests of the functions on the server and of the settings of the host.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { POST as consent } from '../api/consent.ts';
import { POST as error } from '../api/error.ts';

/** Request as the page sends it; `from` is the relation to the site that the browser reports. */
const request = (path: string, { from = 'same-origin', cookie = '', body = '' } = {}): Request =>
  new Request(`https://city.example${path}`, { method: 'POST', headers: { 'sec-fetch-site': from, cookie }, body });

test('a yes gives one number that stays, and a no removes it', async () => {
  const first = consent(request('/api/consent?answer=yes'));
  const visitor = await first.text();
  assert.match(visitor, /^[0-9a-f-]{36}$/);
  const [answer, cookie] = first.headers.getSetCookie();
  assert.match(answer, /^consent=yes;.*Secure/);
  assert.match(cookie, new RegExp(`^__Host-visitor=${visitor}; Path=/;.*Secure; HttpOnly; SameSite=Lax$`));
  assert.equal(await consent(request('/api/consent?answer=yes', { cookie: `consent=yes; __Host-visitor=${visitor}` })).text(), visitor);
  const no = consent(request('/api/consent?answer=no', { cookie: `__Host-visitor=${visitor}` }));
  assert.equal(await no.text(), '');
  assert.match(no.headers.getSetCookie()[1], /^__Host-visitor=; .*Max-Age=0;/);
});

test('other sites and wrong answers change nothing', async () => {
  const refused = [consent(request('/api/consent?answer=yes', { from: 'cross-site' })), consent(request('/api/consent?answer=maybe')), consent(request('/api/consent')), await error(request('/api/error', { from: 'cross-site', body: '{}' }))];
  assert.deepEqual(refused.map((r) => r.status), [403, 400, 400, 403]);
  for (const reply of refused) assert.deepEqual(reply.headers.getSetCookie(), []);
});

test('the error log takes short reports on one line, and refuses the others', async (t) => {
  const lines: string[] = [];
  t.mock.method(console, 'error', (line: string) => lines.push(line));
  const send = async (body: string): Promise<number> => (await error(request('/api/error', { body }))).status;
  assert.equal(await send(JSON.stringify({ name: 'Error', message: 'a\nb', stack: 'x'.repeat(5000), more: 'secret' })), 204);
  assert.equal(await send('not json'), 400);
  assert.equal(await send('null'), 204);
  assert.equal(await send(`"${'x'.repeat(9000)}"`), 413);
  assert.equal(lines.length, 2);
  assert.ok(!lines[0].includes('\n') && !lines[0].includes('secret'));
  assert.equal(JSON.parse(lines[0]).stack.length, 4000);
});

test('the policy allows scripts of this site only, and no site may frame the page', () => {
  const { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
  const policy = headers[0].headers.find(({ key }) => key === 'Content-Security-Policy')!.value.split('; ');
  for (const rule of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'"]) assert.ok(policy.includes(rule), rule);
  assert.ok(headers.some(({ source, headers: [{ value }] }) => source === '/assets/(.*)' && value.includes('immutable')));
});
