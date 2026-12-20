// The ways through the city: streets with their furniture, bridges, the railway and the wooden ramps.
import { RAMP, SIDES, TILE, codeAt, isStreet, rampHeight } from './city';
import type { Lot } from './city';
import { P } from './kit';
import type { Corner, Kit } from './kit';
import { CORNERS, around, bench, flag, hydrant, lamp, postbox, trafficLight } from './props';
import type { Builder, Footprint, Random } from './props';
import { STREET_NAMES } from './texts';

/** Railway track with telegraph poles and signals. */
const rail: Builder = (k, r, lot) => {
  const vertical = codeAt(lot.x, lot.y + 1) === '+' || codeAt(lot.x, lot.y - 1) === '+';
  k.place(0, 0, 0, Number(vertical), () => {
    k.box([0, 0, 0], [TILE, 0.14, 4.2], P.leaves, 0.95, 7);
    for (let x = -3.6; x < 4; x += 0.8) k.box([x, 0.12, 0], [0.34, 0.14, 2.9], P.plain, 0.02);
    for (const z of [-0.9, 0.9]) {
      k.box([0, 0.24, z], [TILE, 0.04, 0.3], P.plain, 0.02);
      k.box([0, 0.26, z], [TILE, 0.16, 0.12]);
    }
    if (lot.x % 2) return;
    // Telegraph pole.
    k.tube([0, 0, 3.2], 0.07, 0.1, 5.6, P.plain, 0.02, 7);
    for (const y of [4.6, 5.1]) {
      k.box([0, y, 3.2], [0.1, 0.1, 1.5], P.plain, 0.02);
      for (const z of [-0.6, -0.3, 0.3, 0.6]) k.tube([0, y + 0.1, 3.2 + z], 0.04, 0.06, 0.16, P.plain, 1, 6);
    }
    if (r(1) < 0.4) {
      // Signal.
      k.tube([2.4, 0, -2.8], 0.08, 0.1, 4, P.stripes, 1, 8);
      k.box([2.8, 3.5, -2.8], [1, 0.26, 0.06], P.stripes);
    }
  });
};

/** Arch of a bridge over the water, from the right to the left. */
const ARCH: Corner[] = [[4, -0.5], [4, -2.6], [3.3, -2.6]];
for (let i = 8; i >= 0; i--) ARCH.push([-3.3 * Math.cos((i * Math.PI) / 8), -2.4 + 1.5 * Math.sin((i * Math.PI) / 8)]);
ARCH.push([-3.3, -2.6], [-4, -2.6], [-4, -0.5]);

/** Distance of a bridge tower from the middle of the road. */
const TOWER = 4.2;

/** Bridge with towers, lanterns and a parapet. */
const bridge: Builder = (k, r, { x: east, y: south }) => {
  const down = isStreet(east, south - 1) && isStreet(east, south + 1);
  // Towers, lanterns and plain walls take turns.
  const step = (down ? south : east) % 3;
  k.place(0, 0, 0, Number(down), () => {
    k.box([0, -0.5, 0], [TILE, 0.5, TILE], P.cobble, 1, 3);
    for (const s of [-1, 1]) {
      // Parapet with a capped tooth every two metres.
      k.box([0, -0.6, s * 3.8], [TILE, 1.36, 0.5], P.ashlar);
      k.box([0, 0.76, s * 3.8], [TILE, 0.1, 0.66]);
      k.box([0, -0.5, s * 4.1], [TILE, 0.4, 0.16], P.frieze);
      for (const x of [-3, -1, 1, 3]) {
        k.box([x, 0.86, s * 3.8], [1, 0.5, 0.5], P.ashlar);
        k.box([x, 1.36, s * 3.8], [1.16, 0.1, 0.66]);
      }
      k.plate([0, 0, s * 3.8], ARCH, 0.4, P.ashlar);
      if (step === 0) k.place(0, 0, s * TOWER, 0, () => bridgeTower(k, r(s + 2)));
      else if (step === 1) k.place(0, 1.46, s * 3.8, 0, () => lantern(k));
    }
  });
  return step ? [] : [-TOWER, TOWER].map((at): Footprint => [2.8, 2.8, 6, down ? at : 0, down ? 0 : at]);
};

