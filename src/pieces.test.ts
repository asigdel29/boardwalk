// Tests of the lost pieces: a player can reach each of them, and finds it one time.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SIDES, apart, findPath, isFree } from './city.ts';
import { PIECES, Pieces, squareOf } from './pieces.ts';
import { Ride } from './ride.ts';

/** Storage of a browser, as a map. */
const storage = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (name: string) => storage.get(name) ?? null, setItem: (name: string, text: string) => storage.set(name, text) } });

/** The pieces in the air, with the start of the run to each of them and its quarter turns. */
const JUMPS: [number, { x: number; z: number; turns: number }][] = [[7, { x: 244, z: 340, turns: 2 }], [12, { x: 52, z: 200, turns: 2 }], [13, { x: 212, z: 146, turns: 0 }]];

test('White has its sixteen pieces', () => {
  const count = (kind: string): number => PIECES.filter((piece) => piece.kind === kind).length;
  assert.deepEqual(['pawn', 'rook', 'knight', 'bishop', 'queen', 'king'].map(count), [8, 2, 2, 2, 1, 1]);
});

test('a walker can reach each piece on the ground', () => {
  PIECES.forEach((piece, i) => {
    if (JUMPS.some(([n]) => n === i)) return;
    assert.ok(isFree(piece) && findPath({ x: 276, z: 252 }, piece), `piece ${i}`);
    assert.ok(new Pieces().take({ x: piece.x, y: piece.y - 0.35, z: piece.z }));
    storage.clear();
  });
});

test('a bike at full speed reaches the pieces in the air, and a walker does not', () => {
  for (const [i, { x, z, turns }] of JUMPS) {
    const pieces = new Pieces();
    assert.equal(pieces.take({ x: PIECES[i].x, y: 0.2, z: PIECES[i].z }), false);
    const ride = new Ride({ kind: 'bike', x, z, heading: (turns * Math.PI) / 2 });
    // The dirt track is too short for a run from a stop.
    if (i === 13) ride.speed = 12;
    const [sin, cos] = SIDES[turns];
    let found = false;
    for (let t = 0; t < 600 && !found; t++) {
      ride.step({ gas: 1, steer: 0, hop: false, boost: false }, 1 / 60, () => false);
      found = pieces.take(ride.at);
    }
    assert.ok(found, `piece ${i} from ${x}, ${z} to ${sin}, ${cos}, nearest at ${apart(ride.at, PIECES[i])}`);
    storage.clear();
  }
});

test('found pieces stay found, and broken storage has none', () => {
  const first = new Pieces();
  assert.ok(first.take(PIECES[3]));
  assert.equal(first.take(PIECES[3]), false);
  assert.deepEqual([...new Pieces().found], [3]);
  new Pieces().reset();
  for (const text of ['{}', '[99, -1, "a", 2.5]', 'x']) {
    storage.set('pieces', text);
    assert.equal(new Pieces().found.size, 0);
  }
});

test('the city has the squares of a chessboard', () => {
  assert.equal(squareOf({ x: 1, z: 399 }), 'A1');
  assert.equal(squareOf({ x: 399, z: 1 }), 'H8');
  assert.equal(squareOf({ x: -5, z: 900 }), 'A1');
});
