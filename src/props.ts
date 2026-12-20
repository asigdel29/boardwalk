// Parts that many buildings and streets share: chess pieces, plants, joinery, columns and street furniture.
import { HORSE } from './horse';
import { Kit, P } from './kit';
import type { Corner, Triple } from './kit';
import type { Lot } from './city';

/** Repeatable random source in [0, 1) for one lot. */
export type Random = (salt: number) => number;

/** Draws one lot around its centre with the front to +z, and gives its solid parts. */
export type Builder = (k: Kit, r: Random, lot: Lot) => Footprint[] | void;

/** Solid part of a lot: width, depth and height in metres, then its distance from the middle of the lot to the right and to the front. */
export type Footprint = [number, number, number, number?, number?];

/** Signs of x and z at the four corners of a square. */
export const CORNERS: Corner[] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

/** Points on a circle as [x, z, angle]; the first one is `start` steps away from +z. */
export const around = (count: number, radius: number, start = 0): Triple[] => Array.from({ length: count }, (_, i) => {
  const a = ((i + start) / count) * Math.PI * 2;
  return [Math.sin(a) * radius, Math.cos(a) * radius, a];
});

/** Places with equal steps along a line; the middle of the row is at 0. */
export const spread = (count: number, step: number): number[] => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * step);

/** The same outline at another size. */
export const scaled = (outline: Corner[], s: number): Corner[] => outline.map(([x, y]) => [x * s, y * s]);

/** Pattern and tone of the marble of one side. */
export const marble = (black: boolean): [number, number] => (black ? [P.darkMarble, 0] : [P.lightMarble, 1]);

/** Chess pieces that can stand as statues. */
type PieceKind = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';

/** Cross of two bars; the size is the width, the height and the depth, and lift is the height of the crossbar. */
export function cross(k: Kit, [x, y, z]: Triple, [w, h, d]: Triple, thick: number, lift: number, tone = 0.02): void {
  k.box([x, y, z], [thick, h, d], P.plain, tone);
  k.box([x, y + lift, z], [w, thick, d], P.plain, tone);
}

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

/** Makes a builder whose solids disappear as a whole when they stand between the camera and the hero. */
const loose = <A extends unknown[]>(build: (k: Kit, ...rest: A) => void) => (k: Kit, ...rest: A): void => k.loosely(() => build(k, ...rest));

/** What the details of a piece need: `put` gives a place in the metres of the outlines, and the accent is the tone against the stone. */
type Carving = { k: Kit; put: (x: number, y: number, z: number) => Triple; scale: number; stone: [number, number]; accent: number };

/** Parts that the outline of a piece cannot show. */
const DETAILS: Partial<Record<PieceKind, (carving: Carving) => void>> = {
  rook: ({ k, put, scale, stone }) => {
    for (const [x, z] of around(8, 0.96)) k.box(put(x, 4.5, z), [0.38 * scale, 0.4 * scale, 0.38 * scale], ...stone);
  },
  knight: ({ k, put, scale, stone, accent }) => {
    k.plate(put(0, 0, 0), scaled(HORSE, scale), scale, ...stone, 0.16 * scale);
    for (const s of [-1, 1]) {
      k.ball(put(0.72, 4.16, s * 0.48), 0.13 * scale, P.plain, accent, 1, 8);
      k.ball(put(1.5, 3.2, s * 0.46), 0.07 * scale, P.plain, accent, 1, 6);
      k.beam(put(0.5, 3.2, s * 0.5), put(0.96, 4.56, s * 0.5), 0.05 * scale, P.plain, accent);
      k.beam(put(1, 3.05, s * 0.5), put(1.36, 3.82, s * 0.5), 0.05 * scale, P.plain, accent);
    }
    // Mane: a comb of plates down the neck.
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      k.ball(put(-0.28 - t * 0.9 + t * t * 0.22, 4.9 - t * 2.3, 0), (0.34 - t * 0.04) * scale, ...stone, 1.2, 8);
    }
  },
  bishop: ({ k, put, scale, accent }) => k.beam(put(0.1, 4.3, 0.74), put(0.5, 4.9, 0.42), 0.07 * scale, P.plain, accent),
  queen: ({ k, put, scale, stone }) => {
    for (const [x, z] of around(9, 1.02)) k.ball(put(x, 5.4, z), 0.17 * scale, ...stone, 1, 8);
  },
  king: ({ k, put, scale, stone: [, tone] }) => cross(k, put(0, 5.8, 0), [0.92 * scale, 1.3 * scale, 0.26 * scale], 0.26 * scale, 0.6 * scale, tone),
};

