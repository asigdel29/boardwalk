// Tests of the music: notes, bars, and the pieces.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCORES, voice } from './score.ts';

test('a voice keeps the length of the word before, and joins notes with a plus', () => {
  assert.deepEqual(voice('C4:2 - | F#4+B3:4', 4), [
    { at: 0, length: 2, height: 60 },
    { at: 4, length: 4, height: 66 },
    { at: 4, length: 4, height: 59 },
  ]);
});

test('a bar in the wrong place and a wrong word are errors', () => {
  assert.throws(() => voice('|C4', 4), /not a note/);
  assert.throws(() => voice('C4:3 | D4', 4), /tick 3/);
});

test('each piece has full bars, notes in order, and heights that a small loudspeaker can play', () => {
  for (const [mood, { notes, length, bar }] of Object.entries(SCORES)) {
    assert.ok(notes.every(({ at }, i) => i === 0 || at >= notes[i - 1].at), mood);
    assert.ok(notes.every(({ height }) => height >= 36 && height <= 84), mood);
    const end = Math.max(...notes.map((note) => note.at + note.length));
    assert.equal(end, length, `the last bar of "${mood}" is not full`);
    assert.equal(length % bar, 0, mood);
  }
});
