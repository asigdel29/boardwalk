// The open lots of the city: parks, ponds and woods, small sports grounds, statues and bare squares.
import { P } from './kit';
import type { Triple } from './kit';
import {
  CORNERS, around, awning, barrel, bench, bush, cafeTable, chessPiece, chessTable, crate, flowers, fountain, lamp, lawn, scaled, topiary, tree,
} from './props';
import type { Builder } from './props';
import { statueKind, statueText } from './texts';

/** Small park with two paths that cross. */
const park: Builder = (k, r) => {
  lawn(k, 7.8, 7.8);
  for (const turn of [0, 1]) k.place(0, 0.12, 0, turn, () => k.box([0, 0, 0], [1.5, 0.03, 7.8], P.checker));
  k.tube([0, 0.1, 0], 1.5, 1.5, 0.06, P.lightMarble, 1, 20);
  for (const [x, z] of [[-2.6, -2.5], [2.6, -2.5], [-2.6, 2.6]]) if (r(x + z) < 0.85) tree(k, x, z, 0.8 + r(x * 2 + z) * 0.3);
  bench(k, 2.6, 1.5);
  k.place(-2.6, 0, -1.1, 2, () => bench(k, 0, 0));
  flowers(k, 2.7, 3, 1.7, 0.8);
  flowers(k, 1.4, -3.2, 0.8, 0.8);
  bush(k, -1.5, 3.2, 1);
  bush(k, 3.4, -1.2, 0.9);
  lamp(k, -1.2, 1.2);
};

/** Large park with a fountain in its middle. */
const largePark: Builder = (k, r) => {
  lawn(k, 23.6, 23.6);
  for (const turn of [0, 1]) k.place(0, 0.12, 0, turn, () => k.box([0, 0, 0], [2, 0.03, 23.6], P.checker));
  k.tube([0, 0.1, 0], 7, 7, 0.06, P.cobble, 1, 36);
  for (const [i, [z, x]] of around(16, 1, 0.5).entries()) {
    const out = 9.2 + (i % 2);
    tree(k, x * out, z * out, 0.95 + r(i) * 0.6);
  }
  fountain(k, 3.9, 'queen');
  for (const [i, [x, z]] of around(8, 6.2, 0.5).entries()) k.place(x, 0.1, z, 0, () => (i % 2 ? topiary(k, 0, 0, 1.2) : lamp(k, 0, 0, true)));
  for (const [x, z] of CORNERS) {
    flowers(k, x * 3.2, z * 10.6, 3, 1);
    bench(k, x * 10.4, z * 2);
    bush(k, x * 11, z * 6, 1.3);
  }
  return [[8.8, 8.8, 5]];
};

/** Tennis court with the chair of the umpire. */
const tennis: Builder = (k) => {
  k.box([0, 0, 0], [7.6, 0.06, 7.8]);
  k.box([0, 0.03, 0], [6.2, 0.06, 7.2], P.grass, 0.6);
  for (const x of [-2.4, -1.9, 1.9, 2.4]) k.box([x, 0.08, 0], [0.12, 0.02, 6.4]);
  for (const z of [-3.2, -1.7, 1.7, 3.2]) k.box([0, 0.08, z], [4.8, 0.02, 0.12]);
  k.box([0, 0.08, 0], [0.12, 0.02, 3.4]);
  k.box([0, 0.1, 0], [5.6, 0.9, 0.05], P.mail);
  k.box([0, 0.98, 0], [5.7, 0.1, 0.08]);
  for (const s of [-1, 1]) {
    k.tube([s * 2.85, 0, 0], 0.06, 0.06, 1.15, P.plain, 0.02, 6);
    k.box([s * 3.6, 0, 0], [0.04, 2, 7], P.mail);
    for (const z of [-3.4, 0, 3.4]) k.box([s * 3.6, 0, z], [0.1, 2.1, 0.1], P.plain, 0.02);
  }
  // Umpire chair.
  for (const [a, b] of CORNERS) k.beam([3.15 + a * 0.35, 0, b * 0.35], [3.15 + a * 0.25, 1.5, b * 0.25], 0.04, P.plain, 0.02, 4);
  k.box([3.15, 1.5, 0], [0.6, 0.08, 0.6]);
  return [[5.8, 0.3, 1]];
};

