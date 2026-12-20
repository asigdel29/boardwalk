// The water around the city: the sea wall, the piers, and the horizon with its hills, castles and lighthouses.
import { CHUNK, COLS, DEPTH, KERB, SIDES, TILE, centre, codeAt, isStreet, tileRandom } from './city';
import { P } from './kit';
import type { Kit } from './kit';
import { CORNERS, around, barrel, chessPiece, crate, door, scaled } from './props';
import type { Builder, Random } from './props';

/** Wooden pier with a rowing boat. */
const pier: Builder = (k, _r, lot) => {
  const side = lot.size * TILE;
  k.box([0, -0.35, 0], [side, 0.35, side * 0.5], P.planks);
  k.box([0, -0.35, 0], [side * 0.5, 0.36, side], P.planks);
  for (const [sx, sz] of CORNERS) {
    const [x, z] = [sx * 0.46 * side, sz * 0.22 * side];
    k.tube([x, -2, z], 0.2, 0.22, 3, P.plain, 1, 10);
    for (const y of [0.5, 0.64]) k.ring([x, y, z], 0.22, 0.05, 'y', P.plain, 0.02, 10);
  }
  // Life belt, lobster pots and a moored rowing boat.
  k.box([side * 0.2, 0, side * 0.42], [0.1, 1.2, 0.1], P.plain, 0.02);
  k.ring([side * 0.2, 0.95, side * 0.42 + 0.08], 0.26, 0.08, 'z', P.stripes, 1, 14);
  crate(k, -side * 0.16, 0, side * 0.4, 0.7);
  barrel(k, -side * 0.06, side * 0.42, 0.9);
  rowingBoat(k, side * 0.4, -1.1, side * 0.38);
};

/** Small open boat with benches and oars. */
function rowingBoat(k: Kit, x: number, y: number, z: number): void {
  k.reshape((c) => {
    c.plate([0, 0, 0], [[-0.6, -1.3], [0.6, -1.3], [0.72, 0.2], [0.4, 1.4], [0, 1.9], [-0.4, 1.4], [-0.72, 0.2]], 0.6, P.planks);
    c.plate([0, 0, -0.3], [[-0.46, -1.15], [0.46, -1.15], [0.56, 0.2], [0.3, 1.25], [0, 1.6], [-0.3, 1.25], [-0.56, 0.2]], 0.06, P.plain, 0.02);
  }, (g) => g.rotateX(Math.PI / 2).translate(x, y + 0.3, z));
  for (const dz of [-0.7, 0.4]) k.box([x, y + 0.6, z + dz], [1.1, 0.08, 0.28]);
  for (const s of [-1, 1]) k.beam([x + s * 0.2, y + 0.75, z - 0.9], [x + s * 0.9, y + 0.7, z + 1], 0.035);
}

/** Piers and bridges stand in the water, so the land next to them has a sea wall too. */
const wet = (x: number, y: number): boolean => '~=db'.includes(codeAt(x, y));

/** Sea wall, foam and rocks on every side of the land tiles of one chunk that meet the water. */
export function coast(k: Kit, x0: number, y0: number): void {
  for (let y = y0; y < Math.min(DEPTH, y0 + CHUNK); y++) {
    for (let x = x0; x < Math.min(COLS, x0 + CHUNK); x++) {
      if (wet(x, y)) continue;
      const c = centre(x, y);
      SIDES.forEach(([dx, dy], side) => {
        if (!wet(x + dx, y + dy) || codeAt(x + dx, y + dy) === '=') return;
        k.place(c.x, 0, c.z, side, () => seaWall(k, (salt) => tileRandom(x, y, salt + side * 7), isStreet(x, y)));
      });
    }
  }
}

