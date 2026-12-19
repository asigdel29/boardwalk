// Parts that many buildings and streets share: chess pieces, plants, joinery, columns and street furniture.
import { Kit, P } from './kit';
import type { Corner, Triple } from './kit';
import type { Lot } from './city';

/** Repeatable random source in [0, 1) for one lot. */
export type Random = (salt: number) => number;

/** Draws one lot around its centre with the front to +z, and gives its solid parts. */
export type Builder = (k: Kit, r: Random, lot: Lot) => Footprint[] | void;

/** Solid part of a lot: width, depth and height in metres, then its distance from the middle of the lot to the right and to the front. */
export type Footprint = [number, number, number, number?, number?];

/** Chess pieces that can stand as statues. */
type PieceKind = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';

/** Foot that all pieces share, as [radius, height] pairs for a piece about 5 m tall. */
const FOOT: Corner[] = [[1.5, 0], [1.55, 0.16], [1.5, 0.34], [1.3, 0.42], [1.34, 0.6], [1.2, 0.72], [1.24, 0.92], [0.95, 1.1], [0.75, 1.5]];

/** Outline of each piece above the foot. */
const PIECE: Record<PieceKind, Corner[]> = {
  pawn: [[0.45, 2.3], [0.8, 2.45], [0.84, 2.58], [0.5, 2.7], [0.46, 2.86], [0.7, 3.1], [0.82, 3.45], [0.74, 3.8], [0.45, 4.1], [0, 4.22]],
  rook: [[0.62, 3], [0.95, 3.2], [1, 3.36], [0.8, 3.5], [1.12, 3.8], [1.16, 4.5], [0.8, 4.5], [0.8, 4.1], [0, 4.1]],
  knight: [[0.9, 1.6], [1.1, 1.75], [0, 1.75]],
  bishop: [[0.42, 2.8], [0.86, 2.98], [0.9, 3.1], [0.5, 3.24], [0.6, 3.36], [0.45, 3.5], [0.8, 4], [0.78, 4.4], [0.5, 5], [0.18, 5.34], [0.26, 5.5], [0.18, 5.68], [0, 5.74]],
  queen: [[0.46, 3.2], [0.95, 3.4], [1, 3.54], [0.6, 3.68], [0.7, 3.82], [0.52, 3.98], [0.7, 4.6], [1.1, 5.3], [0.95, 5.3], [0.6, 5.1], [0.3, 5.46], [0.34, 5.7], [0, 5.95]],
  king: [[0.5, 3.4], [1, 3.6], [1.05, 3.76], [0.62, 3.92], [0.74, 4.06], [0.55, 4.2], [0.72, 4.8], [1.02, 5.36], [0.96, 5.5], [0.4, 5.74], [0.2, 5.9], [0, 5.92]],
};

/** Side view of the horse head, with the muzzle to the right. */
export const HORSE: Corner[] = [
  [-1, 1.7], [0.95, 1.7], [0.95, 2.05], [0.62, 2.5], [0.42, 2.95], [0.52, 3.2], [0.85, 3.12], [1.2, 2.86], [1.52, 2.84], [1.72, 3.02],
  [1.7, 3.36], [1.42, 3.78], [1.18, 4.2], [0.94, 4.62], [0.78, 5.3], [0.46, 4.96], [0.22, 5.12], [-0.3, 4.86], [-0.78, 4.3], [-1.08, 3.5], [-1.16, 2.6],
];