/** Pitch with two goals. */
const pitch: Builder = (k) => {
  lawn(k, 7.8, 7.8);
  for (const z of [-2.85, 0.95]) k.box([0, 0.1, z], [7.3, 0.03, 1.8], P.grass, 0.6);
  k.box([0, 0.12, 0], [7, 0.02, 0.12]);
  k.ring([0, 0.13, 0], 1.2, 0.04, 'y', P.plain, 1, 24);
  for (const s of [-1, 1]) {
    k.box([s * 3.5, 0.12, 0], [0.12, 0.02, 7.2]);
    k.box([0, 0.12, s * 3.55], [7, 0.02, 0.12]);
    for (const x of [-1.2, 1.2]) k.box([x, 0, s * 3.6], [0.12, 1.5, 0.12]);
    k.box([0, 1.5, s * 3.6], [2.52, 0.12, 0.12]);
    k.box([0, 0, s * 3.8], [2.4, 1.5, 0.04], P.mail);
    for (const z of [-3.5, 3.5]) {
      k.tube([s * 3.5, 0, z], 0.03, 0.03, 1.1, P.plain, 0.02, 5);
      k.box([s * 3.5 + 0.2, 0.8, z], [0.4, 0.26, 0.03], P.checker);
    }
  }
  k.ball([0.5, 0.28, 0.4], 0.18, P.checker, 1, 1, 10);
};

/** Swimming pool with a diving board. */
const pool: Builder = (k) => {
  k.box([0, 0, 0], [7.6, 0.25, 7.6], P.cobble, 0.5);
  k.box([0, 0.25, -0.6], [6, 0.12, 5]);
  k.box([0, 0.3, -0.6], [5.4, 0.1, 4.4], P.water, 0);
  for (const i of [-1, 0, 1]) k.box([0, 0.39, -0.6 + i * 1.1], [5.4, 0.04, 0.12], P.checker);
  for (const x of [-2.6, 2.6]) {
    cafeTable(k, x, 2.9);
    k.reshape((c) => c.box([0, 0, 0], [0.7, 0.1, 1.6], P.stripes), (g) => g.rotateX(0.12).translate(x * 0.4, 0.55, 2.9));
  }
  // Diving board.
  k.box([0, 0.3, -3.3], [0.6, 1.1, 0.6], P.ashlar);
  k.box([0, 1.4, -2.7], [0.5, 0.08, 1.9]);
  return [[6, 5.4, 0.5]];
};

/** Pond with water lilies and reeds. */
const pond: Builder = (k) => {
  lawn(k, 7.8, 7.8);
  k.tube([0, 0.04, 0], 2.7, 2.8, 0.1, P.water, 0, 24);
  for (const [i, [x, z]] of around(20, 1).entries()) {
    const r = 2.85 + Math.sin(i * 5) * 0.12;
    k.ball([x * r, 0.14, z * r], 0.26 + (i % 3) * 0.07, P.plain, i % 4 ? 1 : 0.6, 0.7, 7);
  }
  // Leaves of water lilies, and reeds.
  for (let i = 0; i < 6; i++) k.tube([Math.sin(i * 2.2) * (0.8 + (i % 3) * 0.5), 0.14, Math.cos(i * 2.2) * 1.6], 0.28, 0.28, 0.03, P.plain, 1, 9);
  for (let i = 0; i < 7; i++) {
    const x = -2 + i * 0.16;
    const top = x - 0.1 + (i % 3) * 0.1;
    k.beam([x, 0.1, -1.8 + (i % 2) * 0.2], [top, 1.1 + (i % 3) * 0.25, -1.9], 0.025, P.plain, 0.02, 4);
    k.round([top, 1.15 + (i % 3) * 0.25, -1.9], 0.05, 0.3, 'y', P.plain, 0.02, 6);
  }
  tree(k, -3, -3, 0.9);
  tree(k, 2.9, 3, 0.75);
  bench(k, 2.6, -3);
  return [[5.2, 5.2, 0.5]];
};

