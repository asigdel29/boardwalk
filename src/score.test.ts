// Tests of the music: note names, bars, and the length of each piece.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SCORES, heightOf, voice } from './score.ts';

test('a note name gives its height', () => {
  assert.deepEqual(['A4', 'C4', 'F#4', 'B3'].map(heightOf), [69, 60, 66, 59]);
});

test('a voice keeps the length of the word before, and joins notes with a plus', () => {
  assert.deepEqual(voice('C4:2 - | D4+E4:4', 4), [
    { at: 0, length: 2, height: 60 },
    { at: 4, length: 4, height: 62 },
    { at: 4, length: 4, height: 64 },
  ]);
});

test('a bar in the wrong place and a wrong word are errors', () => {
  assert.throws(() => voice('|C4', 4), /not a note/);
  assert.throws(() => voice('C4:3 | D4', 4), /tick 3/);
});

test('each piece has full bars, notes in order, and heights that a small loudspeaker can play', () => {
  const bars = Object.entries(SCORES).map(([mood, { notes, length, bar }]) => {
    assert.ok(notes.every(({ at }, i) => i === 0 || at >= notes[i - 1].at), mood);
    assert.ok(notes.every(({ height }) => height >= 36 && height <= 84), mood);
    return [mood, length / bar];
  });
  assert.deepEqual(Object.fromEntries(bars), { day: 32, night: 21, ride: 17, chess: 35 });
});