/** Giant chess piece; black pieces use dark marble. */
export function chessPiece(k: Kit, kind: PieceKind, at: Triple, scale: number, black: boolean): void {
  const skin = black ? P.darkMarble : P.lightMarble;
  const tone = black ? 0 : 1;
  const accent = black ? 1 : 0.02;
  const put = (x: number, y: number, z: number): Triple => [at[0] + x * scale, at[1] + y * scale, at[2] + z * scale];
  k.turned(at, [...FOOT, ...PIECE[kind]].map(([r, y]): Corner => [r * scale, y * scale]), skin, tone, 24);
  if (kind === 'rook') {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      k.box(put(Math.sin(a) * 0.96, 4.5, Math.cos(a) * 0.96), [0.38 * scale, 0.4 * scale, 0.38 * scale], skin, tone);
    }
  }
  if (kind === 'knight') {
    k.plate(at, HORSE.map(([x, y]): Corner => [x * scale, y * scale]), 1 * scale, skin, tone, 0.16 * scale);
    for (const s of [-1, 1]) {
      k.ball(put(0.72, 4.16, s * 0.48), 0.13 * scale, P.plain, accent, 1, undefined, 8);
      k.ball(put(1.5, 3.2, s * 0.46), 0.07 * scale, P.plain, accent, 1, undefined, 6);
      k.beam(put(0.5, 3.2, s * 0.5), put(0.96, 4.56, s * 0.5), 0.05 * scale, P.plain, accent);
      k.beam(put(1, 3.05, s * 0.5), put(1.36, 3.82, s * 0.5), 0.05 * scale, P.plain, accent);
    }
    // Mane: a comb of plates down the neck.
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      k.ball(put(-0.28 - t * 0.9 + t * t * 0.22, 4.9 - t * 2.3, 0), (0.34 - t * 0.04) * scale, skin, tone, 1.2, undefined, 8);
    }
  }
  if (kind === 'bishop') k.beam(put(0.1, 4.3, 0.74), put(0.5, 4.9, 0.42), 0.07 * scale, P.plain, accent);
  if (kind === 'queen') {
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      k.ball(put(Math.sin(a) * 1.02, 5.4, Math.cos(a) * 1.02), 0.17 * scale, skin, tone, 1, undefined, 8);
    }
  }
  if (kind === 'king') {
    k.box(put(0, 5.8, 0), [0.26 * scale, 1.3 * scale, 0.26 * scale], P.plain, tone);
    k.box(put(0, 6.4, 0), [0.92 * scale, 0.26 * scale, 0.26 * scale], P.plain, tone);
  }
}

/** Broad-leaved tree: a forked trunk and a crown of many puffs; the size also seeds its form. */
function broadleaf(k: Kit, x: number, z: number, size: number, seed: number): void {
  const y = (n: number): number => n * size;
  k.tube([x, 0, z], 0.14 * size, 0.2 * size, 1.5 * size, P.plain, 0.02, 7);
  k.tube([x, 0, z], 0.18 * size, 0.36 * size, 0.22 * size, P.plain, 0.02, 7);
  for (let i = 0; i < 3; i++) {
    const a = seed * 9 + i * 2.1;
    k.beam([x, y(1.2), z], [x + Math.sin(a) * 0.8 * size, y(2.1), z + Math.cos(a) * 0.8 * size], 0.07 * size, P.plain, 0.02);
  }
  const puffs = 11;
  for (let i = 0; i < puffs; i++) {
    // Golden-angle steps spread the puffs over an egg shape.
    const lift = 1 - (2 * (i + 0.5)) / puffs;
    const a = i * 2.4 + seed * 6;
    const out = Math.sqrt(1 - lift * lift) * 0.95;
    const r = 0.62 + ((i * 0.37 + seed) % 1) * 0.28;
    k.ball([x + Math.sin(a) * out * size, y(2.75 + lift * 0.85), z + Math.cos(a) * out * size], r * size, P.leaves, 1, 0.95, undefined, 9);
  }
}

/** Fir tree: tiers of branches with ragged tips. */
function fir(k: Kit, x: number, z: number, size: number): void {
  k.tube([x, 0, z], 0.12 * size, 0.18 * size, size, P.plain, 0.02, 6);
  for (let i = 0; i < 5; i++) {
    const r = (1.15 - i * 0.2) * size;
    k.reshape((c) => c.tube([0, 0, 0], 0.05, r, 1.05 * size, P.leaves, 1, 16), (g) => {
      const p = g.attributes.position;
      for (let j = 0; j < p.count; j++) {
        // Every second tip on the lower rim moves in and up.
        const tip = Math.round((Math.atan2(p.getX(j), p.getZ(j)) / Math.PI) * 8);
        if (p.getY(j) < 0.1 && Math.hypot(p.getX(j), p.getZ(j)) > 0.1 && tip % 2) p.setXYZ(j, p.getX(j) * 0.74, 0.16 * size, p.getZ(j) * 0.74);
      }
      return g.translate(x, (0.75 + i * 0.62) * size, z);
    });
  }
}

/** Tree of a kind that follows from its size, so that callers pass one number. */
export function tree(k: Kit, x: number, z: number, size: number): void {
  k.loosely(() => drawTree(k, x, z, size));
}

