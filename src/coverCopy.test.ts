// Checks the cover copy edition, five fallback languages and the server read path.
import assert from 'node:assert/strict';
import test from 'node:test';
import { GET } from '../api/copy.ts';
import { BUILT_IN, coverCopy, edition } from './coverCopy.ts';

void test('fallback cover keeps the agreed English lines and all five translations', () => {
  const en = coverCopy('en');
  assert.equal(en.tagline, 'A CITY ON A CHESSBOARD by');
  assert.equal(en.byline, 'Anu Sigdel');
  assert.equal(en.bioFirst, '(founding engineer at Lora');
  assert.equal(en.bioSecond, 'engineering leader, who still ships)');
  for (const [language, open] of [['en', 'Open'], ['de', 'Öffnen'], ['es', 'Abrir'], ['fr', 'Ouvrir'], ['pt', 'Abrir']] as const) {
    assert.equal(coverCopy(language).open, open);
    assert.deepEqual(Object.keys(coverCopy(language)), Object.keys(en));
  }
});

void test('an edit uses stable IDs and affects only the selected language and keys', () => {
  const next = edition({ version: 'sample-2', locales: { fr: { tear: 'OUVREZ LA PAGE' } } });
  assert.ok(next);
  assert.equal(coverCopy('fr', next).tear, 'OUVREZ LA PAGE');
  assert.equal(coverCopy('fr', next).skip, 'Passer le jeu');
  assert.equal(coverCopy('en', next).tear, 'TEAR THE PAGE');
});

void test('rejects bad editions as a whole', () => {
  const bad = [null, [], { version: '', locales: {} }, { version: '1', locales: [] }, { version: '1', locales: { it: {} } }];
  for (const value of bad) assert.equal(edition(value), undefined);
  for (const texts of [{ missing: 'x' }, { constructor: 'x' }, { skip: '  ' }, { skip: 'x\ny' }, { skip: 1 }, { skip: 'x'.repeat(121) }]) {
    assert.equal(edition({ version: 'bad', locales: { en: texts, fr: { open: 'Ouvrir' } } }), undefined);
  }
});

void test('copy read serves edits, keeps the last good edit on invalid refresh, and rolls back', async (t) => {
  const before = process.env.EDGE_CONFIG;
  t.after(() => {
    if (before === undefined) delete process.env.EDGE_CONFIG;
    else process.env.EDGE_CONFIG = before;
  });
  process.env.EDGE_CONFIG = 'https://example.invalid/store?token=test';
  const next = { version: 'v2', locales: { en: { open: 'Open' } } };
  let answer = Response.json({ ...next, private: 'not copy' });
  const fetch = t.mock.method(globalThis, 'fetch', async (url: URL) => {
    assert.equal(url.pathname, '/store/item/boardwalk-copy');
    return answer;
  });
  const first = await GET();
  assert.equal(first.status, 200);
  assert.match(first.headers.get('cache-control') ?? '', /s-maxage=60/);
  assert.deepEqual(await first.json(), next);
  answer = Response.json({ ...next, locales: { en: { open: 5 } } });
  const stale = await GET();
  assert.equal(stale.status, 503);
  assert.equal(stale.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await stale.json(), next);
  answer = new Response(null, { status: 404 });
  assert.deepEqual(await (await GET()).json(), BUILT_IN);
  delete process.env.EDGE_CONFIG;
  assert.deepEqual(await (await GET()).json(), BUILT_IN);
  assert.equal(fetch.mock.callCount(), 3);
});
