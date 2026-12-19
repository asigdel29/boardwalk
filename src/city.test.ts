// Checks the city plan: map shape, street connectivity and path rules. Run with "npm test".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLS, DEPTH, LOTS, RAMPS, STATIONS, centre, codeAt, findPath, groundHeight, isOpen, isStreet, nearestOpen, toTile, trackHeight } from './city.ts';

test('lots cover each tile one time', () => {
  assert.equal(LOTS.reduce((sum, lot) => sum + lot.size ** 2, 0), COLS * DEPTH);
});

test('every street tile can be reached from the spawn point', () => {
  const spawn = centre(34, 31);
  for (let y = 0; y < DEPTH; y++) {
    for (let x = 0; x < COLS; x++) {
      if (isStreet(x, y)) assert.ok(findPath(spawn, centre(x, y)), `street ${x},${y} is cut off`);
    }
  }
});

test('paths never cross a closed tile', () => {
  const path = findPath(centre(34, 31), centre(6, 45))!;
  let at = centre(34, 31);
  for (const p of path) {
    for (let t = 0; t <= 1; t += 0.02) {
      const x = toTile(at.x + (p.x - at.x) * t);
      const y = toTile(at.z + (p.z - at.z) * t);
      assert.ok(isOpen(x, y), `path crosses ${codeAt(x, y)} at ${x},${y}`);
    }
    at = p;
  }
});

test('water is closed and a tap on it goes to the nearest open tile', () => {
  const lake = centre(36, 33);
  assert.equal(findPath(centre(34, 31), lake), null);
  const shore = nearestOpen(lake);
  assert.ok(isOpen(toTile(shore.x), toTile(shore.z)));
});

test('every ride waits on an open tile that the player can reach', () => {
  for (const s of STATIONS) {
    assert.ok(isOpen(toTile(s.x), toTile(s.z)), `${s.kind} at ${s.x},${s.z} is on ${codeAt(toTile(s.x), toTile(s.z))}`);
    assert.ok(findPath(centre(34, 31), s), `${s.kind} at ${s.x},${s.z} is cut off`);
  }
});

test('ramps stand on streets and rise from the ground', () => {
  for (const { x, z, turns } of RAMPS) {
    const at = (along: number): number => groundHeight({ x: x + Math.sin((turns * Math.PI) / 2) * along, z: z + Math.cos((turns * Math.PI) / 2) * along });
    assert.ok(isStreet(toTile(x), toTile(z)), `ramp at ${x},${z} is not on a street`);
    assert.ok(at(0.2) < 0.1 && at(4.2) > 1.1 && at(4.6) === 0, `ramp at ${x},${z} has the wrong shape`);
  }
});

test('the track is level at both ends', () => {
  assert.equal(trackHeight(0), 0);
  assert.equal(trackHeight(56), 0);
  assert.ok(trackHeight(11) > 1.6 && trackHeight(14) === 0);
});
