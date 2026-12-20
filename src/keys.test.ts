// Tests of the keys that the player can change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIONS, Keys } from './keys.ts';

/** Storage of a browser, as a map. */
const storage = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (name: string) => storage.get(name) ?? null, setItem: (name: string, text: string) => storage.set(name, text) } });

test('each action has one key, also after changes', () => {
  const keys = new Keys();
  assert.equal(keys.action('KeyW'), 'forward');
  assert.equal(keys.action('ArrowUp'), 'forward');
  assert.ok(keys.change('use', 'KeyW'));
  assert.equal(keys.action('KeyW'), 'use');
  // The action that lost its key gets the free one.
  assert.equal(keys.action('KeyE'), 'forward');
  assert.equal(new Set(ACTIONS.map((action) => keys.name(action))).size, ACTIONS.length);
});

test('the changes stay for the next visit, and go with a reset', () => {
  assert.equal(new Keys().action('KeyW'), 'use');
  new Keys().reset();
  assert.equal(new Keys().action('KeyW'), 'forward');
});

test('an action that is new in this version gets a free key if the player has used its first key', () => {
  storage.set('keys', '{"iso":"KeyT"}');
  const keys = new Keys();
  assert.equal(keys.action('KeyT'), 'iso');
  assert.equal(keys.action('KeyI'), 'tour');
  keys.reset();
});

test('keys of the browser and broken storage change nothing', () => {
  const keys = new Keys();
  for (const code of ['Escape', 'Tab', 'Enter', 'ArrowLeft', 'F5', 'MetaLeft']) assert.equal(keys.change('run', code), false);
  for (const text of ['{', '[1]', '7', '"x"', '{"use":5,"run":"Escape","nobody":"KeyX"}']) {
    storage.set('keys', text);
    assert.equal(new Keys().name('use'), 'E');
    assert.equal(new Keys().name('run'), 'Shift');
  }
});

test('a key shows the letter of this keyboard', () => {
  const keys = new Keys();
  keys.reset();
  keys.learn('KeyW', 'z');
  keys.learn('ShiftLeft', 'Shift');
  assert.equal(keys.name('forward'), 'Z');
  assert.equal(keys.name('run'), 'Shift');
  assert.equal(keys.name('strike'), 'Space');
});