/** Solids of `tree`. */
function drawTree(k: Kit, x: number, z: number, size: number): void {
  const pick = (size * 37.7) % 1;
  if (pick < 0.28) return fir(k, x, z, size);
  if (pick < 0.42) {
    // Cypress.
    k.tube([x, 0, z], 0.1 * size, 0.14 * size, 0.6 * size, P.plain, 0.02, 6);
    k.turned([x, 0.45 * size, z], [[0, 0], [0.5 * size, 0.4 * size], [0.62 * size, 1.1 * size], [0.45 * size, 2.4 * size], [0, 3.9 * size]], P.leaves, 1, 10);
    return undefined;
  }
  return broadleaf(k, x, z, size, pick);
}

/** Clipped hedge plant in the form of a pawn. */
export function topiary(k: Kit, x: number, z: number, size: number): void {
  k.loosely(() => drawTopiary(k, x, z, size));
}

/** Solids of `topiary`. */
function drawTopiary(k: Kit, x: number, z: number, size: number): void {
  k.box([x, 0, z], [0.9 * size, 0.5 * size, 0.9 * size], P.planks, 1);
  const shape: Corner[] = [[0.42, 0.5], [0.4, 0.75], [0.2, 1.3], [0.36, 1.4], [0.2, 1.52], [0.36, 1.75], [0.34, 2], [0, 2.2]];
  k.turned([x, 0, z], shape.map(([r, y]): Corner => [r * size, y * size]), P.leaves, 1, 12);
}

/** Round bush of three clumps. */
export function bush(k: Kit, x: number, z: number, size: number): void {
  k.ball([x, 0.34 * size, z], 0.46 * size, P.leaves, 1, 0.9, undefined, 9);
  k.ball([x + 0.36 * size, 0.26 * size, z + 0.12 * size], 0.34 * size, P.leaves, 1, 0.9, undefined, 8);
  k.ball([x - 0.34 * size, 0.24 * size, z + 0.14 * size], 0.32 * size, P.leaves, 1, 0.9, undefined, 8);
}

/** Bed of flowers in a low frame. */
export function flowers(k: Kit, x: number, z: number, w: number, d: number): void {
  k.box([x, 0, z], [w, 0.14, d], P.plain, 0.02);
  const across = Math.max(1, Math.round(w / 0.36));
  const deep = Math.max(1, Math.round(d / 0.36));
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < deep; j++) {
      const at: Triple = [x - w / 2 + ((i + 0.5) * w) / across, 0.14, z - d / 2 + ((j + 0.5) * d) / deep];
      const height = 0.2 + ((i * 7 + j * 5) % 4) * 0.06;
      k.beam(at, [at[0], at[1] + height, at[2]], 0.02, P.plain, 1, 4);
      k.ball([at[0], at[1] + height, at[2]], 0.1, P.plain, (i + j) % 3 ? 1 : 0.5, 0.8, undefined, 6);
    }
  }
}

/** Options of a window: shutters at the sides and a flower box on the sill. */
type WindowTrim = { shutters?: boolean; flowers?: boolean };

/** Framed window with bars, a sill and a lintel on a wall that faces +z; y is the bottom of the glass. */
export function win(k: Kit, x: number, y: number, z: number, w: number, h: number, trim: WindowTrim = {}): void {
  k.box([x, y - 0.1, z], [w + 0.24, h + 0.2, 0.1]);
  k.glass([x, y, z + 0.06], w, h, false);
  k.box([x, y, z + 0.08], [0.06, h, 0.07]);
  k.box([x, y + h * 0.56, z + 0.08], [w, 0.06, 0.07]);
  k.box([x, y - 0.22, z + 0.1], [w + 0.44, 0.13, 0.32]);
  k.box([x, y + h + 0.1, z + 0.05], [w + 0.44, 0.18, 0.22]);
  if (trim.shutters) for (const s of [-1, 1]) k.box([x + s * (w / 2 + 0.3), y - 0.08, z + 0.02], [0.34, h + 0.16, 0.1], P.siding, 0.6);
  if (trim.flowers) {
    k.box([x, y - 0.4, z + 0.28], [w + 0.2, 0.24, 0.26], P.planks, 1);
    for (let i = 0; i < 4; i++) k.ball([x - w / 2 + ((i + 0.5) * w) / 4, y - 0.1, z + 0.3], 0.15, P.leaves, 1, 1, undefined, 7);
  }
}