/** One side of a tile that meets the water at +z; a quay along a street is lower and has bollards. */
function seaWall(k: Kit, r: Random, quay: boolean): void {
  k.box([0, -3, 4.02], [TILE, 3.02 + (quay ? 0 : KERB), 0.14], P.ashlar);
  k.box([0, quay ? 0 : KERB - 0.02, 3.86], [TILE, 0.16, 0.5]);
  // The strip is a thin box; its top texture runs from the wall out to sea.
  k.reshape((c) => c.box([0, 0, 0], [TILE, 1.3, 0.02], P.foam, 0), (g) => g.rotateX(Math.PI / 2).translate(0, -1.17, 4.1));
  if (quay) for (const x of [-2.6, 0, 2.6]) k.turned([x, 0.1, 3.8], [[0.2, 0], [0.16, 0.3], [0.26, 0.4], [0.2, 0.5], [0, 0.54]], P.plain, 0.02, 8);
  if (r(2) < 0.5) for (let i = 0; i < 4; i++) k.ball([-3 + r(i + 3) * 6, -1.2, 4.6 + r(i + 9) * 0.8], 0.3 + r(i + 5) * 0.4, P.rock, 1, 0.7, 7);
  if (r(17) < 0.3) {
    // Mooring ring and a ladder.
    k.ring([1.5, -0.5, 4.14], 0.2, 0.04, 'z', P.plain, 0.02, 10);
    for (let i = 0; i < 4; i++) k.box([-1.8, -0.3 - i * 0.28, 4.16], [0.5, 0.06, 0.1], P.plain, 0.02);
  }
}

/** The sea, the hills, castles and lighthouses on the horizon, and the two kings that watch the board from the sea. */
export function horizon(k: Kit): void {
  const [midX, midZ] = [(COLS * TILE) / 2, (DEPTH * TILE) / 2];
  k.box([midX, -1.3, midZ], [3200, 0.1, 3200], P.water, 0);
  for (const [i, [x, z]] of around(26, 1).entries()) {
    const reach = 720 + tileRandom(i, 1) * 260;
    const height = 30 + tileRandom(i, 2) * 62;
    const r = 70 + tileRandom(i, 3) * 60;
    k.turned([midX + x * reach, -3, midZ + z * reach], [[r, 0], [r * 0.72, height * 0.3], [r * 0.4, height * 0.66], [r * 0.14, height * 0.94], [0, height]], P.rock, 1, 11);
  }
  for (const a of [0.9, 2.7, 4.9]) k.place(midX + Math.sin(a) * 600, -2, midZ + Math.cos(a) * 600, 0, () => castle(k));
  chessPiece(k, 'king', [midX - 30, -2, -150], 12, true);
  chessPiece(k, 'king', [midX + 10, -2, DEPTH * TILE + 150], 12, false);
  k.place(-14, -1.4, 60, 0, () => lighthouse(k));
  k.place(COLS * TILE + 16, -1.4, 110, 1, () => lighthouse(k));
}

/** Large castle on a rock, in simple forms because it is far away. */
function castle(k: Kit): void {
  k.turned([0, 0, 0], [[60, 0], [44, 8], [34, 20], [0, 22]], P.rock, 1, 13);
  k.box([0, 18, 0], [34, 18, 34]);
  k.teeth([0, 36, 0], 34, 34, 3);
  for (const [x, z] of scaled(CORNERS, 17)) {
    k.tube([x, 14, z], 5, 5.6, 32, P.plain, 1, 12);
    k.tube([x, 46, z], 0.1, 7, 14, P.plain, 0.3, 12);
  }
  k.tube([0, 30, 0], 7, 8, 34, P.plain, 1, 12);
  k.tube([0, 64, 0], 0.1, 10, 20, P.plain, 0.3, 12);
}

/** Lighthouse on rocks off the board. */
function lighthouse(k: Kit): void {
  k.turned([0, 0, 0], [[7, 0], [5.4, 0.8], [3.6, 1.5], [0, 1.8]], P.rock, 1, 11);
  k.tube([0, 1.4, 0], 1.3, 2, 12, P.stripes, 1, 18);
  k.tube([0, 13.4, 0], 1.9, 1.9, 0.3, P.plain, 0.02, 18);
  k.tube([0, 13.7, 0], 1, 1, 1.8, P.stripes, 1, 12);
  k.tube([0, 15.5, 0], 0.05, 1.5, 1.2, P.plain, 0.02);
  door(k, 0, 1.6, 1.96, 0.9, 1.9, false);
}

/** Builders by their map letter; the sea itself has none, because it is one plane. */
export const PIERS: Record<string, Builder> = { d: pier, b: pier };
