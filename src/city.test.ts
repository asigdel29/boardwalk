// Checks the city plan: map shape, street connectivity and path rules. Run with "npm test".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLS, DEPTH, LOTS, RAMPS, STATIONS, centre, closeBox, codeAt, findPath, groundHeight, isFree, isOpen, isStreet, nearestFree, rampEnd, toTile, trackHeight } from './city.ts';

test('lots cover each tile one time', () => {
  assert.equal(LOTS.reduce((sum, lot) => sum + lot.size ** 2, 0), COLS * DEPTH);
});

test('every street tile can be reached from the spawn point', () => {
  const spawn = centre(34, 31);
  let streets = 0;
  for (let y = 0; y < DEPTH; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!isStreet(x, y)) continue;
      streets++;
      assert.ok(findPath(spawn, centre(x, y)), `street ${x},${y} is cut off`);
    }
  }
  assert.ok(streets > 300, `only ${streets} street tiles`);
});

test('paths never cross a closed tile', () => {
  const path = findPath(centre(34, 31), centre(6, 45))!;
  assert.ok(path.length > 2);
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
  assert.ok(!isFree(lake));
  const shore = nearestFree(lake);
  assert.ok(isOpen(toTile(shore.x), toTile(shore.z)) && findPath(centre(34, 31), shore));
});

test('a walk along a street goes around the ramps', () => {
  for (const ramp of RAMPS) closeBox(rampEnd(ramp));
  for (const ramp of RAMPS) {
    const at = (along: number): { x: number; z: number } => ({ x: ramp.x + Math.sin((ramp.turns * Math.PI) / 2) * along, z: ramp.z + Math.cos((ramp.turns * Math.PI) / 2) * along });
    const { x0, x1, z0, z1 } = rampEnd(ramp);
    const path = findPath(at(11), at(-6))!;
    assert.ok(path.length > 0);
    let from = at(11);
    for (const p of path) {
      for (let t = 0; t <= 1; t += 0.01) {
        const [x, z] = [from.x + (p.x - from.x) * t, from.z + (p.z - from.z) * t];
        assert.ok(Math.hypot(x - Math.max(x0, Math.min(x1, x)), z - Math.max(z0, Math.min(z1, z))) > 0.55, `ramp at ${ramp.x},${ramp.z} stops the walk at ${x},${z}`);
      }
      from = p;
    }
  }
});

test('every ride waits on an open tile that the player can reach', () => {
  for (const s of STATIONS) {
    assert.ok(isOpen(toTile(s.x), toTile(s.z)), `${s.kind} at ${s.x},${s.z} is on ${codeAt(toTile(s.x), toTile(s.z))}`);
    assert.ok(findPath(centre(34, 31), s), `${s.kind} at ${s.x},${s.z} is cut off`);
  }
});

test('no check of the lists is empty', () => {
  assert.ok(RAMPS.length > 1 && STATIONS.length > 3, `${RAMPS.length} ramps and ${STATIONS.length} rides`);
});

test('ramps stand on streets and rise from the ground', () => {
  for (const { x, z, turns } of RAMPS) {
    const at = (along: number): number => groundHeight({ x: x + Math.sin((turns * Math.PI) / 2) * along, z: z + Math.cos((turns * Math.PI) / 2) * along });
    assert.ok(isStreet(toTile(x), toTile(z)), `ramp at ${x},${z} is not on a street`);
    assert.ok(at(0.2) < 0.1 && at(4.2) > 1.1 && at(4.6) === 0, `ramp at ${x},${z} has the wrong shape`);
  }
});

test('the track is level at both ends', () => {
  assert.equal(trackHeight(0, 0), 0);
  assert.equal(trackHeight(56, 0), 0);
  assert.ok(trackHeight(11, 0) > 1.6 && trackHeight(14, 0) === 0);
});