/** Window with a round head, a ring of wedge stones and a sill. */
export function archWindow(k: Kit, x: number, y: number, z: number, w: number, h: number): void {
  k.arch([x, y - 0.12, z], w + 0.4, h + 0.32, 0.14, P.ashlar, 1);
  k.glass([x, y, z + 0.085], w, h, true);
  k.box([x, y, z + 0.11], [0.06, h - 0.02, 0.06]);
  k.box([x, y + h - w / 2, z + 0.11], [w, 0.06, 0.06]);
  k.box([x, y + h + 0.06, z + 0.08], [0.22, 0.34, 0.18]);
  k.box([x, y - 0.24, z + 0.1], [w + 0.5, 0.14, 0.3]);
}

/** Panelled door with a frame, steps and a lamp on each side of it. */
export function door(k: Kit, x: number, y: number, z: number, w: number, h: number, lamps = true): void {
  k.box([x, y, z], [w + 0.44, h + 0.24, 0.12]);
  k.box([x, y, z + 0.06], [w, h, 0.1], P.door, 0.02);
  k.box([x, y, z + 0.1], [0.04, h, 0.06]);
  for (const s of [-1, 1]) k.ball([x + s * 0.12, y + h * 0.46, z + 0.15], 0.05, P.plain, 1, 1, undefined, 6);
  k.box([x, y + h + 0.24, z + 0.1], [w + 0.8, 0.16, 0.36]);
  k.box([x, 0, z + 0.4], [w + 0.6, Math.max(0.12, y), 0.7], P.ashlar, 1);
  if (!lamps) return;
  for (const s of [-1, 1]) {
    k.box([x + s * (w / 2 + 0.46), y + h * 0.66, z + 0.12], [0.2, 0.34, 0.2]);
    k.tube([x + s * (w / 2 + 0.46), y + h * 0.66 + 0.34, z + 0.12], 0, 0.18, 0.16, P.plain, 0.02, 4);
  }
}

/** Fluted column with a base, a necking and a scrolled capital. */
export function column(k: Kit, x: number, y: number, z: number, height: number, r = 0.4): void {
  k.box([x, y, z], [r * 2.9, r * 0.5, r * 2.9]);
  k.ring([x, y + r * 0.75, z], r * 1.08, r * 0.26, 'y', P.plain, 1, 14);
  k.tube([x, y + r, z], r * 0.84, r, height - r * 2.4, P.fluted, 1, 14);
  k.tube([x, y + height - r * 1.5, z], r * 1.15, r * 0.84, r * 0.5, P.plain, 1, 12);
  for (const s of [-1, 1]) k.round([x + s * r * 1.05, y + height - r * 0.85, z], r * 0.42, r * 2.3, 'z', P.plain, 1, 10);
  k.box([x, y + height - r * 0.5, z], [r * 2.9, r * 0.5, r * 2.9]);
}

/** Row of columns along x. */
export function columns(k: Kit, count: number, span: number, y: number, z: number, height: number, r = 0.4): void {
  for (let i = 0; i < count; i++) column(k, -span / 2 + (span * i) / (count - 1), y, z, height, r);
}

/** Moulded cornice around a w by d block: a frieze, a row of blocks and two ledges. */
export function cornice(k: Kit, y: number, w: number, d: number, size = 1): void {
  k.box([0, y, 0], [w + 0.2 * size, 0.62 * size, d + 0.2 * size], P.frieze, 1);
  k.box([0, y + 0.62 * size, 0], [w + 0.6 * size, 0.2 * size, d + 0.6 * size]);
  k.box([0, y + 0.82 * size, 0], [w + size, 0.22 * size, d + size]);
}

/** Gable that faces the front, as on a temple: span along x, depth along z, with a relief in the field. */
export function pediment(k: Kit, y: number, z: number, span: number, height: number, depth: number, roof: number = P.plain, tone = 1): void {
  k.place(0, y, z, 1, () => k.gable([0, 0, 0], [depth, height, span], roof, tone, P.plain, 1));
  const front = z + depth / 2;
  for (const s of [-1, 1]) k.beam([s * span * 0.5, y + 0.1, front], [0, y + height + 0.05, front], 0.16);
  k.ring([0, y + height * 0.4, front - 0.2], height * 0.24, 0.07, 'z');
  k.ball([0, y + height * 0.4, front - 0.2], height * 0.12, P.plain, 0.02, 1, undefined, 8);
  for (const s of [-1, 1]) for (const i of [0.36, 0.56]) k.ball([s * span * i * 0.5, y + height * 0.2, front - 0.2], height * 0.12, P.plain, 1, 1.2, undefined, 8);
  for (const s of [-1, 0, 1]) k.ball([s * span * 0.49, y + (s ? 0.35 : height + 0.35), front - 0.1], 0.26, P.plain, 1, 1.3, undefined, 8);
}

