// Tests of the languages: the choice, the values in a text, and that each translation has the same values.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LANGUAGES, fill, pick } from './words.ts';

test('the page takes the first language that it has', () => {
  assert.equal(pick(['', 'nl-NL', 'pt-BR', 'en']), 'pt');
  assert.equal(pick(['DE']), 'de');
  assert.equal(pick(['ja', 'constructor']), 'en');
  assert.equal(pick([]), 'en');
});

test('values go to their places, also when a language changes the order', () => {
  assert.equal(fill('{1} of {0}, {1}', [4, 'a']), 'a of 4, a');
});

for (const language of Object.keys(LANGUAGES).filter((code) => code !== 'en')) {
  test(`each text in ${LANGUAGES[language as 'es']} has the values of the English one, and letters of the typeface`, async () => {
    const { default: texts } = await import(`./words/${language}.ts`) as { default: Record<string, string> };
    const places = (text: string): string => (text.match(/\{\d\}/g) ?? []).sort().join();
    for (const [english, text] of Object.entries(texts)) {
      assert.equal(places(text), places(english), english);
      assert.match(text, /^[ -~¡¿À-ÖØ-öø-ü]+$/, english);
    }
  });
}