/** Group of trees. */
const grove: Builder = (k, r) => {
  lawn(k, 7.8, 7.8);
  for (const [i, [x, z]] of [[-2.4, -1.8], [2.2, -2.4], [1.9, 2.4], [-2.6, 2.4]].entries()) tree(k, x, z, 0.95 + r(i + 1) * 0.45);
  bush(k, 0.2, -2.8, 1.2);
  bush(k, 3.2, 0.2, 0.9);
  k.round([-0.9, 0.36, 3], 0.28, 1.7, 'x', P.planks, 0.9, 10);
  for (let i = 0; i < 5; i++) {
    // Mushrooms beside the log.
    const [x, z] = [-3.2 + i * 0.35, 0.5 + (i % 2) * 0.4];
    k.tube([x, 0.1, z], 0.05, 0.06, 0.2, P.plain, 1, 6);
    k.tube([x, 0.28, z], 0.02, 0.17, 0.13, P.plain, i % 2 ? 1 : 0.02, 8);
  }
};

/** Meadow with a scarecrow. */
const meadow: Builder = (k) => {
  lawn(k, 7.8, 7.8);
  for (let i = 0; i < 6; i++) bush(k, -3 + i * 1.2, i % 2 ? 3 : -3.1, 0.7 + (i % 3) * 0.15);
  flowers(k, -2, 1, 2, 1);
  // Scarecrow.
  k.box([2.4, 0, -1], [0.08, 1.9, 0.08], P.plain, 0.02);
  k.box([2.4, 1.1, -1], [1.5, 0.34, 0.2], P.cloth);
  k.ball([2.4, 1.8, -1], 0.24, P.plain, 1, 1, 10);
  k.tube([2.4, 1.95, -1], 0.16, 0.2, 0.3, P.plain, 0.02, 10);
  k.tube([2.4, 1.93, -1], 0.4, 0.4, 0.05, P.plain, 0.02, 12);
};

/** Statue behind a chain, with a text on its base. */
const statue: Builder = (k, _r, lot) => {
  k.box([0, 0, 0], [5.4, 0.3, 5.4]);
  k.box([0, 0.3, 0], [4.7, 0.9, 4.7], P.ashlar);
  k.box([0, 1.2, 0], [5, 0.24, 5], P.frieze);
  k.sign([0, 0.5, 2.36], statueText(lot), 2.6, 0.5);
  chessPiece(k, statueKind(lot), [0, 1.44, 0], 1.1, (lot.x + lot.y) % 2 === 0);
  for (const [x, z] of scaled(CORNERS, 3)) {
    k.turned([x, 0, z], [[0.24, 0], [0.2, 0.6], [0.28, 0.68], [0, 0.95]], P.plain, 1, 10);
    // Chain that sags on its way to the next post.
    const [dx, dz] = x === z ? [-2 * x, 0] : [0, -2 * z];
    const link = (t: number): Triple => [x + dx * t, 0.62 - Math.sin(t * Math.PI) * 0.3, z + dz * t];
    for (let i = 0; i < 8; i++) k.beam(link(i / 8), link((i + 1) / 8), 0.04, P.plain, 0.02, 4);
  }
  return [[5, 5, 7]];
};

/** Open square with chess tables, a market stall or flowers. */
const barePlot: Builder = (k, r) => {
  // Open squares keep their middle free; things stand in the corners.
  const pick = r(11);
  if (pick < 0.3) {
    chessTable(k, -2.2, -2.4);
    chessTable(k, 2.2, 2.4);
    tree(k, 2.9, -2.9, 0.9);
  } else if (pick < 0.6) {
    // Market stall.
    k.place(-1.6, 0, -2.6, 0, () => {
      k.box([0, 0, 0], [3, 0.9, 0.9], P.planks);
      for (let i = 0; i < 5; i++) for (const z of [-0.2, 0.2]) k.ball([-1.2 + i * 0.6, 1, z], 0.19, P.plain, i % 2 ? 1 : 0.4, 1, 8);
      for (const x of [-1.4, 1.4]) k.box([x, 0, -0.4], [0.08, 2.5, 0.08], P.plain, 0.02);
      awning(k, 0, 2.1, -0.5, 3.2, 1.6);
    });
    crate(k, 2.8, 0, -2.8, 0.9, true);
    crate(k, 2.9, 0, -1.8, 0.7, true);
    barrel(k, 2, -3);
  } else {
    for (const s of [-1, 1]) {
      flowers(k, s * 2.7, -2.9, 1.8, 1);
      topiary(k, s * 3, 2.9, 1.1);
    }
    bench(k, 0, -3.1);
  }
};

/** Builders by their map letter. */
export const GROUNDS: Record<string, Builder> = {
  p: park, L: largePark, t: tennis, g: pitch, i: pool, o: pond, T: grove, ',': meadow, '*': statue, '.': barePlot,
};