/** Stone rail on turned posts, along x from the middle. */
export function balustrade(k: Kit, x: number, y: number, z: number, length: number): void {
  const count = Math.max(2, Math.round(length / 0.42));
  k.box([x, y, z], [length, 0.12, 0.34]);
  for (let i = 0; i < count; i++) {
    const at: Triple = [x - length / 2 + ((i + 0.5) * length) / count, y + 0.12, z];
    k.turned(at, [[0.09, 0], [0.13, 0.16], [0.05, 0.34], [0.09, 0.5]], P.plain, 1, 6);
  }
  k.box([x, y + 0.62, z], [length + 0.1, 0.14, 0.38]);
}

/** Iron rail with thin bars, along x from the middle. */
export function railing(k: Kit, x: number, y: number, z: number, length: number, height = 0.95, tone = 0.02): void {
  const count = Math.max(2, Math.round(length / 0.34));
  for (let i = 0; i <= count; i++) k.box([x - length / 2 + (i * length) / count, y, z], [0.05, height, 0.05], P.plain, tone);
  k.box([x, y + height, z], [length + 0.08, 0.07, 0.09], P.plain, tone);
}

/** Street lamp with a lantern; big lamps have two. */
export function lamp(k: Kit, x: number, z: number, twin = false): void {
  k.loosely(() => drawLamp(k, x, z, twin));
}

/** Solids of `lamp`. */
function drawLamp(k: Kit, x: number, z: number, twin: boolean): void {
  k.turned([x, 0, z], [[0.3, 0], [0.3, 0.14], [0.2, 0.2], [0.22, 0.5], [0.1, 0.66], [0.07, 2], [0.12, 2.06], [0.06, 2.14], [0.05, 3.9], [0, 3.95]], P.plain, 0.02, 8);
  const lantern = (lx: number, y: number): void => {
    k.tube([lx, y, z], 0.24, 0.15, 0.5, P.plain, 1, 4);
    k.tube([lx, y + 0.5, z], 0.05, 0.36, 0.26, P.plain, 0.02, 4);
    k.ball([lx, y + 0.82, z], 0.07, P.plain, 0.02, 1, undefined, 6);
    k.box([lx, y - 0.08, z], [0.26, 0.08, 0.26], P.plain, 0.02);
  };
  if (!twin) return lantern(x, 3.95);
  for (const s of [-1, 1]) {
    k.beam([x, 3.2, z], [x + s * 0.7, 3.6, z], 0.045, P.plain, 0.02);
    lantern(x + s * 0.7, 3.66);
  }
  k.ball([x, 4.02, z], 0.12, P.plain, 0.02, 1, undefined, 8);
  return undefined;
}

/** Flag on a pole, with a wave in the cloth. */
export function flag(k: Kit, x: number, y: number, z: number, height: number): void {
  k.loosely(() => drawFlag(k, x, y, z, height));
}

/** Solids of `flag`. */
function drawFlag(k: Kit, x: number, y: number, z: number, height: number): void {
  k.tube([x, y, z], 0.05, 0.08, height, P.plain, 0.02, 6);
  k.ball([x, y + height + 0.08, z], 0.13, P.plain, 1, 1, undefined, 8);
  for (let i = 0; i < 4; i++) k.box([x + 0.28 + i * 0.5, y + height - 1.15 + Math.sin(i * 1.3) * 0.08, z], [0.5, 1, 0.06], P.checker, 1, 900);
}

/** Long cloth that hangs from a bar on a wall that faces +z, with a piece of heraldry. */
export function banner(k: Kit, x: number, top: number, z: number, w: number, length: number, black: boolean): void {
  k.loosely(() => drawBanner(k, x, top, z, w, length, black));
}