/** Giant chess piece; black pieces use dark marble. */
export function chessPiece(k: Kit, kind: PieceKind, at: Triple, scale: number, black: boolean): void {
  const stone = marble(black);
  const put = (x: number, y: number, z: number): Triple => [at[0] + x * scale, at[1] + y * scale, at[2] + z * scale];
  k.turned(at, scaled([...FOOT, ...PIECE[kind]], scale), ...stone, 24);
  DETAILS[kind]?.({ k, put, scale, stone, accent: black ? 1 : 0.02 });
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
    k.ball([x + Math.sin(a) * out * size, y(2.75 + lift * 0.85), z + Math.cos(a) * out * size], r * size, P.leaves, 1, 0.95, 9);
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
export const tree = loose((k, x: number, z: number, size: number) => {
  const pick = (size * 37.7) % 1;
  if (pick < 0.28) return fir(k, x, z, size);
  if (pick < 0.42) {
    // Cypress.
    k.tube([x, 0, z], 0.1 * size, 0.14 * size, 0.6 * size, P.plain, 0.02, 6);
    k.turned([x, 0.45 * size, z], scaled([[0, 0], [0.5, 0.4], [0.62, 1.1], [0.45, 2.4], [0, 3.9]], size), P.leaves, 1, 10);
    return;
  }
  broadleaf(k, x, z, size, pick);
});

/** Clipped hedge plant in the form of a pawn. */
export const topiary = loose((k, x: number, z: number, size: number) => {
  k.box([x, 0, z], [0.9 * size, 0.5 * size, 0.9 * size], P.planks);
  const shape: Corner[] = [[0.42, 0.5], [0.4, 0.75], [0.2, 1.3], [0.36, 1.4], [0.2, 1.52], [0.36, 1.75], [0.34, 2], [0, 2.2]];
  k.turned([x, 0, z], scaled(shape, size), P.leaves, 1, 12);
});

/** Round bush of three clumps. */
export function bush(k: Kit, x: number, z: number, size: number): void {
  k.ball([x, 0.34 * size, z], 0.46 * size, P.leaves, 1, 0.9, 9);
  k.ball([x + 0.36 * size, 0.26 * size, z + 0.12 * size], 0.34 * size, P.leaves, 1, 0.9, 8);
  k.ball([x - 0.34 * size, 0.24 * size, z + 0.14 * size], 0.32 * size, P.leaves, 1, 0.9, 8);
}

/** Bed of flowers in a low frame. */
export function flowers(k: Kit, x: number, z: number, w: number, d: number): void {
  k.box([x, 0, z], [w, 0.14, d], P.plain, 0.02);
  const across = Math.max(1, Math.round(w / 0.36));
  const deep = Math.max(1, Math.round(d / 0.36));
  for (const [i, dx] of spread(across, w / across).entries()) {
    for (const [j, dz] of spread(deep, d / deep).entries()) {
      const bloom: Triple = [x + dx, 0.34 + ((i * 7 + j * 5) % 4) * 0.06, z + dz];
      k.beam([x + dx, 0.14, z + dz], bloom, 0.02, P.plain, 1, 4);
      k.ball(bloom, 0.1, P.plain, (i + j) % 3 ? 1 : 0.5, 0.8, 6);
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
    k.box([x, y - 0.4, z + 0.28], [w + 0.2, 0.24, 0.26], P.planks);
    for (const dx of spread(4, w / 4)) k.ball([x + dx, y - 0.1, z + 0.3], 0.15, P.leaves, 1, 1, 7);
  }
}

/** Window with a round head, a ring of wedge stones and a sill. */
export function archWindow(k: Kit, x: number, y: number, z: number, w: number, h: number): void {
  k.arch([x, y - 0.12, z], w + 0.4, h + 0.32, 0.14, P.ashlar);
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
  for (const s of [-1, 1]) k.ball([x + s * 0.12, y + h * 0.46, z + 0.15], 0.05, P.plain, 1, 1, 6);
  k.box([x, y + h + 0.24, z + 0.1], [w + 0.8, 0.16, 0.36]);
  k.box([x, 0, z + 0.4], [w + 0.6, Math.max(0.12, y), 0.7], P.ashlar);
  if (!lamps) return;
  k.light(x, z + 0.8, 5);
  for (const s of [-1, 1]) {
    k.box([x + s * (w / 2 + 0.46), y + h * 0.66, z + 0.12], [0.2, 0.34, 0.2], P.lantern);
    k.tube([x + s * (w / 2 + 0.46), y + h * 0.66 + 0.34, z + 0.12], 0, 0.18, 0.16, P.plain, 0.02, 4);
  }
}

/** Fluted column with a base, a necking and a scrolled capital. */
export function column(k: Kit, x: number, y: number, z: number, height: number, r: number): void {
  k.box([x, y, z], [r * 2.9, r * 0.5, r * 2.9]);
  k.ring([x, y + r * 0.75, z], r * 1.08, r * 0.26, 'y', P.plain, 1, 14);
  k.tube([x, y + r, z], r * 0.84, r, height - r * 2.4, P.fluted, 1, 14);
  k.tube([x, y + height - r * 1.5, z], r * 1.15, r * 0.84, r * 0.5, P.plain, 1, 12);
  for (const s of [-1, 1]) k.round([x + s * r * 1.05, y + height - r * 0.85, z], r * 0.42, r * 2.3, 'z', P.plain, 1, 10);
  k.box([x, y + height - r * 0.5, z], [r * 2.9, r * 0.5, r * 2.9]);
}

/** Row of columns along x. */
export function columns(k: Kit, count: number, span: number, y: number, z: number, height: number, r: number): void {
  for (const x of spread(count, span / (count - 1))) column(k, x, y, z, height, r);
}

/** Moulded cornice around a w by d block: a frieze, a row of blocks and two ledges. */
export function cornice(k: Kit, y: number, w: number, d: number, size: number): void {
  k.box([0, y, 0], [w + 0.2 * size, 0.62 * size, d + 0.2 * size], P.frieze);
  k.box([0, y + 0.62 * size, 0], [w + 0.6 * size, 0.2 * size, d + 0.6 * size]);
  k.box([0, y + 0.82 * size, 0], [w + size, 0.22 * size, d + size]);
}

/** Gable roof with its gable wall to the front; the size is the depth, the height and the width. */
export function frontGable(k: Kit, at: Triple, size: Triple, pattern: number = P.shingle, tone = 0.4): void {
  k.place(...at, 1, () => k.gable([0, 0, 0], size, pattern, tone));
}

/** Gable that faces the front, as on a temple: span along x, depth along z, with a relief in the field. */
export function pediment(k: Kit, y: number, z: number, span: number, height: number, depth: number, roof: number = P.plain, tone = 1): void {
  frontGable(k, [0, y, z], [depth, height, span], roof, tone);
  const front = z + depth / 2;
  for (const s of [-1, 1]) k.beam([s * span * 0.5, y + 0.1, front], [0, y + height + 0.05, front], 0.16);
  k.ring([0, y + height * 0.4, front - 0.2], height * 0.24, 0.07, 'z');
  k.ball([0, y + height * 0.4, front - 0.2], height * 0.12, P.plain, 0.02, 1, 8);
  for (const s of [-1, 1]) for (const i of [0.36, 0.56]) k.ball([s * span * i * 0.5, y + height * 0.2, front - 0.2], height * 0.12, P.plain, 1, 1.2, 8);
  for (const s of [-1, 0, 1]) k.ball([s * span * 0.49, y + (s ? 0.35 : height + 0.35), front - 0.1], 0.26, P.plain, 1, 1.3, 8);
}

/** Stone rail on turned posts, along x from the middle. */
export function balustrade(k: Kit, y: number, z: number, length: number): void {
  const count = Math.max(2, Math.round(length / 0.42));
  k.box([0, y, z], [length, 0.12, 0.34]);
  for (const x of spread(count, length / count)) k.turned([x, y + 0.12, z], [[0.09, 0], [0.13, 0.16], [0.05, 0.34], [0.09, 0.5]], P.plain, 1, 6);
  k.box([0, y + 0.62, z], [length + 0.1, 0.14, 0.38]);
}

/** Iron rail with thin bars, along x from the middle. */
export function railing(k: Kit, x: number, y: number, z: number, length: number, height = 0.95, tone = 0.02): void {
  const count = Math.max(2, Math.round(length / 0.34));
  for (const dx of spread(count + 1, length / count)) k.box([x + dx, y, z], [0.05, height, 0.05], P.plain, tone);
  k.box([x, y + height, z], [length + 0.08, 0.07, 0.09], P.plain, tone);
}

/** Round basin with water, jets and a white chess piece in the middle. */
export function fountain(k: Kit, r: number, kind: PieceKind): void {
  k.turned([0, 0, 0], [[r * 1.16, 0], [r * 1.16, 0.18], [r * 1.02, 0.24], [r * 1.02, 0.55], [r * 1.1, 0.62], [r * 1.1, 0.76], [r * 0.94, 0.76], [r * 0.94, 0.5], [0, 0.5]], P.lightMarble, 1, 28);
  k.tube([0, 0.5, 0], r * 0.93, r * 0.93, 0.08, P.water, 0, 28);
  chessPiece(k, kind, [0, 0.3, 0], r * 0.26, false);
  for (const [x, z] of around(8, r)) {
    // Each jet is a row of drops on an arc.
    for (let j = 0; j < 5; j++) {
      const t = j / 4;
      const out = 0.86 - t * 0.5;
      k.ball([x * out, 0.6 + Math.sin(t * Math.PI * 0.75) * r * 0.5, z * out], 0.07, P.plain, 1, 1.3, 6);
    }
  }
}

/** Stone table with a chessboard and a few pieces on it, and two stools. */
export function chessTable(k: Kit, x: number, z: number): void {
  k.turned([x, 0, z], [[0.4, 0], [0.4, 0.1], [0.14, 0.24], [0.14, 0.6], [0.5, 0.72]], P.lightMarble, 1, 12);
  k.box([x, 0.72, z], [1.24, 0.1, 1.24]);
  const square = (i: number, y: number, j: number): Triple => [x - 0.49 + i * 0.14, y, z - 0.49 + j * 0.14];
  for (let i = 0; i < 8; i++) for (let j = i % 2; j < 8; j += 2) k.box(square(i, 0.8, j), [0.14, 0.03, 0.14], P.plain, 0.02);
  for (const [i, kind] of (['pawn', 'rook', 'knight', 'queen', 'king', 'bishop', 'pawn'] as const).entries()) {
    chessPiece(k, kind, square((i * 3) % 8, 0.82, (i * 5) % 8), 0.055, i % 2 === 0);
  }
  for (const s of [-1, 1]) k.turned([x + s * 1.05, 0, z], [[0.26, 0], [0.14, 0.14], [0.14, 0.3], [0.28, 0.42], [0.28, 0.5], [0, 0.5]], P.plain, 1, 10);
}

/** Street lamp with a lantern; big lamps have two. */
export const lamp = loose((k, x: number, z: number, twin = false) => {
  k.turned([x, 0, z], [[0.3, 0], [0.3, 0.14], [0.2, 0.2], [0.22, 0.5], [0.1, 0.66], [0.07, 2], [0.12, 2.06], [0.06, 2.14], [0.05, 3.9], [0, 3.95]], P.plain, 0.02, 8);
  const lantern = (lx: number, y: number): void => {
    k.tube([lx, y, z], 0.24, 0.15, 0.5, P.lantern, 1, 4);
    k.light(lx, z, 11);
    k.tube([lx, y + 0.5, z], 0.05, 0.36, 0.26, P.plain, 0.02, 4);
    k.ball([lx, y + 0.82, z], 0.07, P.plain, 0.02, 1, 6);
    k.box([lx, y - 0.08, z], [0.26, 0.08, 0.26], P.plain, 0.02);
  };
  if (!twin) return lantern(x, 3.95);
  for (const s of [-1, 1]) {
    k.beam([x, 3.2, z], [x + s * 0.7, 3.6, z], 0.045, P.plain, 0.02);
    lantern(x + s * 0.7, 3.66);
  }
  k.ball([x, 4.02, z], 0.12, P.plain, 0.02, 1, 8);
});

/** Flag on a pole, with a wave in the cloth. */
export const flag = loose((k, x: number, y: number, z: number, height: number) => {
  k.tube([x, y, z], 0.05, 0.08, height, P.plain, 0.02, 6);
  k.ball([x, y + height + 0.08, z], 0.13, P.plain, 1, 1, 8);
  for (let i = 0; i < 4; i++) k.box([x + 0.28 + i * 0.5, y + height - 1.15 + Math.sin(i * 1.3) * 0.08, z], [0.5, 1, 0.06], P.checker, 1, 900);
});

/** Long cloth that hangs from a bar on a wall that faces +z, with a piece of heraldry. */
export const banner = loose((k, x: number, top: number, z: number, w: number, length: number, black: boolean) => {
  const tone = black ? 0.02 : 1;
  const mark = black ? 1 : 0.02;
  const r = w / 2;
  k.beam([x - r - 0.2, top, z + 0.12], [x + r + 0.2, top, z + 0.12], 0.07, P.plain, mark);
  k.plate([x, top - length, z + 0.12], [[-r, 0.3 * w], [0, 0], [r, 0.3 * w], [r, length], [-r, length]], 0.06, P.plain, tone);
  k.plate([x, top - length, z + 0.15], [[-r * 0.82, 0.38 * w], [0, 0.12 * w], [r * 0.82, 0.38 * w], [r * 0.82, length * 0.97], [-r * 0.82, length * 0.97]], 0.05, P.cloth, tone);
  const middle = top - length * 0.45;
  k.plate([x, middle, z + 0.2], [[-0.2 * w, -0.24 * w], [0.2 * w, -0.24 * w], [0.12 * w, 0.02 * w], [0.22 * w, 0.2 * w], [0, 0.42 * w], [-0.22 * w, 0.2 * w], [-0.12 * w, 0.02 * w]], 0.06, P.plain, mark);
});

/** Wooden barrel with hoops. */
export function barrel(k: Kit, x: number, z: number, size = 1): void {
  k.turned([x, 0, z], scaled([[0.3, 0], [0.38, 0.3], [0.38, 0.55], [0.3, 0.85], [0, 0.85]], size), P.planks, 1, 12);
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
  for (const [dx, dz] of [[-0.25, -0.25], [0.25, -0.2], [-0.2, 0.25], [0.25, 0.25], [0, 0]]) k.ball([x + dx * size, y + size * 0.84, z + dz * size], size * 0.17, P.plain, 1, 1, 8);
}

/** Park bench that faces +z. */
export function bench(k: Kit, x: number, z: number): void {
  for (const i of [0, 1, 2]) k.box([x, 0.46, z - 0.2 + i * 0.2], [1.9, 0.06, 0.15]);
  for (const i of [0, 1]) k.box([x, 0.68 + i * 0.24, z - 0.32], [1.9, 0.16, 0.06]);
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
export function postbox(k: Kit): void {
  k.turned([0, 0, 0], [[0.34, 0], [0.34, 0.14], [0.29, 0.16], [0.29, 1.3], [0.36, 1.34], [0.36, 1.46], [0, 1.64]], P.plain, 0.02, 12);
  k.box([0, 1.1, 0.27], [0.34, 0.07, 0.06]);
  k.box([0, 0.6, 0.27], [0.26, 0.3, 0.06]);
}

/** Traffic light whose lamps look to +z. */
export const trafficLight = loose((k) => {
  k.tube([0, 0, 0], 0.07, 0.11, 3.2, P.stripes, 1, 8);
  k.box([0, 2.6, 0.14], [0.46, 1.3, 0.3], P.plain, 0.02);
  for (const i of [0, 1, 2]) {
    k.round([0, 2.82 + i * 0.4, 0.31], 0.13, 0.06, 'z', i === 2 ? P.lantern : P.plain, i === 1 ? 0.5 : 1, 10);
    k.box([0, 2.95 + i * 0.4, 0.38], [0.32, 0.05, 0.2], P.plain, 0.02);
  }
});

/** Cafe table with a striped umbrella and two stools. */
export const cafeTable = loose((k, x: number, z: number) => {
  k.tube([x, 0, z], 0.05, 0.05, 2.4, P.plain, 0.02, 6);
  k.tube([x, 0.72, z], 0.5, 0.5, 0.06, P.checker, 1, 14);
  k.tube([x, 2.1, z], 0.04, 1.25, 0.55, P.stripes, 1, 10);
  k.tube([x, 1.96, z], 1.25, 1.22, 0.14, P.stripes, 1, 10);
  for (const s of [-1, 1]) {
    k.tube([x + s * 0.85, 0.42, z], 0.22, 0.22, 0.07, P.plain, 1, 10);
    k.tube([x + s * 0.85, 0, z], 0.05, 0.14, 0.42, P.plain, 0.02, 6);
  }
});

/** Round clock face on a wall that faces +z. */
export function clock(k: Kit, y: number, z: number, r: number): void {
  k.round([0, y, z], r * 1.14, 0.16, 'z', P.plain, 0.02, 24);
  k.round([0, y, z + 0.06], r, 0.14, 'z', P.lantern, 1, 24);
  for (const [x, up] of around(12, r)) k.beam([x * 0.76, y + up * 0.76, z + 0.14], [x * 0.92, y + up * 0.92, z + 0.14], r * 0.035, P.plain, 0.02, 4);
  k.beam([0, y, z + 0.16], [r * 0.44, y + r * 0.26, z + 0.16], r * 0.055, P.plain, 0.02, 4);
  k.beam([0, y, z + 0.17], [-r * 0.1, y + r * 0.72, z + 0.17], r * 0.04, P.plain, 0.02, 4);
}

/** Wheel with eight spokes that turns around z. */
export function spokedWheel(k: Kit, [x, y, z]: Triple, r: number, spoke: number, sides: number): void {
  k.ring([x, y, z], r, 0.07, 'z', P.plain, 1, 18);
  for (let i = 0; i < 4; i++) {
    const [dx, dy] = [Math.cos(i * 0.785) * (r - 0.02), Math.sin(i * 0.785) * (r - 0.02)];
    k.beam([x - dx, y - dy, z], [x + dx, y + dy, z], spoke, P.plain, 1, sides);
  }
}

/** Water tank on legs, for flat roofs. */
export function roofTank(k: Kit, x: number, y: number, z: number, size: number): void {
  for (const [a, b] of CORNERS) k.beam([x + a * 0.8 * size, y, z + b * 0.8 * size], [x + a * 0.6 * size, y + 1.4 * size, z + b * 0.6 * size], 0.07 * size, P.plain, 0.02);
  k.tube([x, y + 1.4 * size, z], 1.05 * size, 1.1 * size, 1.9 * size, P.planks, 1, 14);
  for (const h of [1.8, 2.8]) k.ring([x, y + h * size, z], 1.09 * size, 0.04 * size, 'y', P.plain, 0.02, 14);
  k.tube([x, y + 3.3 * size, z], 0.05, 1.25 * size, 0.8 * size, P.shingle, 0.5, 14);
}

/** Air handler, vents and an aerial for a flat roof of w by d; r is a repeatable random source. */
export function roofPlant(k: Kit, y: number, w: number, d: number, r: Random): void {
  k.box([w * 0.22, y, d * 0.2], [w * 0.24, 1, d * 0.2], P.siding, 0.8);
  k.round([w * 0.22, y + 1.02, d * 0.2], Math.min(w, d) * 0.07, 0.1, 'y', P.plain, 0.02, 12);
  k.box([-w * 0.25, y, -d * 0.15], [w * 0.22, 2, d * 0.24], P.brick);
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

/** Body of a building on the origin: a box on a foot of stone blocks. */
export function body(k: Kit, w: number, h: number, d: number, skin: number, foot = 0.5): void {
  k.box([0, 0, 0], [w, h, d], skin);
  k.box([0, 0, 0], [w + 0.2, foot, d + 0.2], P.ashlar);
}

/** Runs a drawing on each wall of a w by d block; the wall faces +z at the given reach and is as long as the span. */
export function walls(k: Kit, w: number, d: number, draw: (span: number, reach: number, side: number) => void): void {
  for (let side = 0; side < 4; side++) {
    k.place(0, 0, 0, side, () => draw(side % 2 ? d : w, (side % 2 ? w : d) / 2, side));
  }
}

/** Corner stones at both ends of a wall; the size is the width, the height and the depth of a stone. */
export function quoins(k: Kit, span: number, reach: number, size: Triple): void {
  for (const s of [-1, 1]) k.box([s * (span / 2 - 0.1), 0, reach], size, P.ashlar);
}

/** Sloped awning with a scalloped edge on a wall that faces +z; y is its lower edge. */
export const awning = loose((k, x: number, y: number, z: number, w: number, reach: number) => {
  k.reshape((c) => c.box([0, 0, 0], [w, 0.07, Math.hypot(reach, 0.6)], P.stripes), (g) => g.rotateX(0.43).translate(x, y + 0.3, z + reach / 2));
  const count = Math.round(w / 0.35);
  for (const [i, dx] of spread(count, w / count).entries()) k.round([x + dx, y, z + reach], w / count / 2, 0.06, 'z', P.plain, i % 2 ? 1 : 0.02, 8);
  for (const s of [-1, 1]) k.beam([x + s * w * 0.46, y - 0.5, z], [x + s * w * 0.46, y, z + reach], 0.03, P.plain, 0.02, 4);
});

/** Grey pad that marks a lawn inside the plot, with a low stone edge. */
export function lawn(k: Kit, w: number, d: number, x = 0, z = 0): void {
  k.place(x, 0, z, 0, () => {
    k.box([0, 0, 0], [w, 0.1, d]);
    k.box([0, 0.02, 0], [w - 0.3, 0.1, d - 0.3], P.grass, 0.86);
  });
}

/** Picket fence along x with a gate gap in the middle and a ball on each gate post. */
export function pickets(k: Kit, z: number, length: number, gap: number): void {
  for (const s of [-1, 1]) {
    const run = (length - gap) / 2;
    const x = s * (gap / 2 + run / 2);
    for (const y of [0.22, 0.56]) k.box([x, y, z - 0.05], [run, 0.07, 0.05]);
    const count = Math.round(run / 0.3);
    for (const dx of spread(count, run / count)) k.plate([x + dx, 0, z], [[-0.07, 0], [0.07, 0], [0.07, 0.72], [0, 0.86], [-0.07, 0.72]], 0.05);
    k.box([s * (gap / 2), 0, z], [0.18, 1.05, 0.18]);
    k.ball([s * (gap / 2), 1.16, z], 0.13, P.plain, 1, 1, 8);
  }
}

/** Pitched roof with ridge tiles, boards along the gables and a chimney that smokes. */
export function roof(k: Kit, y: number, w: number, d: number, height: number, tone: number, wall: number, smoke: boolean): void {
  k.gable([0, y, 0], [w, height, d], P.shingle, tone, wall, 1);
  const caps = Math.round(w / 0.5);
  for (const x of spread(caps, w / caps)) k.round([x, y + height, 0], 0.13, w / caps - 0.04, 'x', P.plain, 1, 8);
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) k.beam([s * (w / 2), y - 0.02, e * (d / 2)], [s * (w / 2), y + height, 0], 0.1, P.plain, 1, 4);
    k.box([0, y - 0.1, s * (d / 2)], [w, 0.12, 0.12]);
  }
  const x = w * 0.28;
  const z = -d * 0.2;
  k.box([x, y + height * 0.35, z], [0.72, height * 0.95, 0.72], P.brick);
  k.box([x, y + height * 1.3, z], [0.94, 0.16, 0.94]);
  for (const s of [-1, 1]) k.tube([x + s * 0.18, y + height * 1.3 + 0.16, z], 0.1, 0.14, 0.36, P.plain, 0.5, 8);
  if (smoke) k.mark(x, y + height * 1.3 + 0.7, z);
}