/** Round tower at the side of a bridge. */
function bridgeTower(k: Kit, wind: number): void {
  k.tube([0, -3, 0], 1.3, 1.65, 8, P.ashlar, 1, 18);
  k.ring([0, 1.6, 0], 1.42, 0.1, 'y', P.plain, 1, 18);
  for (const [x, z] of around(10, 1.45)) k.box([x, 4.5, z], [0.26, 0.5, 0.26]);
  k.tube([0, 5, 0], 1.75, 1.6, 0.5, P.plain, 1, 18);
  for (const [x, z] of around(9, 1.55)) k.box([x, 5.5, z], [0.5, 0.55, 0.5], P.ashlar);
  k.tube([0, 5.5, 0], 0.03, 1.4, 2.9, P.shingle, 0.42, 18);
  flag(k, 0, 8.3, 0, 1.8 + wind * 0.5);
  for (let i = 0; i < 4; i++) k.place(0, 0, 0, i, () => {
    k.arch([0, 2.6, 1.36], 0.5, 1.3, 0.14);
    k.arch([0, 2.7, 1.41], 0.3, 1.1, 0.12, P.plain, 0.02);
  });
}

/** Lantern that stands on a wall. */
function lantern(k: Kit): void {
  k.box([0, 0, 0], [0.5, 0.1, 0.5]);
  k.box([0, 0.1, 0], [0.34, 0.5, 0.34], P.lantern);
  k.light(0, 0, 6);
  for (const [x, z] of CORNERS) k.box([x * 0.17, 0.1, z * 0.17], [0.05, 0.5, 0.05], P.plain, 0.02);
  k.tube([0, 0.6, 0], 0.04, 0.38, 0.3, P.plain, 0.02, 4);
}

/** Street. Its sides follow the tiles around it, and a straight one has marks on the road. */
const street: Builder = (k, r, lot) => {
  k.box([0, -3, 0], [TILE, 3, TILE], P.cobble, 1, 3);
  const open = SIDES.map(([dx, dy]) => isStreet(lot.x + dx, lot.y + dy));
  for (const side of SIDES.keys()) k.place(0, 0, 0, side, () => streetSide(k, r, lot, open, side));
  const straight = open[0] === open[2] && open.filter(Boolean).length === 2;
  if (straight) k.place(0, 0, 0, Number(open[0]), () => roadMarks(k, r(1) < 0.3));
};

/** One side of a street tile with its front to +z: a pavement along the plots, or a crossing where the street goes on. */
function streetSide(k: Kit, r: Random, lot: Lot, open: boolean[], side: number): void {
  const next = (side + 1) % 4;
  const junction = open.filter(Boolean).length > 2;
  const [[dx, dy], [ex, ey]] = [SIDES[side], SIDES[next]];
  if (!open[side]) {
    pavement(k, open[(side + 3) % 4], open[next]);
    furniture(k, r(side + 20), side % 2 === 1, junction);
  }
  if (open[side] === open[next] && !(open[side] && isStreet(lot.x + dx + ex, lot.y + dy + ey))) k.box([3.4, 0, 3.4], [1.2, 0.035, 1.2], P.cobble, 0.5, 5);
  if (!junction || !open[side]) return;
  for (let i = 0; i < 5; i++) k.box([-2 + i, 0, 3.2], [0.5, 0.014, 1.5], P.plain, 0.02);
  if (open[next]) k.place(3.5, 0, 3.5, 2, () => (side % 2 ? trafficLight(k) : streetSign(k, lot)));
}

/** Pavement with its kerb; it goes to the edge of the tile on a side where the street goes on. */
function pavement(k: Kit, left: boolean, right: boolean): void {
  const [from, to] = [left ? -4 : -2.8, right ? 4 : 2.8];
  k.box([(from + to) / 2, 0, 3.4], [to - from, 0.035, 1.2], P.cobble, 0.5, 5);
  k.box([(from + to) / 2, 0, 2.76], [to - from, 0.05, 0.16]);
}

/** Dashes and drains of a street that runs along x, and on some tiles a manhole cover. */
function roadMarks(k: Kit, manhole: boolean): void {
  for (const x of [-3, -1, 1, 3]) k.box([x, 0, 0], [1.1, 0.012, 0.16], P.plain, 0.02);
  if (manhole) {
    k.tube([1.2, 0, 1.2], 0.5, 0.5, 0.014, P.checker, 1, 18);
    k.ring([1.2, 0.01, 1.2], 0.52, 0.02, 'y', P.plain, 0.02, 18);
  }
  for (const s of [-1, 1]) {
    k.box([-2.4, 0, s * 2.56], [0.7, 0.014, 0.26], P.plain, 0.02);
    for (let i = 0; i < 4; i++) k.box([-2.65 + i * 0.17, 0.005, s * 2.56], [0.05, 0.016, 0.22]);
  }
}

