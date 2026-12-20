// The city in 3D: turns the lots of the city plan into solids and gives the boxes that block movement.
import { CHUNK, KERB, LOTS, LOW, RAMP, RAMPS, SIDES, TILE, centre, codeAt, isStreet, rampEnd, tileRandom, toTile } from './city';
import type { Box, Lot } from './city';
import { CIVIC } from './civic';
import { gantry } from './gantry';
import { GROUNDS } from './grounds';
import { Kit } from './kit';
import type { Lamp, Piece, Triple } from './kit';
import { PLACES, billboard } from './places';
import { marble } from './props';
import type { Builder } from './props';
import { ROADS, ramp } from './roads';
import { PIERS, coast, horizon } from './sea';
import { STOPS, runsEast, signFoot } from './stops';
import { POSTERS } from './texts';
import { TOWN } from './town';

/** Axis-aligned box that stops the walker and the camera. */
export type Blocker = Box & { height: number };

/** Result of one chunk: the pieces to draw, the blockers, the places where smoke rises as [x, y, z], and the lamps. */
export type Built = { pieces: Piece[]; blockers: Blocker[]; chimneys: Triple[]; lamps: Lamp[] };

/** Builder for each map letter. */
const BUILDERS: Record<string, Builder> = { ...TOWN, ...CIVIC, ...GROUNDS, ...ROADS, ...PIERS, ...PLACES };

/** Quarter turns that put the front of a lot on the nearest street; ways and the chess square follow the compass. */
function facing({ code, x, y, size }: Lot): number {
  if ('#=+xX'.includes(code)) return 0;
  const isRoad = (tx: number, ty: number): boolean => isStreet(tx, ty) || codeAt(tx, ty) === 'x';
  const mid = Math.floor(size / 2);
  for (let reach = 0; reach < 3; reach++) {
    if (isRoad(x + mid, y + size + reach)) return 0;
    if (isRoad(x + size + reach, y + mid)) return 1;
    if (isRoad(x + mid, y - 1 - reach)) return 2;
    if (isRoad(x - 1 - reach, y + mid)) return 3;
  }
  return 0;
}

/** Box of w by d around a place on the map. */
const blocker = (x: number, z: number, w: number, d: number, height: number): Blocker => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, height });

/** Plots under a lot: the squares of the chessboard. */
function plots(k: Kit, { x, y, size }: Lot): void {
  for (let j = y; j < y + size; j++) {
    for (let i = x; i < x + size; i++) {
      const c = centre(i, j);
      k.box([c.x, -3, c.z], [TILE, 3 + KERB, TILE], ...marble((i + j) % 2 === 0));
    }
  }
}

/** Builds one lot and gives its blockers. */
function buildLot(k: Kit, lot: Lot): Blocker[] {
  const { code, x, y, size } = lot;
  const mid = centre(x + (size - 1) / 2, y + (size - 1) / 2);
  if (code === '~') return [blocker(mid.x, mid.z, TILE, TILE, -1)];
  const paved = LOW.includes(code);
  if (!paved) plots(k, lot);
  const turns = facing(lot);
  const [sin, cos] = SIDES[turns];
  const blockers: Blocker[] = [];
  k.place(mid.x, paved ? 0 : KERB, mid.z, turns, () => {
    for (const [width, depth, height, right = 0, front = 0] of BUILDERS[code](k, (salt) => tileRandom(x, y, salt), lot) ?? []) {
      const [w, d] = turns % 2 ? [depth, width] : [width, depth];
      blockers.push(blocker(mid.x + right * cos + front * sin, mid.z + front * cos - right * sin, w, d, height));
    }
  });
  return blockers;
}

/** Posters stand beside the railway and face the street next to it. */
function posters(k: Kit, { x, y }: Lot): void {
  const c = centre(x, y);
  const text = POSTERS[(x + y) % POSTERS.length];
  if (y % 4 === 1 && isStreet(x + 1, y)) k.place(c.x + 3, KERB, c.z, 1, () => billboard(k, text, y % 8 === 1));
  if (x % 3 === 1 && isStreet(x, y - 1)) k.place(c.x, KERB, c.z - 3, 2, () => billboard(k, text, x % 2 === 0));
}

/** Builds the lots with their first tile in one chunk; cx and cy count chunks from the north-west corner. */
export function buildChunk(cx: number, cy: number): Built {
  const k = new Kit();
  const mine = (x: number, y: number): boolean => Math.floor(x / CHUNK) === cx && Math.floor(y / CHUNK) === cy;
  const lots = LOTS.filter(({ x, y }) => mine(x, y));
  const blockers = lots.flatMap((lot) => buildLot(k, lot));
  for (const lot of lots) if (lot.code === '+') posters(k, lot);
  for (const stop of STOPS.filter(({ x, y }) => mine(x, y))) {
    const foot = signFoot(stop);
    k.place(foot.x, 0, foot.z, Number(runsEast(stop)), () => gantry(k, stop.id));
  }
  for (const at of RAMPS.filter(({ x, z }) => mine(toTile(x), toTile(z)))) {
    k.place(at.x, 0, at.z, at.turns, () => ramp(k));
    blockers.push({ ...rampEnd(at), height: RAMP.height - 0.25 });
  }
  coast(k, cx * CHUNK, cy * CHUNK);
  return { pieces: k.pieces(), blockers, chimneys: k.marks.map((m) => [m.x, m.y, m.z]), lamps: k.lights };
}

/** Builds the sea and everything on the horizon. */
export function buildHorizon(): Built {
  const k = new Kit();
  horizon(k);
  return { pieces: k.pieces(), blockers: [], chimneys: [], lamps: [] };
}
