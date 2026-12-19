// Tests of the paper: it hangs without a tear, tears under a pull, and falls out of the window.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Sheet } from './sheet.ts';

test('the sheet hangs still without tears', () => {
  const sheet = new Sheet(1400, 800, 34);
  for (let i = 0; i < 240; i++) sheet.advance(1 / 60);
  assert.equal(sheet.tears, 0);
  let lowest = 0;
  for (let i = 0; i < sheet.count; i++) lowest = Math.max(lowest, sheet.place[i * 3 + 1]);
  assert.ok(lowest > 800 && lowest < 900, `the lower edge hangs at ${lowest}`);
});

test('a pull tears the sheet without loss of paper, and the rest falls', () => {
  const sheet = new Sheet(390, 800, 30);
  const points = sheet.count;
  sheet.grab(1, 200, 300);
  for (let i = 0; i < 60; i++) {
    sheet.move(1, 200 + i * 3, 300 + i * 8);
    sheet.advance(1 / 60);
  }
  assert.ok(sheet.tears > 8, `${sheet.tears} tears`);
  assert.equal(sheet.count, points + sheet.tears);
  for (const point of sheet.cells) assert.ok(point < sheet.count);
  for (let i = 0; i < sheet.count * 3; i++) assert.ok(Number.isFinite(sheet.place[i]));
  sheet.drop();
  let seconds = 0;
  while (!sheet.gone && seconds < 5) {
    sheet.advance(1 / 60);
    seconds += 1 / 60;
  }
  assert.ok(seconds < 2, `the sheet fell for ${seconds} s`);
});