/** Solids of `banner`. */
function drawBanner(k: Kit, x: number, top: number, z: number, w: number, length: number, black: boolean): void {
  const tone = black ? 0.02 : 1;
  const mark = black ? 1 : 0.02;
  const r = w / 2;
  k.beam([x - r - 0.2, top, z + 0.12], [x + r + 0.2, top, z + 0.12], 0.07, P.plain, mark);
  k.plate([x, top - length, z + 0.12], [[-r, 0.3 * w], [0, 0], [r, 0.3 * w], [r, length], [-r, length]], 0.06, P.plain, tone);
  k.plate([x, top - length, z + 0.15], [[-r * 0.82, 0.38 * w], [0, 0.12 * w], [r * 0.82, 0.38 * w], [r * 0.82, length * 0.97], [-r * 0.82, length * 0.97]], 0.05, P.cloth, tone);
  const middle = top - length * 0.45;
  k.plate([x, middle, z + 0.2], [[-0.2 * w, -0.24 * w], [0.2 * w, -0.24 * w], [0.12 * w, 0.02 * w], [0.22 * w, 0.2 * w], [0, 0.42 * w], [-0.22 * w, 0.2 * w], [-0.12 * w, 0.02 * w]], 0.06, P.plain, mark);
}

/** Wooden barrel with hoops. */
export function barrel(k: Kit, x: number, z: number, size = 1): void {
  k.turned([x, 0, z], [[0.3, 0], [0.38, 0.3], [0.38, 0.55], [0.3, 0.85], [0, 0.85]].map(([r, y]): Corner => [r * size, y * size]), P.planks, 1, 12);
  for (const y of [0.2, 0.64]) k.ring([x, y * size, z], 0.365 * size, 0.025 * size, 'y', P.plain, 0.02, 12);
}

/** Wooden crate with a brace; a full crate shows its load. */
export function crate(k: Kit, x: number, y: number, z: number, size: number, full = false): void {
  k.box([x, y, z], [size, size * 0.8, size], P.planks, 0.95);
  for (const s of [-1, 1]) {
    k.box([x + s * size * 0.46, y, z + size * 0.5], [size * 0.12, size * 0.82, 0.06]);
    k.box([x, y + (s > 0 ? size * 0.7 : 0), z + size * 0.5], [size, size * 0.12, 0.06]);
  }
  k.beam([x - size * 0.4, y + size * 0.1, z + size * 0.53], [x + size * 0.4, y + size * 0.7, z + size * 0.53], 0.04);
  if (!full) return;
  for (const [dx, dz] of [[-0.25, -0.25], [0.25, -0.2], [-0.2, 0.25], [0.25, 0.25], [0, 0]]) k.ball([x + dx * size, y + size * 0.84, z + dz * size], size * 0.17, P.plain, 1, 1, undefined, 8);
}

/** Park bench that faces +z. */
export function bench(k: Kit, x: number, z: number): void {
  for (const i of [0, 1, 2]) k.box([x, 0.46, z - 0.2 + i * 0.2], [1.9, 0.06, 0.15], P.plain, 1);
  for (const i of [0, 1]) k.box([x, 0.68 + i * 0.24, z - 0.32], [1.9, 0.16, 0.06], P.plain, 1);
  for (const s of [-0.8, 0.8]) {
    k.box([x + s, 0, z], [0.08, 0.46, 0.5], P.plain, 0.02);
    k.box([x + s, 0.46, z - 0.36], [0.08, 0.64, 0.08], P.plain, 0.02);
  }
}

/** Fire hydrant. */
export function hydrant(k: Kit, x: number, z: number): void {
  k.turned([x, 0, z], [[0.22, 0], [0.22, 0.1], [0.15, 0.14], [0.15, 0.6], [0.21, 0.64], [0.16, 0.8], [0, 0.9]], P.plain, 0.02, 10);
  k.round([x, 0.48, z], 0.08, 0.5, 'x', P.plain, 0.02, 8);
}

/** Pillar box for letters. */
export function postbox(k: Kit, x: number, z: number): void {
  k.turned([x, 0, z], [[0.34, 0], [0.34, 0.14], [0.29, 0.16], [0.29, 1.3], [0.36, 1.34], [0.36, 1.46], [0, 1.64]], P.plain, 0.02, 12);
  k.box([x, 1.1, z + 0.27], [0.34, 0.07, 0.06]);
  k.box([x, 0.6, z + 0.27], [0.26, 0.3, 0.06]);
}

/** Traffic light whose lamps look to +z. */
export function trafficLight(k: Kit, x: number, z: number): void {
  k.loosely(() => drawTrafficLight(k, x, z));
}

