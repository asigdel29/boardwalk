// Checks the sky: the way of the sun, the light over a day, and the weather.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { START_HOUR, Sky, WEATHERS, sunAt } from './sky.ts';

/** Sky that uses the given random numbers again and again. */
const skyWith = (...numbers: number[]): Sky => {
  let i = 0;
  return new Sky(() => numbers[i++ % numbers.length]);
};

/** Moves a sky in steps of a frame. */
const run = (sky: Sky, seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.05) sky.step(0.05);
};

test('the sun rises in the east, is highest in the south, and sets in the west', () => {
  const [morning, noon, evening] = [sunAt(7), sunAt(12), sunAt(17)];
  assert.ok(morning[0] > 0.8 && morning[1] > 0);
  assert.ok(Math.abs(noon[0]) < 0.01 && noon[2] > 0);
  assert.ok(evening[0] < -0.8 && evening[1] > 0);
  assert.ok(noon[1] > sunAt(10)[1] && noon[1] > sunAt(14)[1]);
  assert.ok(sunAt(0)[1] < -0.6);
  for (let hour = 0; hour < 24; hour++) assert.ok(Math.abs(Math.hypot(...sunAt(hour)) - 1) < 0.001);
});

test('a visit starts with the light of the approved picture', () => {
  const light = new Sky().light();
  assert.deepEqual([light.beam, light.above, light.below, light.lamps], [1, 1, 1, 0]);
  assert.ok(Math.hypot(light.way[0] - 0.3989, light.way[1] - 0.7535, light.way[2] - 0.523) < 0.001);
});

test('the light has no jump over a day, and the lamps burn only in the dark', () => {
  const sky = new Sky();
  let before = sky.light();
  for (let hour = 0; hour <= 24; hour += 0.05) {
    sky.hour = (START_HOUR + hour) % 24;
    const now = sky.light();
    assert.ok(now.way[1] >= 0, 'the light comes from above');
    assert.ok(Math.abs(now.beam - before.beam) < 0.12 && Math.abs(now.lamps - before.lamps) < 0.2);
    // The light may come from the other side of the sky only while it has no strength.
    if (now.way[0] * before.way[0] < -0.2) assert.ok(now.beam < 0.02);
    before = now;
  }
  sky.hour = 0;
  assert.equal(sky.light().lamps, 1);
});

test('rain wets the ground, which dries again, and snow lies until it melts', () => {
  const sky = skyWith(0.99);
  sky.choose('rain');
  run(sky, 40);
  assert.equal(sky.wet, 1);
  assert.equal(sky.cover, 0);
  sky.choose('snow');
  run(sky, 80);
  assert.equal(sky.wet, 0);
  assert.equal(sky.cover, 1);
  sky.choose('clear');
  run(sky, 90);
  assert.equal(sky.cover, 0);
});

test('the weather of the city changes between clear and bad, and each kind comes', () => {
  const seen = new Set<string>();
  const sky = skyWith(0.1, 0.5, 0.3, 0.6, 0.6, 0.2, 0.9);
  let before = sky.weather;
  for (let i = 0; i < 6000; i++) {
    sky.step(0.5);
    if (sky.weather !== before) assert.ok(sky.weather === 'clear' || before === 'clear');
    before = sky.weather;
    seen.add(before);
  }
  assert.deepEqual([...seen].sort(), [...WEATHERS].sort());
});

test('lightning comes only in a storm, and never two times in a second', () => {
  const sky = skyWith(0);
  const flashes: number[] = [];
  let time = 0;
  sky.onFlash = () => flashes.push(time);
  for (; time < 60; time += 0.05) sky.step(0.05);
  assert.equal(flashes.length, 0);
  sky.choose('storm', true);
  for (; time < 120; time += 0.05) sky.step(0.05);
  assert.ok(flashes.length > 2);
  for (let i = 1; i < flashes.length; i++) assert.ok(flashes[i] - flashes[i - 1] > 1);
});