/** Litter bin. */
function bin(k: Kit, x: number): void {
  k.tube([x, 0, 3.7], 0.26, 0.22, 0.75, P.stripes, 1, 10);
  k.ring([x, 0.75, 3.7], 0.26, 0.03, 'y', P.plain, 0.02, 10);
}

/** Stone box with two clipped bushes. */
function planter(k: Kit, x: number): void {
  k.box([x, 0, 3.66], [0.95, 0.5, 0.62], P.ashlar);
  for (const s of [-0.24, 0.24]) k.ball([x + s, 0.66, 3.66], 0.32, P.leaves, 1, 1, 9);
}

/** Three posts with a bar between them, at the edge of the pavement. */
function bollards(k: Kit, x: number): void {
  for (const i of [-1, 0, 1]) {
    k.turned([x + i * 0.8, 0, 3], [[0.12, 0], [0.1, 0.5], [0.14, 0.56], [0.08, 0.64], [0.13, 0.78], [0, 0.88]], P.plain, 0.02, 8);
    if (i < 1) k.beam([x + i * 0.8, 0.5, 3], [x + i * 0.8 + 0.8, 0.5, 3], 0.025, P.plain, 0.02, 4);
  }
}

/** Things for a pavement at a place along x, each with the dice below which it gets the place. */
const FURNITURE: [limit: number, draw: (k: Kit, x: number) => void][] = [
  [0.12, (k, x) => hydrant(k, x, 3.72)],
  [0.24, (k, x) => k.place(x, 0, 3.6, 2, () => postbox(k))],
  [0.38, (k, x) => k.place(x, 0, 3.6, 2, () => bench(k, 0, 0))],
  [0.5, bin], [0.7, planter], [0.8, bollards],
];

/** Things on the pavement of one side of a tile: every second side has a lamp, and the dice gives the rest. */
function furniture(k: Kit, dice: number, lit: boolean, junction: boolean): void {
  if (lit || dice < 0.6) lamp(k, junction ? -2.2 : 0, 3.76, dice < 0.2);
  FURNITURE.find(([limit]) => dice < limit)?.[1](k, 2.4);
}

/** Post with the names of two streets. */
function streetSign(k: Kit, lot: Lot): void {
  k.tube([0, 0, 0], 0.05, 0.07, 3, P.plain, 0.02, 6);
  k.ball([0, 3.05, 0], 0.11, P.plain, 0.02, 1, 8);
  for (let turn = 0; turn < 4; turn++) {
    const name = STREET_NAMES[(turn % 2 ? lot.x + 1 : lot.y) % STREET_NAMES.length];
    k.place(0, 2.1 + (turn % 2) * 0.42, 0, turn, () => k.sign([0, 0, 0.02], name, 1.9, 0.36, false));
  }
}

/** Wooden take-off ramp of planks on a trestle, with its low end on the position and its way up along +z. */
export function ramp(k: Kit): void {
  const { length, width, height } = RAMP;
  k.ground([0, 0.02, length / 2], width, length, 0.3, (_x, z) => rampHeight(z / length + 0.5), P.planks);
  for (const s of [-1, 1]) {
    const x = (s * width) / 2;
    for (let i = 0; i < 8; i++) {
      const [a, b] = [i / 8, (i + 1) / 8];
      k.beam([x, rampHeight(a) - 0.02, a * length], [x, rampHeight(b) - 0.02, b * length], 0.06, P.plain, 0.02, 4);
    }
    for (const t of [0.4, 0.7, 1]) k.box([x, 0, t * length - 0.06], [0.1, rampHeight(t), 0.1]);
    k.beam([x, 0, length * 0.7], [x, height, length - 0.06], 0.04, P.plain, 1, 4);
  }
  k.box([0, 0.3, length], [width, 0.5, 0.06], P.checker);
}

/** Builders by their map letter. */
export const ROADS: Record<string, Builder> = { '+': rail, '=': bridge, '#': street };