/** Solids of `trafficLight`. */
function drawTrafficLight(k: Kit, x: number, z: number): void {
  k.tube([x, 0, z], 0.07, 0.11, 3.2, P.stripes, 1, 8);
  k.box([x, 2.6, z + 0.14], [0.46, 1.3, 0.3], P.plain, 0.02);
  for (const i of [0, 1, 2]) {
    k.round([x, 2.82 + i * 0.4, z + 0.31], 0.13, 0.06, 'z', P.plain, i === 1 ? 0.5 : 1, 10);
    k.box([x, 2.95 + i * 0.4, z + 0.38], [0.32, 0.05, 0.2], P.plain, 0.02);
  }
}

/** Cafe table with a striped umbrella and two stools. */
export function cafeTable(k: Kit, x: number, z: number): void {
  k.loosely(() => drawCafeTable(k, x, z));
}

/** Solids of `cafeTable`. */
function drawCafeTable(k: Kit, x: number, z: number): void {
  k.tube([x, 0, z], 0.05, 0.05, 2.4, P.plain, 0.02, 6);
  k.tube([x, 0.72, z], 0.5, 0.5, 0.06, P.checker, 1, 14);
  k.tube([x, 2.1, z], 0.04, 1.25, 0.55, P.stripes, 1, 10);
  k.tube([x, 1.96, z], 1.25, 1.22, 0.14, P.stripes, 1, 10);
  for (const s of [-1, 1]) {
    k.tube([x + s * 0.85, 0.42, z], 0.22, 0.22, 0.07, P.plain, 1, 10);
    k.tube([x + s * 0.85, 0, z], 0.05, 0.14, 0.42, P.plain, 0.02, 6);
  }
}

/** Round clock face on a wall that faces +z. */
export function clock(k: Kit, x: number, y: number, z: number, r: number): void {
  k.round([x, y, z], r * 1.14, 0.16, 'z', P.plain, 0.02, 24);
  k.round([x, y, z + 0.06], r, 0.14, 'z', P.plain, 1, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    k.beam([x + Math.sin(a) * r * 0.76, y + Math.cos(a) * r * 0.76, z + 0.14], [x + Math.sin(a) * r * 0.92, y + Math.cos(a) * r * 0.92, z + 0.14], r * 0.035, P.plain, 0.02, 4);
  }
  k.beam([x, y, z + 0.16], [x + r * 0.44, y + r * 0.26, z + 0.16], r * 0.055, P.plain, 0.02, 4);
  k.beam([x, y, z + 0.17], [x - r * 0.1, y + r * 0.72, z + 0.17], r * 0.04, P.plain, 0.02, 4);
}

/** Water tank on legs, for flat roofs. */
export function roofTank(k: Kit, x: number, y: number, z: number, size = 1): void {
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam([x + a * 0.8 * size, y, z + b * 0.8 * size], [x + a * 0.6 * size, y + 1.4 * size, z + b * 0.6 * size], 0.07 * size, P.plain, 0.02);
  k.tube([x, y + 1.4 * size, z], 1.05 * size, 1.1 * size, 1.9 * size, P.planks, 1, 14);
  for (const h of [1.8, 2.8]) k.ring([x, y + h * size, z], 1.09 * size, 0.04 * size, 'y', P.plain, 0.02, 14);
  k.tube([x, y + 3.3 * size, z], 0.05, 1.25 * size, 0.8 * size, P.shingle, 0.5, 14);
}

/** Air handler, vents and an aerial for a flat roof of w by d; r is a repeatable random source. */
export function roofPlant(k: Kit, y: number, w: number, d: number, r: (salt: number) => number): void {
  k.box([w * 0.22, y, d * 0.2], [w * 0.24, 1, d * 0.2], P.siding, 0.8);
  k.round([w * 0.22, y + 1.02, d * 0.2], Math.min(w, d) * 0.07, 0.1, 'y', P.plain, 0.02, 12);
  k.box([-w * 0.25, y, -d * 0.15], [w * 0.22, 2, d * 0.24], P.brick, 1);
  k.box([-w * 0.25, y + 2, -d * 0.15], [w * 0.26, 0.16, d * 0.28]);
  for (const i of [0, 1]) {
    k.tube([w * (0.05 + i * 0.1), y, -d * 0.28], 0.14, 0.14, 0.7, P.plain, 1, 8);
    k.tube([w * (0.05 + i * 0.1), y + 0.7, -d * 0.28], 0.05, 0.26, 0.2, P.plain, 0.02, 8);
  }
  if (r(31) > 0.5) return;
  const x = -w * 0.1;
  k.beam([x, y, d * 0.25], [x, y + 3.4, d * 0.25], 0.04, P.plain, 0.02);
  for (const i of [0, 1, 2]) k.beam([x - 0.6 + i * 0.12, y + 2.2 + i * 0.45, d * 0.25], [x + 0.6 - i * 0.12, y + 2.2 + i * 0.45, d * 0.25], 0.03, P.plain, 0.02, 4);
}

/** Runs a drawing on each wall of a w by d block; the wall faces +z at the given reach and is as long as the span. */
export function walls(k: Kit, w: number, d: number, draw: (span: number, reach: number, side: number) => void): void {
  for (let side = 0; side < 4; side++) {
    k.place(0, 0, 0, side, () => draw(side % 2 ? d : w, (side % 2 ? w : d) / 2, side));
  }
}

/** Sloped awning with a scalloped edge on a wall that faces +z; y is its lower edge. */
export function awning(k: Kit, x: number, y: number, z: number, w: number, reach = 1.3): void {
  k.loosely(() => drawAwning(k, x, y, z, w, reach));
}

/** Solids of `awning`. */
function drawAwning(k: Kit, x: number, y: number, z: number, w: number, reach: number): void {
  k.reshape((c) => c.box([0, 0, 0], [w, 0.07, Math.hypot(reach, 0.6)], P.stripes, 1), (g) => g.rotateX(0.43).translate(x, y + 0.3, z + reach / 2));
  const count = Math.round(w / 0.35);
  for (let i = 0; i < count; i++) k.round([x - w / 2 + ((i + 0.5) * w) / count, y, z + reach], w / count / 2, 0.06, 'z', P.plain, i % 2 ? 1 : 0.02, 8);
  for (const s of [-1, 1]) k.beam([x + s * w * 0.46, y - 0.5, z], [x + s * w * 0.46, y, z + reach], 0.03, P.plain, 0.02, 4);
}

/** Grey pad that marks a lawn inside the plot, with a low stone edge. */
export function lawn(k: Kit, w: number, d: number): void {
  k.box([0, 0, 0], [w, 0.1, d], P.plain, 1);
  k.box([0, 0.02, 0], [w - 0.3, 0.1, d - 0.3], P.grass, 0.86);
}

/** Picket fence along x with a gate gap in the middle and a ball on each gate post. */
export function pickets(k: Kit, z: number, length: number, gap: number): void {
  for (const s of [-1, 1]) {
    const run = (length - gap) / 2;
    const x = s * (gap / 2 + run / 2);
    for (const y of [0.22, 0.56]) k.box([x, y, z - 0.05], [run, 0.07, 0.05]);
    const count = Math.round(run / 0.3);
    for (let i = 0; i < count; i++) {
      const at = x - run / 2 + ((i + 0.5) * run) / count;
      k.plate([at, 0, z], [[-0.07, 0], [0.07, 0], [0.07, 0.72], [0, 0.86], [-0.07, 0.72]], 0.05);
    }
    k.box([s * (gap / 2), 0, z], [0.18, 1.05, 0.18]);
    k.ball([s * (gap / 2), 1.16, z], 0.13, P.plain, 1, 1, undefined, 8);
  }
}

/** Pitched roof with ridge tiles, boards along the gables and a chimney that smokes. */
export function roof(k: Kit, y: number, w: number, d: number, height: number, tone: number, wall: number, smoke: boolean): void {
  k.gable([0, y, 0], [w, height, d], P.shingle, tone, wall, 1);
  const caps = Math.round(w / 0.5);
  for (let i = 0; i < caps; i++) k.round([-w / 2 + ((i + 0.5) * w) / caps, y + height, 0], 0.13, w / caps - 0.04, 'x', P.plain, 1, 8);
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) k.beam([s * (w / 2), y - 0.02, e * (d / 2)], [s * (w / 2), y + height, 0], 0.1, P.plain, 1, 4);
    k.box([0, y - 0.1, s * (d / 2)], [w, 0.12, 0.12]);
  }
  const x = w * 0.28;
  const z = -d * 0.2;
  k.box([x, y + height * 0.35, z], [0.72, height * 0.95, 0.72], P.brick, 1);
  k.box([x, y + height * 1.3, z], [0.94, 0.16, 0.94]);
  for (const s of [-1, 1]) k.tube([x + s * 0.18, y + height * 1.3 + 0.16, z], 0.1, 0.14, 0.36, P.plain, 0.5, 8);
  if (smoke) k.mark(x, y + height * 1.3 + 0.7, z);
}
