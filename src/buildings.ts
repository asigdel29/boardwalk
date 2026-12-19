// The city in 3D: turns the lots of the city plan into solids and gives the boxes that block movement.
import { CHUNK, COLS, DEPTH, KERB, LOTS, RAMP, RAMPS, TILE, centre, codeAt, isStatue, isStreet, rampHeight, tileRandom, toTile } from './city';
import type { Lot } from './city';
import { Kit, P } from './kit';
import type { Corner, Piece, Triple } from './kit';
import { PLACES, billboard } from './places';
import { POSTERS, SHOP_NAMES, STATUE_KINDS, STREET_NAMES, WORKS_NAMES, statueText } from './texts';
import {
  archWindow, awning, balustrade, banner, barrel, bench, bush, cafeTable, chessPiece, clock, column, columns, cornice, crate, door, flag, flowers,
  hydrant, lamp, lawn, pediment, pickets, postbox, railing, roof, roofPlant, roofTank, topiary, trafficLight, tree, walls, win,
} from './props';
import type { Builder, Random } from './props';

/** Axis-aligned box that stops the walker and the camera. */
export type Blocker = { x0: number; x1: number; z0: number; z1: number; height: number };

/** Dark beams of a half-timbered wall that faces +z. */
function timber(k: Kit, span: number, base: number, height: number, z: number): void {
  const bar = (x: number, y: number, w: number, h: number): void => k.box([x, y, z], [w, h, 0.12], P.plain, 0.02);
  for (const y of [base, base + height - 0.16]) bar(0, y, span + 0.1, 0.17);
  bar(0, base + height * 0.42, span, 0.12);
  const bays = Math.round(span / 1.15);
  for (let i = 0; i <= bays; i++) bar(-span / 2 + (i * span) / bays, base, 0.15, height);
  for (const s of [-1, 1]) k.beam([s * span * 0.5, base + height * 0.42, z], [s * (span * 0.5 - 1), base + 0.1, z], 0.08, P.plain, 0.02, 4);
}

/** Small things that people keep in a garden. */
function gardenThing(k: Kit, pick: number, x: number, z: number): void {
  if (pick < 0.2) {
    // Well with a little roof.
    k.tube([x, 0, z], 0.55, 0.6, 0.7, P.ashlar, 1, 12);
    k.tube([x, 0.66, z], 0.44, 0.44, 0.06, P.plain, 0.02, 12);
    for (const s of [-1, 1]) k.box([x + s * 0.5, 0.6, z], [0.1, 1.2, 0.1], P.plain, 0.02);
    k.gable([x, 1.75, z], [1.5, 0.55, 1.3], P.shingle, 0.5);
    k.round([x, 1.5, z], 0.07, 1, 'x', P.plain, 0.02, 6);
  } else if (pick < 0.4) {
    // Dog house.
    k.box([x, 0, z], [0.9, 0.7, 1], P.siding, 1);
    k.place(x, 0.7, z, 1, () => k.gable([0, 0, 0], [1.2, 0.5, 1.1], P.shingle, 0.4));
    k.arch([x, 0, z + 0.5], 0.42, 0.56, 0.06, P.plain, 0.02);
  } else if (pick < 0.6) {
    // Washing line.
    for (const s of [-1, 1]) k.box([x + s * 1.1, 0, z], [0.08, 1.9, 0.08], P.plain, 0.02);
    k.beam([x - 1.1, 1.8, z], [x + 1.1, 1.8, z], 0.02, P.plain, 0.02, 4);
    const pieces: [number, number, number, number][] = [[-0.7, 0.5, 0.7, P.stripes], [-0.05, 0.56, 0.55, P.plain], [0.65, 0.5, 0.8, P.checker]];
    for (const [dx, w, h, pattern] of pieces) k.box([x + dx, 1.78 - h, z], [w, h, 0.04], pattern, 1);
  } else if (pick < 0.8) {
    // Bird bath.
    k.turned([x, 0, z], [[0.3, 0], [0.3, 0.1], [0.1, 0.2], [0.1, 0.75], [0.5, 0.95], [0.5, 1.02], [0, 1.02]], P.plain, 1, 14);
    k.tube([x, 1, z], 0.4, 0.4, 0.04, P.plain, 0.02, 14);
  } else {
    flowers(k, x, z, 1.5, 1.1);
  }
}

const house: Builder = (k, r, lot) => {
  // Neighbours differ: clapboard cottage, half-timbered house, or stone house with a round stair tower.
  const style = (lot.x + lot.y * 2 + Math.floor(r(1) * 2)) % 3;
  const tall = r(3) < 0.5;
  const w = 4.7 + r(2) * 0.6;
  const d = 4.4;
  const h = tall ? 5.1 : 2.9;
  const skin = [P.siding, P.plain, P.ashlar][style];
  k.place(0, 0, -0.6, 0, () => {
    k.box([0, 0, 0], [w + 0.24, 0.34, d + 0.24], P.ashlar, 1);
    k.box([0, 0.34, 0], [w, h - 0.34, d], skin, 1);
    walls(k, w, d, (span, reach, side) => {
      if (style === 1) timber(k, span, tall ? 2.6 : 0.3, tall ? 2.5 : 2.6, reach);
      const floors = tall ? [0.95, 3.35] : [0.95];
      floors.forEach((y, floor) => {
        for (const s of side === 0 || floor ? [-1, 1] : [-1]) {
          win(k, s * span * 0.31, y, reach + 0.02, 0.74, 1.12, { shutters: style === 0, flowers: side === 0 && (floor > 0 || style === 2) });
        }
        if (floor && side === 0) win(k, 0, y, reach + 0.02, 0.66, 1.12);
      });
      for (const s of [-1, 1]) if (style !== 1) k.box([s * (span / 2), 0.3, reach], [0.22, h - 0.3, 0.12]);
    });
    door(k, 0, 0.3, d / 2 + 0.02, 0.92, 1.95);
    if (style === 1) {
      // Gable to the street.
      k.place(0, 0, 0, 1, () => roof(k, h, d + 0.8, w + 0.8, 2.7, 0.35 + r(4) * 0.3, P.plain, r(8) < 0.5));
      timber(k, w * 0.72, h, 0.9, d / 2 - 0.05 + 0.2);
      win(k, 0, h + 0.75, d / 2 + 0.2, 0.6, 0.8);
    } else {
      roof(k, h, w + 0.8, d + 0.8, 2.3, 0.35 + r(4) * 0.3, skin, r(8) < 0.5);
      for (const s of tall ? [0] : [-1.15, 1.15]) {
        // Dormer window.
        k.box([s, h + 0.2, d / 2 - 0.8], [1.15, 1.2, 1.2], skin, 1);
        win(k, s, h + 0.5, d / 2 - 0.18, 0.56, 0.62);
        k.place(s, h + 1.4, d / 2 - 0.85, 1, () => k.gable([0, 0, 0], [1.7, 0.7, 1.6], P.shingle, 0.4));
      }
    }
    if (style === 0) {
      // Porch.
      for (const s of [-1, 1]) k.turned([s * 1.05, 0.14, d / 2 + 1.15], [[0.12, 0], [0.12, 0.1], [0.07, 0.16], [0.07, 2], [0.12, 2.06], [0.12, 2.2]], P.plain, 1, 8);
      k.box([0, 0, d / 2 + 0.7], [2.5, 0.14, 1.3], P.planks, 1);
      k.place(0, 2.34, d / 2 + 0.6, 1, () => k.gable([0, 0, 0], [1.6, 0.7, 2.7], P.shingle, 0.45, P.plain, 1));
      for (const s of [-1, 1]) railing(k, s * 0.82, 0.14, d / 2 + 1.2, 0.5, 0.6, 1);
    }
    if (style === 2) {
      const at: Triple = [-w / 2 + 0.1, 0, d / 2 - 0.3];
      k.tube(at, 1, 1.06, h + 1.1, P.ashlar, 1, 16);
      k.tube([at[0], h + 1.1, at[2]], 1.2, 1.02, 0.3, P.plain, 1, 16);
      k.tube([at[0], h + 1.4, at[2]], 0.02, 1.35, 2.3, P.shingle, 0.35, 16);
      k.ball([at[0], h + 3.75, at[2]], 0.14, P.plain, 1, 1, undefined, 8);
      for (const y of [1.2, 3.1]) if (y < h) k.arch([at[0] - 0.2, y, at[2] + 1.02], 0.3, 0.95, 0.12, P.plain, 0.02);
    }
  });
  pickets(k, 3.7, 7.5, 1.3);
  for (let i = 0; i < 4; i++) k.tube([Math.sin(i * 2) * 0.1, 0, 2.15 + i * 0.5], 0.34, 0.36, 0.05, P.plain, 1, 9);
  k.box([1.15, 0, 3.4], [0.09, 0.95, 0.09], P.plain, 0.02);
  k.round([1.15, 1.06, 3.4], 0.15, 0.46, 'z', P.plain, 0.02, 10);
  bush(k, -w / 2 - 0.35, 2.4, 0.9);
  bush(k, w / 2 + 0.3, 2.2, 1.1);
  flowers(k, w * 0.33, 2.9, 1.3, 0.4);
  if (r(5) < 0.5) tree(k, 3.1, -3, 0.75 + r(6) * 0.25);
  if (r(7) < 0.6) gardenThing(k, r(9), -2.8, 2.9);
  return [w + 0.8, d + 0.9, h + 2.2];
};

const tower: Builder = (k, r, lot) => {
  // Every skyscraper is a rook: arcade, shaft, crown of teeth.
  const black = (lot.x + lot.y) % 2 === 0;
  const tone = black ? 0 : 1;
  const skin = black ? P.darkMarble : P.ashlar;
  const floors = 8 + Math.round(r(1) * 5);
  const h = floors * 2.4;
  const base = 5.1;
  k.box([0, 0, 0], [13, 0.22, 13], P.plain, 1);
  k.box([0, 0.22, 0], [12.4, 0.22, 12.4], P.plain, 1);
  k.box([0, 0.44, 0], [11.2, base - 0.44, 11.2], P.ashlar, 1);
  walls(k, 11.2, 11.2, (span, reach, side) => {
    for (const x of [-3.5, 0, 3.5]) {
      if (side === 0 && x === 0) continue;
      k.arch([x, 0.44, reach], 2.6, 3.9, 0.24, P.plain, 1);
      k.arch([x, 0.6, reach + 0.08], 2.1, 3.5, 0.16, P.goods, 0.02);
      k.box([x, 0.6, reach + 0.16], [0.08, 3.4, 0.08]);
      k.box([x, 2.5, reach + 0.16], [2.1, 0.08, 0.08]);
      k.box([x, 4.2, reach + 0.12], [0.34, 0.5, 0.2]);
    }
    for (const x of [-5.2, -1.75, 1.75, 5.2]) column(k, x, 0.44, reach + 0.3, 4.3, 0.3);
    for (const s of [-1, 1]) if (side === 0) topiary(k, s * 2.1, reach + 1.1, 0.95);
  });
  door(k, 0, 0.44, 5.62, 1.7, 2.6);
  k.sign([0, 3.5, 5.75], black ? 'BLACK TOWER' : 'WHITE TOWER', 2.9, 0.5, black);
  k.place(0, base, 0, 0, () => cornice(k, 0, 11.2, 11.2, 0.9));
  for (const x of [-5.4, 5.4]) for (const z of [-5.4, 5.4]) chessPiece(k, 'pawn', [x, base + 0.94, z], 0.34, black);
  const top = base + h;
  k.box([0, base, 0], [9.6, h, 9.6], black ? P.windows : P.arcade, tone);
  walls(k, 9.6, 9.6, (span, reach, side) => {
    // Corner piers and two ribs run up the shaft.
    for (const s of [-1, 1]) k.box([s * (span / 2 - 0.36), base, reach], [0.86, h, 0.4], skin, tone);
    for (const s of [-1, 1]) k.box([s * 2.4, base, reach], [0.2, h, 0.22], P.plain, tone);
    for (let f = 3; f < floors; f += 3) k.box([0, base + f * 2.4 - 0.12, reach], [span + 0.2, 0.26, 0.5], P.plain, 1);
    for (let i = 0; i < 4; i++) {
      // Balconies on a few bays.
      const f = 1 + Math.floor(r(side * 9 + i) * (floors - 2));
      const x = [-3.2, 0, 3.2][Math.floor(r(side * 9 + i + 40) * 3)];
      k.box([x, base + f * 2.4 + 0.28, reach + 0.5], [1.5, 0.16, 1]);
      railing(k, x, base + f * 2.4 + 0.44, reach + 0.96, 1.4, 0.6, black ? 1 : 0.02);
    }
    // Stone brackets carry the crown.
    for (let i = 0; i < 9; i++) k.box([-4.4 + i * 1.1, top - 0.9, reach + 0.34], [0.36, 0.9, 0.7], P.plain, 1);
  });
  if (r(3) < 0.6) banner(k, 0, base + h * 0.8, 4.95, 2.1, Math.min(9, h * 0.45), !black);
  k.box([0, top, 0], [10.9, 0.34, 10.9], P.plain, 1);
  k.box([0, top + 0.34, 0], [11, 1.5, 11], skin, tone);
  k.box([0, top + 1.84, 0], [11.4, 0.24, 11.4], P.plain, 1);
  k.teeth([0, top + 2.08, 0], 11.2, 11.2, 1.1, skin, tone);
  for (const x of [-5.1, 5.1]) for (const z of [-5.1, 5.1]) {
    k.tube([x, top - 1.6, z], 1.05, 0.3, 1.6, P.plain, 1, 12);
    k.tube([x, top, z], 1.05, 1.05, 3.9, skin, tone, 12);
    k.tube([x, top + 3.9, z], 1.2, 1.05, 0.24, P.plain, 1, 12);
    k.tube([x, top + 4.14, z], 0.02, 1.25, 1.9, P.shingle, black ? 0.1 : 0.5, 12);
  }
  const crown = r(2);
  if (crown < 0.35) {
    k.tube([0, top + 2, 0], 0.3, 5.2, 6, P.shingle, black ? 0.1 : 0.45, 4);
    flag(k, 0, top + 8, 0, 4);
    walls(k, 5, 5, (_span, reach) => archWindow(k, 0, top + 3, reach, 0.9, 1.5));
  } else if (crown < 0.7) {
    roofTank(k, 2, top + 2, -2, 1.1);
    roofPlant(k, top + 2, 9, 9, r);
  } else {
    chessPiece(k, (['king', 'queen', 'knight'] as const)[lot.x % 3], [0, top + 2, 0], 1.35, !black);
  }
  return [11.2, 11.2, top + 4];
};

const flats: Builder = (k, r) => {
  const floors = 4 + Math.floor(r(1) * 3);
  const h = floors * 2.4;
  k.place(0, 0, -1, 0, () => {
    k.box([0, 0, 0], [12, h, 7.5], P.windows, 1);
    k.box([0, 0, 0], [12.2, 0.6, 7.7], P.ashlar, 1);
    cornice(k, h, 12, 7.5, 0.8);
    k.teeth([0, h + 0.84, 0], 12.6, 8.1, 0.55);
    walls(k, 12, 7.5, (span, reach, side) => {
      for (const s of [-1, 1]) k.box([s * (span / 2 - 0.15), 0, reach], [0.5, h, 0.24], P.ashlar, 1);
      if (side % 2) return;
      for (let f = 1; f < floors; f++) {
        for (const x of [-3.2, 3.2]) {
          k.box([x, f * 2.4 + 0.1, reach + 0.6], [2.9, 0.16, 1.2]);
          k.box([x, f * 2.4 - 0.1, reach + 0.4], [2.5, 0.2, 0.8], P.frieze, 1);
          railing(k, x, f * 2.4 + 0.26, reach + 1.14, 2.8);
          for (const s of [-1, 1]) k.box([x + s * 1.4, f * 2.4 + 0.26, reach + 0.6], [0.06, 0.95, 1.1], P.stripes, 1);
          const pick = r(f * 5 + x + side);
          if (pick < 0.5) k.place(0, f * 2.4 + 0.26, 0, 0, () => topiary(k, x + 0.9, reach + 0.6, 0.6));
          if (pick > 0.6) k.box([x - 0.4, f * 2.4 + 0.7, reach + 1.2], [1.1, 0.9, 0.04], pick > 0.8 ? P.checker : P.stripes, 1);
        }
      }
    });
    // Fire stairs on the side wall.
    k.place(6, 0, 0, 1, () => {
      for (let f = 1; f < floors; f++) {
        k.box([0, f * 2.4, 0.6], [3.6, 0.08, 1.1], P.plain, 0.02);
        railing(k, 0, f * 2.4, 1.1, 3.6, 0.9);
        const s = f % 2 ? 1 : -1;
        if (f + 1 < floors) for (const z of [0.3, 0.9]) k.beam([s * 1.5, f * 2.4, z], [-s * 1.3, (f + 1) * 2.4, z], 0.05, P.plain, 0.02, 4);
      }
    });
    roofPlant(k, h + 0.8, 11, 7, r);
    roofTank(k, 3.6, h + 0.8, -1.6, 0.8);
    k.mark(-2.8, h + 3.6, -1);
    door(k, 0, 0.3, 3.8, 1.5, 2.2);
    k.box([0, 2.9, 4.5], [3, 0.2, 1.6]);
    for (const s of [-1, 1]) k.beam([s * 1.4, 2.9, 5.2], [s * 1.4, 4.2, 3.8], 0.04, P.plain, 0.02);
  });
  for (const s of [-1, 1]) {
    lawnAt(k, s * 4.4, 5.2, 5.4, 3.4);
    tree(k, s * 5.8, 5.6, 0.9 + r(s + 3) * 0.3);
    bush(k, s * 3.2, 4.4, 1);
    k.place(s * 3.9, 0.1, 5.9, 0, () => bench(k, 0, 0));
  }
  return [12.2, 9, h];
};

/** Lawn with its middle away from the lot centre. */
function lawnAt(k: Kit, x: number, z: number, w: number, d: number): void {
  k.place(x, 0, z, 0, () => lawn(k, w, d));
}

const shop: Builder = (k, r, lot) => {
  const index = LOTS.filter((l) => l.code === 's').indexOf(lot);
  const name = SHOP_NAMES[index % SHOP_NAMES.length];
  const floors = 1 + Math.floor(r(1) * 2.6);
  const h = 3.5 + (floors - 1) * 2.5;
  const skin = [P.brick, P.siding, P.ashlar, P.plain][index % 4];
  const black = index % 2 === 0;
  k.place(0, 0, -0.6, 0, () => {
    k.box([0, 0, 0], [6.4, h, 5.2], skin, 1);
    k.box([0, 0, 0], [6.5, 0.4, 5.3], P.plain, 0.02);
    // Shop front: two lit windows around a door.
    for (const s of [-1, 1]) {
      k.box([s * 1.95, 0.4, 2.6], [2.1, 2.1, 0.1], P.plain, 1);
      k.box([s * 1.95, 0.5, 2.64], [1.9, 1.9, 0.1], P.goods, 0.02);
      for (const x of [-0.5, 0.5]) k.box([s * 1.95 + x * 1.2, 0.5, 2.7], [0.06, 1.9, 0.06]);
      k.box([s * 3.1, 0, 2.6], [0.34, 2.95, 0.3], P.fluted, 1);
      k.box([s * 3.1, 2.95, 2.66], [0.44, 0.5, 0.44]);
    }
    door(k, 0, 0.2, 2.6, 1, 2.1, false);
    k.sign([0, 2.86, 2.72], name, 5.6, 0.62, black);
    k.box([0, 3.48, 2.72], [6.7, 0.16, 0.5]);
    awning(k, 0, 2.28, 2.75, 5.6, 1.25);
    for (let f = 1; f < floors; f++) {
      const y = 3.5 + (f - 1) * 2.5 + 0.6;
      walls(k, 6.4, 5.2, (_span, reach, side) => {
        for (const x of side === 0 ? [-2, 0, 2] : [-1.3, 1.3]) {
          if (index % 3 === 0) archWindow(k, x, y, reach + 0.02, 0.84, 1.45);
          else win(k, x, y, reach + 0.02, 0.84, 1.3, { shutters: index % 3 === 1, flowers: side === 0 && f === 1 });
        }
      });
      if (f > 1) k.box([0, 3.5 + (f - 1) * 2.5 - 0.1, 0], [6.6, 0.2, 5.4]);
    }
    if (floors === 1) walls(k, 6.4, 5.2, (_span, reach, side) => { if (side) win(k, 0, 1.1, reach + 0.02, 1, 1.2); });
    cornice(k, h, 6.4, 5.2, 0.62);
    if (index % 3 === 1) pediment(k, h + 0.64, 2.2, 3.4, 0.9, 0.8);
    else for (const s of [-1, 1]) k.turned([s * 2.9, h + 0.64, 2.3], [[0.2, 0], [0.12, 0.14], [0.34, 0.5], [0.3, 0.7], [0.1, 0.84], [0.14, 0.94], [0, 1.04]], P.plain, 1, 10);
    roofPlant(k, h + 0.6, 5.6, 4.4, r);
    if (r(8) < 0.4) k.mark(-1.4, h + 3, -0.7);
    // Hanging sign with a pawn on it.
    k.beam([3.3, 3.9, 2.7], [3.3, 3.9, 4], 0.04, P.plain, 0.02);
    k.round([3.3, 3.2, 3.5], 0.56, 0.1, 'x', P.plain, black ? 0.02 : 1, 18);
    k.round([3.3, 3.42, 3.5], 0.15, 0.16, 'x', P.plain, black ? 1 : 0.02, 10);
    k.place(3.3, 2.84, 3.5, 1, () => k.plate([0, 0, 0], [[-0.28, 0], [0.28, 0], [0.22, 0.12], [0.08, 0.5], [-0.08, 0.5], [-0.22, 0.12]], 0.16, P.plain, black ? 1 : 0.02));
  });
  // Goods on the pavement.
  for (const s of [-1, 1]) {
    const pick = r(s + 12);
    if (pick < 0.3) {
      barrel(k, s * 2.9, 2.6);
      barrel(k, s * 2.3, 2.9, 0.85);
    } else if (pick < 0.65) {
      crate(k, s * 2.7, 0, 2.7, 0.75, true);
      crate(k, s * 1.85, 0, 2.8, 0.65, true);
    } else {
      cafeTable(k, s * 2.5, 3.1);
    }
  }
  return [6.5, 5.6, h + 0.6];
};

const factory: Builder = (k, r) => {
  k.box([0, 0, 0], [6.8, 3.6, 6.4], P.brick, 1);
  k.box([0, 0, 0], [7, 0.5, 6.6], P.ashlar, 1);
  walls(k, 6.8, 6.4, (span, reach, side) => {
    for (const s of [-1, 1]) k.box([s * (span / 2 - 0.15), 0, reach], [0.5, 3.7, 0.24], P.brick, 1);
    k.box([0, 3.45, reach], [span + 0.2, 0.22, 0.3]);
    if (side) for (const x of [-1.6, 0, 1.6]) archWindow(k, x, 1.1, reach + 0.02, 1, 1.8);
  });
  for (const z of [-2.1, 0, 2.1]) {
    // Saw-tooth roof light.
    k.gable([0, 3.6, z], [6.8, 1.5, 2.1], P.shingle, 0.5, P.brick, 1);
    k.reshape((c) => c.box([0, 0, 0], [5.8, 1.2, 0.06], P.checker, 1), (g) => g.rotateX(-0.6).translate(0, 3.75, z + 0.92));
  }
  const tall = 7 + r(1) * 3;
  k.box([2.3, 3, -2.1], [1.7, 1.2, 1.7], P.ashlar, 1);
  k.tube([2.3, 4.2, -2.1], 0.5, 0.74, tall, P.brick, 1, 14);
  for (const t of [0.3, 0.62, 0.94]) k.ring([2.3, 4.2 + tall * t, -2.1], 0.76 - t * 0.22, 0.07, 'y', P.plain, 1, 14);
  k.tube([2.3, 4.2 + tall, -2.1], 0.66, 0.52, 0.34, P.plain, 0.02, 14);
  k.mark(2.3, 4.8 + tall, -2.1);
  k.box([-1.3, 0, 3.22], [2.9, 2.75, 0.16], P.plain, 1);
  k.box([-1.3, 0, 3.28], [2.5, 2.5, 0.14], P.metal, 0.4);
  k.sign([-0.2, 2.9, 3.3], WORKS_NAMES[Math.floor(r(4) * 3)], 4.6, 0.6);
  win(k, 1.9, 1.1, 3.22, 1.2, 1.2);
  // Pipes and a tank at the side.
  k.round([-3.9, 1.5, -1.2], 0.75, 2.4, 'z', P.metal, 1, 14);
  for (const z of [-2, -0.4]) k.box([-3.9, 0, z], [1, 0.9, 0.2], P.plain, 0.02);
  for (const i of [0, 1, 2]) {
    k.beam([-3.5, 2.9 + i * 0.26, 1.8 - i * 0.3], [-3.5, 2.9 + i * 0.26, -2.9], 0.09, P.plain, i % 2 ? 1 : 0.02, 7);
    k.beam([-3.5, 0, 1.8 - i * 0.3], [-3.5, 2.9 + i * 0.26, 1.8 - i * 0.3], 0.09, P.plain, i % 2 ? 1 : 0.02, 7);
  }
  crate(k, 2.8, 0, 3.6, 0.8);
  crate(k, 2, 0, 3.7, 0.65);
  crate(k, 2.6, 0.64, 3.55, 0.6);
  barrel(k, 0.7, 3.7, 0.9);
  return [7.6, 6.6, 5.2];
};

const fireStation: Builder = (k) => {
  k.place(0, 0, -0.4, 0, () => {
    k.box([0, 0, 0], [7, 5.6, 5.6], P.brick, 1);
    k.box([0, 0, 0], [7.2, 0.4, 5.8], P.ashlar, 1);
    walls(k, 7, 5.6, (span, reach, side) => {
      for (const x of [-2.1, 0, 2.1]) archWindow(k, x * (span / 7), 3.95, reach + 0.02, 0.84, 1.1);
      k.box([0, 3.02, reach], [span + 0.1, 0.18, 0.2]);
      if (side) win(k, 0, 0.9, reach + 0.02, 1.1, 1.4);
    });
    cornice(k, 5.6, 7, 5.6, 0.7);
    k.teeth([0, 6.3, 0], 7.2, 5.8, 0.6, P.ashlar, 1);
    for (const x of [-0.85, 2.05]) {
      k.arch([x, 0, 2.82], 2.5, 3, 0.16, P.ashlar, 1);
      k.arch([x, 0, 2.88], 2.1, 2.7, 0.16, P.door, 0.02);
      for (const s of [-1, 1]) k.ball([x + s * 0.2, 1.2, 3], 0.07, P.plain, 1, 1, undefined, 6);
    }
    k.sign([0, 3.22, 2.86], 'FIRE STATION', 4.6, 0.48);
  });
  // Lookout tower with a bell.
  k.box([-2.4, 0, -2], [2.3, 10, 2.3], P.brick, 1);
  k.place(-2.4, 0, -2, 0, () => {
    walls(k, 2.3, 2.3, (_s, reach) => {
      k.arch([0, 7.6, reach], 1.1, 1.9, 0.1, P.plain, 0.02);
      k.box([0, 7.4, reach + 0.1], [1.4, 0.14, 0.3]);
    });
    k.turned([0, 7.9, 0], [[0.5, 0], [0.4, 0.3], [0.3, 0.8], [0, 1]], P.plain, 1, 12);
    k.box([0, 10, 0], [2.8, 0.3, 2.8], P.frieze, 1);
    k.teeth([0, 10.3, 0], 2.8, 2.8, 0.5);
    k.tube([0, 10.3, 0], 0.02, 1.3, 2, P.shingle, 0.4, 4);
    flag(k, 0, 12.2, 0, 2.2);
  });
  hydrant(k, 3.3, 3.4);
  for (let i = 0; i < 3; i++) k.ring([3.2, 0.5 + i * 0.1, 2.7], 0.28, 0.05, 'y', P.plain, 1, 12);
  return [7, 5.6, 9];
};

const police: Builder = (k) => {
  k.place(0, 0, -0.7, 0, () => {
    k.box([0, 0, 0], [6.8, 5, 5], P.ashlar, 1);
    walls(k, 6.8, 5, (span, reach, side) => {
      for (const x of side === 0 ? [-2.4, 2.4] : [-1.4, 1.4]) {
        archWindow(k, x, 1, reach + 0.02, 0.9, 1.6);
        win(k, x, 3.35, reach + 0.02, 0.8, 0.95);
        // Bars in front of the glass.
        for (const s of [-0.24, 0, 0.24]) k.box([x + s, 3.35, reach + 0.14], [0.04, 0.95, 0.04], P.plain, 1);
      }
      k.box([0, 2.95, reach], [span + 0.1, 0.16, 0.18]);
    });
    cornice(k, 5, 6.8, 5, 0.7);
    roofPlant(k, 5.7, 6, 4.4, () => 0.2);
  });
  k.box([0, 0, 2.6], [4.4, 0.16, 2]);
  k.box([0, 0.16, 2.5], [4, 0.16, 1.7]);
  columns(k, 4, 3.4, 0.32, 3, 2.9, 0.2);
  k.box([0, 3.2, 2.5], [4.2, 0.6, 1.6], P.frieze, 1);
  k.sign([0, 3.24, 3.3], 'POLICE', 2.4, 0.5);
  pediment(k, 3.8, 2.5, 4.4, 1, 1.6);
  door(k, 0, 0.32, 1.82, 1.3, 2.1, false);
  for (const x of [-2.9, 2.9]) lamp(k, x, 3.4);
  flag(k, 0, 5.7, -0.6, 4);
  return [6.8, 5.6, 5.4];
};

const school: Builder = (k) => {
  k.place(0, 0, -1, 0, () => {
    k.box([0, 0, 0], [13, 5.6, 6.4], P.brick, 1);
    k.box([0, 0, 0], [13.2, 0.5, 6.6], P.ashlar, 1);
    walls(k, 13, 6.4, (span, reach, side) => {
      const bays = side % 2 ? [-2, 0, 2] : [-5.4, -3.8, -2.2, 2.2, 3.8, 5.4];
      for (const x of bays) {
        win(k, x, 1, reach + 0.02, 0.96, 1.4);
        archWindow(k, x, 3.5, reach + 0.02, 0.9, 1.5);
      }
      k.box([0, 2.9, reach], [span + 0.1, 0.18, 0.2]);
      for (const s of [-1, 1]) k.box([s * (span / 2 - 0.1), 0, reach], [0.5, 5.6, 0.2], P.ashlar, 1);
    });
    roof(k, 5.6, 13.9, 7.4, 2.8, 0.4, P.brick, true);
  });
  // Clock tower.
  k.place(0, 0, 2.2, 0, () => {
    k.box([0, 0, 0], [3.3, 10.4, 3.3], P.brick, 1);
    walls(k, 3.3, 3.3, (span, reach, side) => {
      for (const s of [-1, 1]) k.box([s * (span / 2 - 0.1), 0, reach], [0.44, 10.4, 0.2], P.ashlar, 1);
      if (side !== 2) clock(k, 0, 8.5, reach + 0.06, 1.05);
      if (side !== 2) archWindow(k, 0, 4.6, reach + 0.02, 1, 2);
    });
    cornice(k, 10.4, 3.3, 3.3, 0.6);
    for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) k.tube([x, 11, z], 0, 0.24, 1, P.plain, 1, 8);
    k.tube([0, 11, 0], 0.05, 2.3, 3.6, P.shingle, 0.4, 4);
    flag(k, 0, 14.5, 0, 2.4);
    door(k, 0, 0.3, 1.67, 1.5, 2.4);
    k.sign([0, 3.4, 1.8], 'OPENING SCHOOL', 3.1, 0.5);
  });
  lawnAt(k, -5.2, 5.4, 4.6, 4);
  // Play yard: swings, a slide and a hopscotch board.
  k.place(5, 0, 5.4, 0, () => {
    for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) k.beam([s * 1.5, 0, z], [s * 1.5, 2.2, 0], 0.06, P.plain, 0.02);
    k.beam([-1.6, 2.2, 0], [1.6, 2.2, 0], 0.07, P.plain, 0.02);
    for (const x of [-0.8, 0.5]) {
      for (const s of [-0.2, 0.2]) k.beam([x + s, 2.2, 0], [x + s, 0.55, 0.2], 0.02, P.plain, 0.02, 4);
      k.box([x, 0.5, 0.2], [0.56, 0.06, 0.24]);
    }
    k.box([0, 0, 1.6], [3.2, 0.03, 0.8], P.checker, 1);
  });
  tree(k, -6, 5.8, 1);
  tree(k, -4.2, 4.6, 0.82);
  bench(k, -5, 6.9);
  return [13.8, 9, 10];
};

const hospital: Builder = (k, r) => {
  k.place(0, 0, -2, 0, () => {
    k.box([0, 0, 0], [8, 14.4, 8], P.windows, 1);
    walls(k, 8, 8, (span, reach) => {
      for (const s of [-1, 1]) k.box([s * (span / 2 - 0.1), 0, reach], [0.5, 14.4, 0.24], P.ashlar, 1);
      for (const f of [2, 4]) k.box([0, f * 2.4 - 0.1, reach], [span + 0.2, 0.22, 0.4]);
    });
    cornice(k, 14.4, 8, 8, 0.8);
    railing(k, 0, 15.2, 4, 8);
    railing(k, 0, 15.2, -4, 8);
    k.tube([0, 15.2, 0], 3.1, 3.1, 0.12, P.plain, 1, 28);
    k.ring([0, 15.34, 0], 2.8, 0.09, 'y', P.plain, 0.02, 28);
    for (const x of [-0.9, 0.9]) k.box([x, 15.3, 0], [0.44, 0.08, 2.8], P.plain, 0.02);
    k.box([0, 15.3, 0], [1.6, 0.08, 0.44], P.plain, 0.02);
    // Cross on the front.
    k.box([0, 10.2, 4.06], [2.9, 2.9, 0.2], P.plain, 1);
    k.box([0, 10.6, 4.2], [0.7, 2.1, 0.16], P.plain, 0.02);
    k.box([0, 11.3, 4.2], [2.1, 0.7, 0.16], P.plain, 0.02);
  });
  k.place(0, 0, 1.6, 0, () => {
    k.box([0, 0, 0], [14, 4.8, 7], P.windows, 1);
    k.box([0, 0, 0], [14.2, 0.5, 7.2], P.ashlar, 1);
    cornice(k, 4.8, 14, 7, 0.7);
    for (const s of [-1, 1]) k.place(s * 5.4, 5.5, 0, 0, () => roofPlant(k, 0, 3, 5, (n) => r(n + s)));
  });
  k.box([0, 2.95, 6.4], [5.6, 0.3, 2.8]);
  k.sign([0, 3.1, 7.8], 'HOSPITAL', 4.4, 0.6, false);
  for (const x of [-2.4, 2.4]) k.tube([x, 0, 7.4], 0.15, 0.18, 2.95, P.plain, 1, 10);
  door(k, 0, 0.16, 5.14, 2.4, 2.3);
  for (const s of [-1, 1]) {
    bench(k, s * 4.6, 5.8);
    topiary(k, s * 3.2, 5.7, 1);
    bush(k, s * 6.2, 5.8, 1.2);
  }
  // Ambulance at the door.
  k.place(4.6, 0, 7.1, 1, () => {
    k.box([0, 0.4, -0.3], [1.7, 1.6, 2.6], P.plain, 1);
    k.box([0, 0.4, 1.35], [1.6, 0.75, 0.8], P.plain, 1);
    k.box([0, 1.2, 1.1], [1.5, 0.6, 0.3], P.plain, 0.02);
    k.box([0, 2, 0.7], [0.8, 0.16, 0.3], P.checker, 1);
    for (const s of [-1, 1]) {
      k.box([s * 0.86, 1, -0.4], [0.04, 0.7, 0.2], P.plain, 0.02);
      k.box([s * 0.86, 1.25, -0.4], [0.04, 0.2, 0.7], P.plain, 0.02);
      for (const z of [-1, 1.1]) k.round([s * 0.8, 0.36, z], 0.36, 0.24, 'x', P.plain, 0.02, 12);
    }
  });
  return [14.2, 12, 15];
};

const university: Builder = (k) => {
  k.place(0, 0, -6, 0, () => {
    k.box([0, 0, 0], [20, 7.2, 7], P.brick, 1);
    k.box([0, 0, 0], [20.2, 0.6, 7.2], P.ashlar, 1);
    walls(k, 20, 7, (span, reach, side) => {
      const count = side % 2 ? 3 : 9;
      for (let i = 0; i < count; i++) {
        const x = (i - (count - 1) / 2) * 2.1;
        archWindow(k, x, 1.1, reach + 0.02, 1, 2);
        win(k, x, 4.5, reach + 0.02, 0.96, 1.5);
      }
      k.box([0, 3.8, reach], [span + 0.1, 0.22, 0.24]);
    });
    k.box([0, 7, 0], [20.4, 0.3, 7.4], P.frieze, 1);
    roof(k, 7.3, 21, 8, 3, 0.4, P.brick, false);
    for (const x of [-7, -4, 4, 7]) {
      k.box([x, 7.8, 2.6], [1.3, 1.5, 1.4], P.brick, 1);
      win(k, x, 8.2, 3.32, 0.7, 0.8);
      k.place(x, 9.3, 2.5, 1, () => k.gable([0, 0, 0], [1.8, 0.8, 1.8], P.shingle, 0.4));
    }
    // Dome over the library.
    k.tube([0, 9.2, 0], 2.6, 2.8, 3, P.arcade, 1, 20);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      k.tube([Math.sin(a) * 2.9, 9.2, Math.cos(a) * 2.9], 0.16, 0.2, 2.9, P.plain, 1, 8);
    }
    k.tube([0, 12.1, 0], 3.2, 3.2, 0.36, P.frieze, 1, 24);
    dome(k, 0, 12.4, 0, 2.7);
    flag(k, 0, 16.6, 0, 3);
  });
  for (const s of [-1, 1]) {
    k.place(s * 7.5, 0, 1.6, 0, () => {
      k.box([0, 0, 0], [5.6, 6.2, 8], P.brick, 1);
      k.box([0, 0, 0], [5.8, 0.6, 8.2], P.ashlar, 1);
      walls(k, 5.6, 8, (span, reach, side) => {
        for (const x of side % 2 ? [-2.6, 0, 2.6] : [-1.4, 1.4]) {
          archWindow(k, x, 1.1, reach + 0.02, 1, 2);
          win(k, x, 4, reach + 0.02, 0.9, 1.3);
        }
        for (const e of [-1, 1]) k.box([e * (span / 2 - 0.1), 0, reach], [0.5, 6.2, 0.2], P.ashlar, 1);
      });
      cornice(k, 6.2, 5.6, 8, 0.8);
      k.teeth([0, 7, 0], 6.2, 8.6, 0.6);
      chessPiece(k, s < 0 ? 'bishop' : 'knight', [0, 7, 2.4], 0.5, false);
    });
  }
  for (let i = 0; i < 4; i++) k.box([0, i * 0.2, -0.9 - i * 0.2], [9 - i * 0.4, 0.2, 4.4 - i * 0.4]);
  columns(k, 6, 7.4, 0.8, 0.3, 5.2, 0.34);
  k.box([0, 6, -1.1], [8.6, 0.8, 3.4], P.frieze, 1);
  k.sign([0, 6.1, 0.64], 'RANK & FILE UNIVERSITY', 7, 0.55, false);
  pediment(k, 6.8, -1.1, 8.8, 2, 3.4);
  door(k, 0, 0.8, -2.5, 1.8, 3);
  // Court with a fountain.
  lawnAt(k, 0, 7, 8, 7);
  k.place(0, 0, 7, 0, () => fountain(k, 1.5, 'pawn', false));
  for (const s of [-1, 1]) {
    tree(k, s * 3.2, 9.4, 1.1);
    bench(k, s * 2.9, 5.2);
    topiary(k, s * 4.6, 1.5, 1.1);
    lamp(k, s * 4.4, 4.2);
  }
  return [20.6, 15, 9];
};

/** Ribbed dome with a lantern on top. */
function dome(k: Kit, x: number, y: number, z: number, r: number): void {
  k.ball([x, y, z], r, P.siding, 0.95, 1.1, undefined, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    for (let j = 0; j < 4; j++) {
      const at = (t: number): Triple => [x + Math.sin(a) * Math.cos(t) * r * 1.01, y + Math.sin(t) * r * 1.11, z + Math.cos(a) * Math.cos(t) * r * 1.01];
      k.beam(at(j * 0.36), at((j + 1) * 0.36), r * 0.03, P.plain, 1, 4);
    }
  }
  k.tube([x, y + r * 1.06, z], r * 0.26, r * 0.3, r * 0.4, P.stripes, 1, 12);
  k.tube([x, y + r * 1.46, z], r * 0.06, r * 0.34, r * 0.26, P.plain, 0.02, 12);
  k.ball([x, y + r * 1.78, z], r * 0.08, P.plain, 1, 1, undefined, 8);
}

/** Round basin with water, jets and a chess piece in the middle. */
function fountain(k: Kit, r: number, kind: 'pawn' | 'queen', black: boolean): void {
  k.turned([0, 0, 0], [[r * 1.16, 0], [r * 1.16, 0.18], [r * 1.02, 0.24], [r * 1.02, 0.55], [r * 1.1, 0.62], [r * 1.1, 0.76], [r * 0.94, 0.76], [r * 0.94, 0.5], [0, 0.5]], P.lightMarble, 1, 28);
  k.tube([0, 0.5, 0], r * 0.93, r * 0.93, 0.08, P.water, 0, 28);
  chessPiece(k, kind, [0, 0.3, 0], r * 0.26, black);
  for (let i = 0; i < 8; i++) {
    // Each jet is a row of drops on an arc.
    const a = (i * Math.PI) / 4;
    for (let j = 0; j < 5; j++) {
      const t = j / 4;
      const out = r * (0.86 - t * 0.5);
      k.ball([Math.sin(a) * out, 0.6 + Math.sin(t * Math.PI * 0.75) * r * 0.5, Math.cos(a) * out], 0.07, P.plain, 1, 1.3, undefined, 6);
    }
  }
}

const powerPlant: Builder = (k) => {
  const cooling: Corner[] = [];
  for (let i = 0; i <= 10; i++) cooling.push([2.1 + Math.pow((i - 7.4) / 7.4, 2) * 1.35, i * 1.15]);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      const b = a + 0.22;
      k.beam([s * 3.6 + Math.sin(a) * 3.5, 0, -3 + Math.cos(a) * 3.5], [s * 3.6 + Math.sin(b) * 3.4, 0.9, -3 + Math.cos(b) * 3.4], 0.1, P.plain, 0.02, 4);
    }
    k.turned([s * 3.6, 0.8, -3], cooling, P.metal, 1, 28);
    k.ring([s * 3.6, 12.3, -3], 2.28, 0.14, 'y', P.plain, 1, 28);
    k.tube([s * 3.6, 12, -3], 2.1, 2.1, 0.1, P.plain, 0.02, 24);
    k.mark(s * 3.6, 13, -3);
  }
  k.place(0, 0, 4, 0, () => {
    k.box([0, 0, 0], [12.5, 4.4, 5], P.metal, 1);
    k.box([0, 0, 0], [12.7, 0.5, 5.2], P.ashlar, 1);
    walls(k, 12.5, 5, (span, reach, side) => {
      for (let i = 0; i < (side % 2 ? 2 : 6); i++) archWindow(k, (i - (side % 2 ? 0.5 : 2.5)) * 2, 2, reach + 0.02, 1, 1.7);
      k.box([0, 4.3, reach], [span + 0.3, 0.3, 0.3]);
    });
    k.box([0, 0, 2.6], [3, 2, 0.16], P.door, 0.02);
    k.sign([0, 4.6, 2.5], 'CASTLE POWER', 5, 0.8);
    for (const x of [-4, -1.6, 0.8]) {
      k.tube([x, 4.4, -0.6], 0.8, 0.9, 1.2, P.metal, 0.9, 14);
      k.ring([x, 5.3, -0.6], 0.9, 0.06, 'y', P.plain, 0.02, 14);
      k.beam([x, 5, -0.6], [x * 1.1, 5, -4], 0.16, P.plain, 1, 8);
    }
  });
  for (const x of [4.9, 6]) {
    k.tube([x, 4.4, 3.6], 0.34, 0.5, 8, P.brick, 1, 12);
    for (const y of [8, 10.2, 12.1]) k.ring([x, y, 3.6], 0.45, 0.07, 'y', P.plain, 0.02, 12);
    k.mark(x, 12.8, 3.6);
  }
  // Pylon.
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.beam([a * 0.8, 0, b * 0.8 - 6.6], [a * 0.12, 9, b * 0.12 - 6.6], 0.06, P.plain, 0.02, 4);
  for (const y of [5.6, 7.2]) {
    k.beam([-2, y, -6.6], [2, y, -6.6], 0.06, P.plain, 0.02, 4);
    for (const s of [-1.8, 1.8]) k.tube([s, y - 0.5, -6.6], 0.1, 0.1, 0.5, P.stripes, 1, 6);
  }
  return [13.5, 13, 10];
};

const mall: Builder = (k, r) => {
  k.place(0, 0, -1, 0, () => {
    k.box([0, 0, 0], [21, 7.2, 17], P.windows, 1);
    k.box([0, 0, 0], [21.2, 0.6, 17.2], P.ashlar, 1);
    walls(k, 21, 17, (span, reach, side) => {
      const bays = Math.floor(span / 3.3);
      for (let i = 0; i <= bays; i++) k.box([(i - bays / 2) * 3.2, 0, reach], [0.4, 7.2, 0.3], P.fluted, 1);
      k.box([0, 2.9, reach], [span + 0.2, 0.3, 0.5]);
      if (side) for (let i = 0; i < bays; i++) awning(k, (i - (bays - 1) / 2) * 3.2, 2.3, reach, 2.6, 0.8);
    });
    cornice(k, 7.2, 21, 17, 1);
    k.box([0, 8.1, 0], [20.6, 0.1, 16.6], P.cobble, 1);
    for (let i = 0; i < 3; i++) k.place(-6 + i * 6, 8.2, -3.5, 0, () => {
      // Roof lights over the halls.
      k.box([0, 0, 0], [4, 0.5, 6]);
      k.place(0, 0.5, 0, 1, () => k.gable([0, 0, 0], [6, 1.6, 4], P.checker, 1, P.plain, 1));
    });
    for (const s of [-1, 1]) k.place(s * 7.6, 8.2, 4, 0, () => roofPlant(k, 0, 5, 6, (n) => r(n + s)));
  });
  // Entrance hall.
  k.box([0, 0, 7.9], [8.4, 9.2, 3.2], P.ashlar, 1);
  for (const x of [-2.7, 0, 2.7]) {
    k.arch([x, 0.3, 9.5], 2.4, 5.2, 0.2, P.plain, 1);
    k.arch([x, 0.3, 9.58], 2, 4.9, 0.18, x ? P.goods : P.door, 0.02);
  }
  for (const x of [-4, -1.35, 1.35, 4]) column(k, x, 0.2, 9.9, 6, 0.36);
  k.box([0, 6.2, 9.6], [9, 0.5, 1.2], P.frieze, 1);
  k.sign([0, 6.9, 9.55], 'THE GRAND EXCHANGE', 7.6, 1.1);
  pediment(k, 9.2, 7.9, 9.2, 2.4, 3.8);
  for (const s of [-1, 1]) {
    awning(k, s * 7.2, 2.4, 7.5, 5.6, 1.6);
    k.box([s * 7.2, 0.6, 7.5], [5.2, 2, 0.16], P.goods, 0.02);
    banner(k, s * 7.2, 7, 7.6, 1.7, 3.6, s > 0);
    k.place(s * 8, 0, -7.5, 0, () => {
      k.box([0, 0, 0], [5, 11, 4.4], P.brick, 1);
      walls(k, 5, 4.4, (_span, reach) => {
        archWindow(k, 0, 8, reach + 0.02, 1.4, 2);
        for (const x of [-1.6, 1.6]) archWindow(k, x, 8, reach + 0.02, 0.7, 1.5);
      });
      cornice(k, 11, 5, 4.4, 0.8);
      k.teeth([0, 11.8, 0], 5.6, 5, 0.7);
      k.tube([0, 11.8, 0], 0.05, 2.6, 3, P.shingle, 0.4, 4);
      flag(k, 0, 14.6, 0, 2.6);
    });
    cafeTable(k, s * 5.4, 10.2);
    cafeTable(k, s * 8.6, 10.2);
    topiary(k, s * 10.6, 8.2, 1.3);
  }
  chessPiece(k, 'queen', [0, 8, -3], 1.2, false);
  return [21.2, 20, 8];
};

const cityHall: Builder = (k) => {
  for (let i = 0; i < 4; i++) k.box([0, i * 0.3, 0.4], [15.4 - i * 0.5, 0.3, 15 - i * 0.5], P.lightMarble, 1);
  for (let i = 0; i < 4; i++) k.box([0, i * 0.3, 7.7 - i * 0.36], [7, 0.3, 0.5]);
  k.place(0, 0, -0.6, 0, () => {
    k.box([0, 1.2, 0], [12.4, 6.2, 9.4], P.ashlar, 1);
    walls(k, 12.4, 9.4, (span, reach, side) => {
      const bays = side % 2 ? [-3, -1, 1, 3] : [-5, -3, -1, 1, 3, 5];
      for (const x of bays) {
        archWindow(k, x, 2, reach + 0.02, 1.05, 2);
        win(k, x, 5.1, reach + 0.02, 0.9, 1.2);
      }
      for (const s of [-1, 1]) k.box([s * (span / 2 - 0.2), 1.2, reach], [0.6, 6.2, 0.24], P.fluted, 1);
      k.box([0, 4.5, reach], [span + 0.1, 0.2, 0.24]);
      if (side) k.place(0, 8.5, 0, 0, () => balustrade(k, 0, 0, reach + 0.1, span));
    });
  });
  columns(k, 6, 10.6, 1.2, 5.4, 5.4, 0.42);
  k.box([0, 6.6, 5], [12.8, 0.9, 2.8], P.frieze, 1);
  k.sign([0, 6.7, 6.44], 'CITY HALL', 4.4, 0.7, false);
  k.place(0, 0, -0.4, 0, () => cornice(k, 7.4, 12.6, 10.4, 1));
  pediment(k, 7.5, 5.1, 12.8, 2.3, 2.6);
  door(k, 0, 1.2, 4.14, 1.9, 2.9);
  // Drum, dome and king's cross.
  k.box([0, 8.4, -0.8], [8.4, 0.8, 8.4], P.ashlar, 1);
  k.tube([0, 9.2, -0.8], 3.3, 3.5, 3.2, P.arcade, 1, 24);
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    const x = Math.sin(a) * 3.75;
    const z = Math.cos(a) * 3.75 - 0.8;
    k.tube([x, 9.2, z], 0.18, 0.22, 3, P.plain, 1, 8);
    k.box([x, 12.1, z], [0.5, 0.16, 0.5]);
  }
  k.tube([0, 12.2, -0.8], 4.2, 4.2, 0.6, P.frieze, 1, 28);
  k.tube([0, 12.8, -0.8], 4.4, 4.4, 0.2, P.plain, 1, 28);
  dome(k, 0, 13, -0.8, 3.6);
  k.box([0, 19.2, -0.8], [0.3, 2, 0.3], P.plain, 0.02);
  k.box([0, 20, -0.8], [1.2, 0.3, 0.3], P.plain, 0.02);
  for (const s of [-1, 1]) {
    chessPiece(k, 'knight', [s * 5, 1.2, 7.1], 0.42, s > 0);
    lamp(k, s * 3.4, 7.7, true);
    k.place(s * 5, 8.5, -4.2, 0, () => flag(k, 0, 0, 0, 3.4));
  }
  return [13.6, 13.4, 12];
};

const museum: Builder = (k) => {
  for (let i = 0; i < 5; i++) k.box([0, i * 0.32, 0], [20.4 - i * 0.8, 0.32, 20.4 - i * 0.8], P.lightMarble, 1);
  k.box([0, 1.6, -0.8], [12, 6.4, 11], P.darkMarble, 0);
  k.place(0, 0, -0.8, 0, () => walls(k, 12, 11, (_span, reach, side) => {
    for (const x of [-4, 4]) {
      k.arch([x, 2.6, reach], 1.6, 3.6, 0.12, P.plain, 1);
      chessPiece(k, side % 2 ? 'pawn' : 'queen', [x, 2.7, reach + 0.3], 0.42, false);
    }
    k.box([0, 7, reach], [12, 0.7, 0.2], P.frieze, 1);
  }));
  door(k, 0, 1.6, 4.72, 2.6, 4.2);
  for (const z of [7, -7.4]) columns(k, 8, 14.6, 1.6, z, 6.2, 0.42);
  for (const x of [-7.3, 7.3]) for (const z of [-5.1, -3, -1, 1, 3, 5]) column(k, x, 1.6, z, 6.2, 0.42);
  k.box([0, 7.8, 0], [16.6, 0.5, 16.6]);
  k.place(0, 0, 0, 0, () => cornice(k, 8.3, 16.4, 16.4, 1.1));
  pediment(k, 9.5, 0, 17.2, 3.8, 17.2, P.shingle, 0.5);
  k.sign([0, 8.36, 8.36], 'MUSEUM OF CAPTURED PIECES', 10.5, 0.62, false);
  for (const s of [-1, 1]) {
    chessPiece(k, 'bishop', [s * 8.6, 0.6, 9.2], 0.7, s > 0);
    chessPiece(k, 'rook', [s * 8.8, 0.6, -9], 0.7, s < 0);
    banner(k, s * 2.6, 7.4, 4.8, 1.5, 4.4, s > 0);
    topiary(k, s * 5.2, 9.4, 1.4);
  }
  return [17.6, 17.6, 9];
};

const amphitheatre: Builder = (k) => {
  // Half rings of seats look down on the stage.
  const rows = 7;
  for (let i = 0; i < rows; i++) {
    const r = 3.6 + i * 0.66;
    const seats = 12 + i * 2;
    for (let j = 0; j < seats; j++) {
      const a = Math.PI * (0.5 + (j + 0.5) / seats);
      const across = (Math.PI * r) / seats;
      k.reshape((c) => c.box([0, 0, 0], [across * 1.06, 0.45 + i * 0.42, 0.7], j % 6 === 2 ? P.plain : P.planks, 1), (g) => g.rotateY(a + Math.PI).translate(-Math.sin(a + Math.PI) * -r, 0, Math.cos(a + Math.PI) * r + 1));
    }
  }
  k.box([0, 0, 4.6], [10, 0.9, 3.8], P.planks, 1);
  for (let i = 0; i < 12; i++) k.round([-4.6 + i * 0.84, 0.95, 2.75], 0.16, 0.2, 'z', P.plain, i % 2 ? 1 : 0.02, 8);
  k.box([0, 0.9, 6.4], [10, 4.6, 0.4], P.ashlar, 1);
  k.arch([0, 0.9, 6.15], 5, 4, 0.14, P.stripes, 1);
  for (const s of [-1, 1]) {
    column(k, s * 4.4, 0.9, 3.4, 4.6, 0.34);
    k.box([s * 4.4, 0.9, 5], [0.5, 4.6, 2.8], P.brick, 1);
    banner(k, s * 3.5, 5, 6.2, 1.1, 3, s > 0);
    lamp(k, s * 6.8, 6.2, true);
  }
  k.box([0, 5.5, 5], [10.8, 0.6, 4], P.frieze, 1);
  k.sign([0, 5.55, 3], 'ENDGAME THEATRE', 5, 0.5);
  k.gable([0, 6.1, 5], [11, 1.4, 4.4], P.shingle, 0.45, P.plain, 1);
  return [15, 14, 2.6];
};

const park: Builder = (k, r) => {
  lawn(k, 7.8, 7.8);
  for (const turn of [0, 1]) k.place(0, 0.12, 0, turn, () => k.box([0, 0, 0], [1.5, 0.03, 7.8], P.checker, 1));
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

const largePark: Builder = (k, r) => {
  lawn(k, 23.6, 23.6);
  for (const turn of [0, 1]) k.place(0, 0.12, 0, turn, () => k.box([0, 0, 0], [2, 0.03, 23.6], P.checker, 1));
  k.tube([0, 0.1, 0], 7, 7, 0.06, P.cobble, 1, 36);
  for (let i = 0; i < 16; i++) {
    const angle = ((i + 0.5) / 16) * Math.PI * 2;
    tree(k, Math.cos(angle) * (9.2 + (i % 2)), Math.sin(angle) * (9.2 + (i % 2)), 0.95 + r(i) * 0.6);
  }
  fountain(k, 3.9, 'queen', false);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    k.place(Math.sin(a) * 6.2, 0.1, Math.cos(a) * 6.2, 0, () => (i % 2 ? topiary(k, 0, 0, 1.2) : lamp(k, 0, 0, true)));
  }
  for (const s of [-1, 1]) for (const z of [-1, 1]) {
    flowers(k, s * 3.2, z * 10.6, 3, 1);
    bench(k, s * 10.4, z * 2);
    bush(k, s * 11, z * 6, 1.3);
  }
  return [8.8, 8.8, 5];
};

const tennis: Builder = (k) => {
  k.box([0, 0, 0], [7.6, 0.06, 7.8], P.plain, 1);
  k.box([0, 0.03, 0], [6.2, 0.06, 7.2], P.grass, 0.6);
  for (const x of [-2.4, -1.9, 1.9, 2.4]) k.box([x, 0.08, 0], [0.12, 0.02, 6.4]);
  for (const z of [-3.2, -1.7, 1.7, 3.2]) k.box([0, 0.08, z], [4.8, 0.02, 0.12]);
  k.box([0, 0.08, 0], [0.12, 0.02, 3.4]);
  k.box([0, 0.1, 0], [5.6, 0.9, 0.05], P.mail, 1);
  k.box([0, 0.98, 0], [5.7, 0.1, 0.08]);
  for (const s of [-1, 1]) {
    k.tube([s * 2.85, 0, 0], 0.06, 0.06, 1.15, P.plain, 0.02, 6);
    k.box([s * 3.6, 0, 0], [0.04, 2, 7], P.mail, 1);
    for (const z of [-3.4, 0, 3.4]) k.box([s * 3.6, 0, z], [0.1, 2.1, 0.1], P.plain, 0.02);
  }
  // Umpire chair.
  for (const a of [-0.25, 0.25]) for (const b of [-0.25, 0.25]) k.beam([3.15 + a * 1.4, 0, b * 1.4], [3.15 + a, 1.5, b], 0.04, P.plain, 0.02, 4);
  k.box([3.15, 1.5, 0], [0.6, 0.08, 0.6]);
  return [5.8, 0.3, 1];
};

const pitch: Builder = (k) => {
  lawn(k, 7.8, 7.8);
  for (let i = 0; i < 4; i += 2) k.box([0, 0.1, -2.85 + i * 1.9], [7.3, 0.03, 1.8], P.grass, 0.6);
  k.box([0, 0.12, 0], [7, 0.02, 0.12]);
  k.ring([0, 0.13, 0], 1.2, 0.04, 'y', P.plain, 1, 24);
  for (const s of [-1, 1]) {
    k.box([s * 3.5, 0.12, 0], [0.12, 0.02, 7.2]);
    k.box([0, 0.12, s * 3.55], [7, 0.02, 0.12]);
    for (const x of [-1.2, 1.2]) k.box([x, 0, s * 3.6], [0.12, 1.5, 0.12]);
    k.box([0, 1.5, s * 3.6], [2.52, 0.12, 0.12]);
    k.box([0, 0, s * 3.8], [2.4, 1.5, 0.04], P.mail, 1);
    for (const z of [-1, 1]) {
      k.tube([s * 3.5, 0, z * 3.5], 0.03, 0.03, 1.1, P.plain, 0.02, 5);
      k.box([s * 3.5 + 0.2, 0.8, z * 3.5], [0.4, 0.26, 0.03], P.checker, 1);
    }
  }
  k.ball([0.5, 0.28, 0.4], 0.18, P.checker, 1, 1, undefined, 10);
};

const waterTower: Builder = (k) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    k.box([x * 1.7, 0, z * 1.7], [0.7, 0.4, 0.7], P.ashlar, 1);
    k.beam([x * 1.7, 0.3, z * 1.7], [x * 1.3, 7, z * 1.3], 0.13, P.plain, 0.02, 6);
  }
  walls(k, 3, 3, (_span, reach) => {
    for (const y of [0.8, 2.9, 5]) {
      k.beam([-1.6 + y * 0.05, y, reach + 0.1 - y * 0.05], [1.5 - y * 0.05, y + 1.9, reach - y * 0.05], 0.04, P.plain, 0.02, 4);
      k.beam([1.6 - y * 0.05, y, reach + 0.1 - y * 0.05], [-1.5 + y * 0.05, y + 1.9, reach - y * 0.05], 0.04, P.plain, 0.02, 4);
      k.beam([-1.6 + y * 0.05, y, reach + 0.1 - y * 0.05], [1.6 - y * 0.05, y, reach + 0.1 - y * 0.05], 0.06, P.plain, 0.02, 4);
    }
  });
  k.tube([0, 0, 0], 0.22, 0.22, 7, P.metal, 1, 10);
  k.turned([0, 6.4, 0], [[0.4, 0], [1.8, 0.5], [2.5, 1.2]], P.metal, 0.9, 22);
  k.tube([0, 7.5, 0], 2.9, 2.9, 0.12, P.planks, 1, 22);
  for (let i = 0; i < 22; i++) {
    const a = (i * Math.PI) / 11;
    k.box([Math.sin(a) * 2.8, 7.6, Math.cos(a) * 2.8], [0.05, 0.7, 0.05], P.plain, 0.02);
  }
  k.ring([0, 8.3, 0], 2.8, 0.04, 'y', P.plain, 0.02, 22);
  k.tube([0, 7.6, 0], 2.4, 2.4, 2.9, P.planks, 1, 22);
  for (const y of [8, 9, 10]) k.ring([0, y, 0], 2.42, 0.05, 'y', P.plain, 0.02, 22);
  k.tube([0, 10.5, 0], 0.2, 2.75, 1.7, P.shingle, 0.45, 22);
  k.ball([0, 12.4, 0], 0.34, P.plain, 1, 1, undefined, 10);
  for (const s of [-0.2, 0.2]) k.beam([1.9 + s, 0, 2], [1.4 + s, 7.6, 2.4], 0.03, P.plain, 0.02, 4);
  return [3.6, 3.6, 10];
};

const hallSmall: Builder = (k) => {
  k.place(0, 0, -0.5, 0, () => {
    k.box([0, 0, 0], [6.6, 3.6, 5.4], P.siding, 1);
    k.box([0, 0, 0], [6.8, 0.4, 5.6], P.ashlar, 1);
    walls(k, 6.6, 5.4, (_span, reach, side) => {
      for (const x of side ? [-1.5, 1.5] : [-2.2, 2.2]) archWindow(k, x, 1, reach + 0.02, 0.9, 1.7);
    });
    k.place(0, 0, 0, 1, () => roof(k, 3.6, 6.3, 7.4, 2.6, 0.4, P.siding, false));
    door(k, 0, 0.3, 2.72, 1.5, 2.3);
    k.sign([0, 3.1, 2.8], 'CHESS CLUB', 3, 0.5);
    clock(k, 0, 4.8, 3, 0.5);
    k.box([0, 6, 1.4], [1.3, 1.3, 1.3], P.siding, 1);
    k.tube([0, 7.3, 1.4], 0.04, 1.15, 1.7, P.shingle, 0.35, 4);
  });
  flag(k, 2.9, 0, 3.2, 5.5);
  chessTable(k, -2.4, 3.2);
  return [7, 6.2, 6];
};

/** Stone table with a chessboard and a few pieces on it, and two stools. */
function chessTable(k: Kit, x: number, z: number): void {
  k.turned([x, 0, z], [[0.4, 0], [0.4, 0.1], [0.14, 0.24], [0.14, 0.6], [0.5, 0.72]], P.lightMarble, 1, 12);
  k.box([x, 0.72, z], [1.24, 0.1, 1.24]);
  for (let i = 0; i < 8; i++) for (let j = i % 2; j < 8; j += 2) k.box([x - 0.49 + i * 0.14, 0.8, z - 0.49 + j * 0.14], [0.14, 0.03, 0.14], P.plain, 0.02);
  for (let i = 0; i < 7; i++) chessPiece(k, (['pawn', 'rook', 'knight', 'queen', 'king', 'bishop', 'pawn'] as const)[i], [x - 0.49 + ((i * 3) % 8) * 0.14, 0.82, z - 0.49 + ((i * 5) % 8) * 0.14], 0.055, i % 2 === 0);
  for (const s of [-1, 1]) k.turned([x + s * 1.05, 0, z], [[0.26, 0], [0.14, 0.14], [0.14, 0.3], [0.28, 0.42], [0.28, 0.5], [0, 0.5]], P.plain, 1, 10);
}

const pool: Builder = (k) => {
  k.box([0, 0, 0], [7.6, 0.25, 7.6], P.cobble, 0.5);
  k.box([0, 0.25, -0.6], [6, 0.12, 5]);
  k.box([0, 0.3, -0.6], [5.4, 0.1, 4.4], P.water, 0);
  for (const i of [-1, 0, 1]) k.box([0, 0.39, -0.6 + i * 1.1], [5.4, 0.04, 0.12], P.checker, 1);
  for (const x of [-2.6, 2.6]) {
    cafeTable(k, x, 2.9);
    k.reshape((c) => c.box([0, 0, 0], [0.7, 0.1, 1.6], P.stripes, 1), (g) => g.rotateX(0.12).translate(x * 0.4, 0.55, 2.9));
  }
  // Diving board.
  k.box([0, 0.3, -3.3], [0.6, 1.1, 0.6], P.ashlar, 1);
  k.box([0, 1.4, -2.7], [0.5, 0.08, 1.9]);
  return [6, 5.4, 0.5];
};

const pond: Builder = (k) => {
  lawn(k, 7.8, 7.8);
  k.tube([0, 0.04, 0], 2.7, 2.8, 0.1, P.water, 0, 24);
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 10;
    const r = 2.85 + Math.sin(i * 5) * 0.12;
    k.ball([Math.sin(a) * r, 0.14, Math.cos(a) * r], 0.26 + (i % 3) * 0.07, P.plain, i % 4 ? 1 : 0.6, 0.7, undefined, 7);
  }
  for (let i = 0; i < 6; i++) k.tube([Math.sin(i * 2.2) * (0.8 + (i % 3) * 0.5), 0.14, Math.cos(i * 2.2) * 1.6], 0.28, 0.28, 0.03, P.plain, 1, 9);
  for (let i = 0; i < 7; i++) {
    const x = -2 + i * 0.16;
    k.beam([x, 0.1, -1.8 + (i % 2) * 0.2], [x - 0.1 + (i % 3) * 0.1, 1.1 + (i % 3) * 0.25, -1.9], 0.025, P.plain, 0.02, 4);
    k.round([x - 0.1 + (i % 3) * 0.1, 1.15 + (i % 3) * 0.25, -1.9], 0.05, 0.3, 'y', P.plain, 0.02, 6);
  }
  tree(k, -3, -3, 0.9);
  tree(k, 2.9, 3, 0.75);
  bench(k, 2.6, -3);
  return [5.2, 5.2, 0.5];
};

const grove: Builder = (k, r) => {
  lawn(k, 7.8, 7.8);
  for (const [i, [x, z]] of [[-2.4, -1.8], [2.2, -2.4], [1.9, 2.4], [-2.6, 2.4]].entries()) tree(k, x, z, 0.95 + r(i + 1) * 0.45);
  bush(k, 0.2, -2.8, 1.2);
  bush(k, 3.2, 0.2, 0.9);
  k.round([-0.9, 0.36, 3], 0.28, 1.7, 'x', P.planks, 0.9, 10);
  for (let i = 0; i < 5; i++) {
    const at: Triple = [-3.2 + i * 0.35, 0.1, 0.5 + (i % 2) * 0.4];
    k.tube(at, 0.05, 0.06, 0.2, P.plain, 1, 6);
    k.tube([at[0], 0.28, at[2]], 0.02, 0.17, 0.13, P.plain, i % 2 ? 1 : 0.02, 8);
  }
};

const meadow: Builder = (k) => {
  lawn(k, 7.8, 7.8);
  for (let i = 0; i < 6; i++) bush(k, -3 + i * 1.2, i % 2 ? 3 : -3.1, 0.7 + (i % 3) * 0.15);
  flowers(k, -2, 1, 2, 1);
  // Scarecrow.
  k.box([2.4, 0, -1], [0.08, 1.9, 0.08], P.plain, 0.02);
  k.box([2.4, 1.1, -1], [1.5, 0.34, 0.2], P.cloth, 1);
  k.ball([2.4, 1.8, -1], 0.24, P.plain, 1, 1, undefined, 10);
  k.tube([2.4, 1.95, -1], 0.16, 0.2, 0.3, P.plain, 0.02, 10);
  k.tube([2.4, 1.93, -1], 0.4, 0.4, 0.05, P.plain, 0.02, 12);
};

const pier: Builder = (k, _r, lot) => {
  const side = lot.size * TILE;
  k.box([0, -0.35, 0], [side, 0.35, side * 0.5], P.planks, 1);
  k.box([0, -0.35, 0], [side * 0.5, 0.36, side], P.planks, 1);
  for (const x of [-0.46, 0.46]) for (const z of [-0.22, 0.22]) {
    k.tube([x * side, -2, z * side], 0.2, 0.22, 3, P.plain, 1, 10);
    k.ring([x * side, 0.5, z * side], 0.22, 0.05, 'y', P.plain, 0.02, 10);
    k.ring([x * side, 0.64, z * side], 0.22, 0.05, 'y', P.plain, 0.02, 10);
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
    c.plate([0, 0, 0], [[-0.6, -1.3], [0.6, -1.3], [0.72, 0.2], [0.4, 1.4], [0, 1.9], [-0.4, 1.4], [-0.72, 0.2]], 0.6, P.planks, 1);
    c.plate([0, 0, -0.3], [[-0.46, -1.15], [0.46, -1.15], [0.56, 0.2], [0.3, 1.25], [0, 1.6], [-0.3, 1.25], [-0.56, 0.2]], 0.06, P.plain, 0.02);
  }, (g) => g.rotateX(Math.PI / 2).translate(x, y + 0.3, z));
  for (const dz of [-0.7, 0.4]) k.box([x, y + 0.6, z + dz], [1.1, 0.08, 0.28]);
  for (const s of [-1, 1]) k.beam([x + s * 0.2, y + 0.75, z - 0.9], [x + s * 0.9, y + 0.7, z + 1], 0.035, P.plain, 1, 5);
}

const rail: Builder = (k, r, lot) => {
  const vertical = codeAt(lot.x, lot.y + 1) === '+' || codeAt(lot.x, lot.y - 1) === '+';
  k.place(0, 0, 0, vertical ? 1 : 0, () => {
    k.box([0, 0, 0], [TILE, 0.14, 4.2], P.leaves, 0.95, 7);
    for (let x = -3.6; x < 4; x += 0.8) k.box([x, 0.12, 0], [0.34, 0.14, 2.9], P.plain, 0.02);
    for (const z of [-0.9, 0.9]) {
      k.box([0, 0.24, z], [TILE, 0.04, 0.3], P.plain, 0.02);
      k.box([0, 0.26, z], [TILE, 0.16, 0.12], P.plain, 1);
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
      k.box([2.8, 3.5, -2.8], [1, 0.26, 0.06], P.stripes, 1);
    }
  });
};

/** Distance of a bridge tower from the middle of the road. */
const TOWER = 4.2;

/** True if the bridge tile lies in a road from north to south. */
const runsSouth = ({ x, y }: Lot): boolean => isStreet(x, y - 1) && isStreet(x, y + 1);

/** Place of a bridge tile in the pattern of towers, lanterns and plain walls; 0 has towers. */
const bridgeStep = (lot: Lot): number => (runsSouth(lot) ? lot.y : lot.x) % 3;

const bridge: Builder = (k, r, lot) => {
  const step = bridgeStep(lot);
  k.place(0, 0, 0, runsSouth(lot) ? 1 : 0, () => {
    k.box([0, -0.5, 0], [TILE, 0.5, TILE], P.cobble, 1, 3);
    for (const s of [-1, 1]) {
      // Parapet with a capped tooth every two metres.
      k.box([0, -0.6, s * 3.8], [TILE, 1.36, 0.5], P.ashlar, 1);
      k.box([0, 0.76, s * 3.8], [TILE, 0.1, 0.66]);
      k.box([0, -0.5, s * 4.1], [TILE, 0.4, 0.16], P.frieze, 1);
      for (const x of [-3, -1, 1, 3]) {
        k.box([x, 0.86, s * 3.8], [1, 0.5, 0.5], P.ashlar, 1);
        k.box([x, 1.36, s * 3.8], [1.16, 0.1, 0.66]);
      }
      // Arch over the water.
      const span: Corner[] = [[-4, -0.5], [-4, -2.6], [-3.3, -2.6]];
      for (let i = 0; i <= 8; i++) span.push([-3.3 * Math.cos((i * Math.PI) / 8), -2.4 + 1.5 * Math.sin((i * Math.PI) / 8)]);
      span.push([3.3, -2.6], [4, -2.6], [4, -0.5]);
      k.plate([0, 0, s * 3.8], span.reverse(), 0.4, P.ashlar, 1);
      if (step === 0) k.place(0, 0, s * TOWER, 0, () => bridgeTower(k, r(s + 2)));
      else if (step === 1) k.place(0, 1.46, s * 3.8, 0, () => lantern(k));
    }
  });
};

/** Round tower at the side of a bridge. */
function bridgeTower(k: Kit, wind: number): void {
  k.tube([0, -3, 0], 1.3, 1.65, 8, P.ashlar, 1, 18);
  k.ring([0, 1.6, 0], 1.42, 0.1, 'y', P.plain, 1, 18);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    k.box([Math.sin(a) * 1.45, 4.5, Math.cos(a) * 1.45], [0.26, 0.5, 0.26]);
  }
  k.tube([0, 5, 0], 1.75, 1.6, 0.5, P.plain, 1, 18);
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    k.box([Math.sin(a) * 1.55, 5.5, Math.cos(a) * 1.55], [0.5, 0.55, 0.5], P.ashlar, 1);
  }
  k.tube([0, 5.5, 0], 0.03, 1.4, 2.9, P.shingle, 0.42, 18);
  flag(k, 0, 8.3, 0, 1.8 + wind * 0.5);
  for (let i = 0; i < 4; i++) k.place(0, 0, 0, i, () => {
    k.arch([0, 2.6, 1.36], 0.5, 1.3, 0.14, P.plain, 1);
    k.arch([0, 2.7, 1.41], 0.3, 1.1, 0.12, P.plain, 0.02);
  });
}

/** Lantern that stands on a wall. */
function lantern(k: Kit): void {
  k.box([0, 0, 0], [0.5, 0.1, 0.5]);
  k.box([0, 0.1, 0], [0.34, 0.5, 0.34]);
  for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) k.box([x, 0.1, z], [0.05, 0.5, 0.05], P.plain, 0.02);
  k.tube([0, 0.6, 0], 0.04, 0.38, 0.3, P.plain, 0.02, 4);
}

/** Compass steps to the four neighbours of a tile, in quarter turns from +z. */
const SIDES: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

const street: Builder = (k, r, lot) => {
  const { x, y } = lot;
  k.box([0, -3, 0], [TILE, 3, TILE], P.cobble, 1, 3);
  const open = SIDES.map(([dx, dy]) => isStreet(x + dx, y + dy));
  const ways = open.filter(Boolean).length;
  SIDES.forEach(([dx, dy], side) => k.place(0, 0, 0, side, () => {
    const next = (side + 1) % 4;
    if (!open[side]) {
      // Pavement with a kerb stone edge along the plots.
      const from = open[(side + 3) % 4] ? -4 : -2.8;
      const to = open[next] ? 4 : 2.8;
      k.box([(from + to) / 2, 0, 3.4], [to - from, 0.035, 1.2], P.cobble, 0.5, 5);
      k.box([(from + to) / 2, 0, 2.76], [to - from, 0.05, 0.16]);
      furniture(k, r, side, ways > 2);
    }
    if (open[side] === open[next] && (!open[side] || !isStreet(x + dx + SIDES[next][0], y + dy + SIDES[next][1]))) {
      k.box([3.4, 0, 3.4], [1.2, 0.035, 1.2], P.cobble, 0.5, 5);
    }
    if (ways > 2 && open[side]) {
      // Crossing on each arm of a junction.
      for (let i = 0; i < 5; i++) k.box([-2 + i, 0, 3.2], [0.5, 0.014, 1.5], P.plain, 0.02);
      if (open[next]) k.place(3.5, 0, 3.5, 2, () => (side % 2 ? trafficLight(k, 0, 0) : streetSign(k, lot)));
    }
  }));
  if (ways !== 2 || open[0] !== open[2]) return;
  k.place(0, 0, 0, open[0] ? 1 : 0, () => {
    for (const at of [-3, -1, 1, 3]) k.box([at, 0, 0], [1.1, 0.012, 0.16], P.plain, 0.02);
    if (r(1) < 0.3) {
      // Manhole cover.
      k.tube([1.2, 0, 1.2], 0.5, 0.5, 0.014, P.checker, 1, 18);
      k.ring([1.2, 0.01, 1.2], 0.52, 0.02, 'y', P.plain, 0.02, 18);
    }
    for (const s of [-1, 1]) {
      k.box([-2.4, 0, s * 2.56], [0.7, 0.014, 0.26], P.plain, 0.02);
      for (let i = 0; i < 4; i++) k.box([-2.65 + i * 0.17, 0.005, s * 2.56], [0.05, 0.016, 0.22]);
    }
  });
};

/** Things on the pavement of one street side: lamps at every tile, then whatever the dice say. */
function furniture(k: Kit, r: Random, side: number, busy: boolean): void {
  const pick = r(side + 20);
  if (side % 2 || pick < 0.6) lamp(k, busy ? -2.2 : 0, 3.76, pick < 0.2);
  const x = 2.4;
  if (pick < 0.12) hydrant(k, x, 3.72);
  else if (pick < 0.24) k.place(x, 0, 3.6, 2, () => postbox(k, 0, 0));
  else if (pick < 0.38) k.place(x, 0, 3.6, 2, () => bench(k, 0, 0));
  else if (pick < 0.5) {
    // Litter bin.
    k.tube([x, 0, 3.7], 0.26, 0.22, 0.75, P.stripes, 1, 10);
    k.ring([x, 0.75, 3.7], 0.26, 0.03, 'y', P.plain, 0.02, 10);
  } else if (pick < 0.7) {
    k.box([x, 0, 3.66], [0.95, 0.5, 0.62], P.ashlar, 1);
    for (const s of [-0.24, 0.24]) k.ball([x + s, 0.66, 3.66], 0.32, P.leaves, 1, 1, undefined, 9);
  } else if (pick < 0.8) {
    for (const i of [-1, 0, 1]) {
      k.turned([x + i * 0.8, 0, 3], [[0.12, 0], [0.1, 0.5], [0.14, 0.56], [0.08, 0.64], [0.13, 0.78], [0, 0.88]], P.plain, 0.02, 8);
      if (i < 1) k.beam([x + i * 0.8, 0.5, 3], [x + i * 0.8 + 0.8, 0.5, 3], 0.025, P.plain, 0.02, 4);
    }
  }
}

/** Post with the names of two streets. */
function streetSign(k: Kit, lot: Lot): void {
  k.tube([0, 0, 0], 0.05, 0.07, 3, P.plain, 0.02, 6);
  k.ball([0, 3.05, 0], 0.11, P.plain, 0.02, 1, undefined, 8);
  for (const turn of [0, 1, 2, 3]) k.place(0, 2.1 + (turn % 2) * 0.42, 0, turn, () => k.sign([0, 0, 0.02], STREET_NAMES[((turn % 2 ? lot.x : lot.y) + turn % 2) % STREET_NAMES.length], 1.9, 0.36, false));
}

const barePlot: Builder = (k, r, lot) => {
  if (isStatue(lot.x, lot.y)) {
    const kind = STATUE_KINDS[Math.floor(r(6) * 6)];
    const black = (lot.x + lot.y) % 2 === 0;
    k.box([0, 0, 0], [5.4, 0.3, 5.4], P.plain, 1);
    k.box([0, 0.3, 0], [4.7, 0.9, 4.7], P.ashlar, 1);
    k.box([0, 1.2, 0], [5, 0.24, 5], P.frieze, 1);
    k.sign([0, 0.5, 2.36], statueText(lot, kind), 2.6, 0.5, true);
    chessPiece(k, kind, [0, 1.44, 0], 1.1, black);
    for (const x of [-3, 3]) for (const z of [-3, 3]) {
      k.turned([x, 0, z], [[0.24, 0], [0.2, 0.6], [0.28, 0.68], [0, 0.95]], P.plain, 1, 10);
      for (const [dx, dz] of x * z > 0 ? [[-Math.sign(x) * 6, 0]] : [[0, -Math.sign(z) * 6]]) {
        for (let i = 0; i < 8; i++) {
          // Chain that sags between the posts.
          const sag = (t: number): number => 0.62 - Math.sin(t * Math.PI) * 0.3;
          k.beam([x + (dx * i) / 8, sag(i / 8), z + (dz * i) / 8], [x + (dx * (i + 1)) / 8, sag((i + 1) / 8), z + (dz * (i + 1)) / 8], 0.04, P.plain, 0.02, 4);
        }
      }
    }
    return [5, 5, 7];
  }
  // Open squares keep their middle free; things stand in the corners.
  const pick = r(11);
  if (pick < 0.3) {
    chessTable(k, -2.2, -2.4);
    chessTable(k, 2.2, 2.4);
    tree(k, 2.9, -2.9, 0.9);
  } else if (pick < 0.6) {
    // Market stall.
    k.place(-1.6, 0, -2.6, 0, () => {
      k.box([0, 0, 0], [3, 0.9, 0.9], P.planks, 1);
      for (let i = 0; i < 5; i++) for (const z of [-0.2, 0.2]) k.ball([-1.2 + i * 0.6, 1, z], 0.19, P.plain, i % 2 ? 1 : 0.4, 1, undefined, 8);
      for (const s of [-1.4, 1.4]) k.box([s, 0, -0.4], [0.08, 2.5, 0.08], P.plain, 0.02);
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
  return undefined;
};

/** Builder for each map letter; water has none, because the sea is one plane. */
const BUILDERS: Record<string, Builder> = {
  h: house, A: tower, a: flats, s: shop, f: factory, F: fireStation, P: police, S: school, H: hospital,
  U: university, W: powerPlant, M: mall, C: cityHall, m: museum, O: amphitheatre, p: park, L: largePark,
  t: tennis, g: pitch, w: waterTower, c: hallSmall, i: pool, o: pond, T: grove, ',': (k, r, lot) => (isStatue(lot.x, lot.y) ? barePlot(k, r, lot) : meadow(k, r, lot)), d: pier,
  b: pier, '+': rail, '=': bridge, '#': street, '.': barePlot, ...PLACES,
};

/** Quarter turns that put the front of a lot on the nearest street. */
function facing(lot: Lot): number {
  const { x, y, size } = lot;
  const isRoad = (tx: number, ty: number): boolean => isStreet(tx, ty) || codeAt(tx, ty) === 'x';
  for (let reach = 0; reach < 3; reach++) {
    const mid = Math.floor(size / 2);
    if (isRoad(x + mid, y + size + reach)) return 0;
    if (isRoad(x + size + reach, y + mid)) return 1;
    if (isRoad(x + mid, y - 1 - reach)) return 2;
    if (isRoad(x - 1 - reach, y + mid)) return 3;
  }
  return 0;
}

/** Sea wall, foam and rocks on every side of the land tiles of one chunk that meet the water. */
function coast(k: Kit, x0: number, y0: number): void {
  const wet = (x: number, y: number): boolean => '~=db'.includes(codeAt(x, y));
  for (let y = y0; y < Math.min(DEPTH, y0 + CHUNK); y++) {
    for (let x = x0; x < Math.min(COLS, x0 + CHUNK); x++) {
      if (wet(x, y)) continue;
      const c = centre(x, y);
      SIDES.forEach(([dx, dy], side) => {
        if (!wet(x + dx, y + dy) || codeAt(x + dx, y + dy) === '=') return;
        const r: Random = (salt) => tileRandom(x, y, salt + side * 7);
        k.place(c.x, 0, c.z, side, () => {
          const street = isStreet(x, y);
          k.box([0, -3, 4.02], [TILE, 3.02 + (street ? 0 : KERB), 0.14], P.ashlar, 1);
          k.box([0, street ? 0 : KERB - 0.02, 3.86], [TILE, 0.16, 0.5]);
          // The strip is a thin box; its top texture runs from the wall out to sea.
          k.reshape((b) => b.box([0, 0, 0], [TILE, 1.3, 0.02], P.foam, 0), (g) => g.rotateX(Math.PI / 2).translate(0, -1.17, 4.1));
          if (street) for (const s of [-2.6, 0, 2.6]) k.turned([s, 0.1, 3.8], [[0.2, 0], [0.16, 0.3], [0.26, 0.4], [0.2, 0.5], [0, 0.54]], P.plain, 0.02, 8);
          if (r(2) < 0.5) {
            for (let i = 0; i < 4; i++) k.ball([-3 + r(i + 3) * 6, -1.2, 4.6 + r(i + 9) * 0.8], 0.3 + r(i + 5) * 0.4, P.rock, 1, 0.7, undefined, 7);
          }
          if (r(17) < 0.3) {
            k.ring([1.5, -0.5, 4.14], 0.2, 0.04, 'z', P.plain, 0.02, 10);
            for (let i = 0; i < 4; i++) k.box([-1.8, -0.3 - i * 0.28, 4.16], [0.5, 0.06, 0.1], P.plain, 0.02);
          }
        });
      });
    }
  }
}

/** Hills, a castle and a lighthouse on the horizon, and the two kings that watch the board from the sea. */
function horizon(k: Kit, middle: Triple): void {
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const reach = 720 + tileRandom(i, 1) * 260;
    const height = 30 + tileRandom(i, 2) * 62;
    const r = 70 + tileRandom(i, 3) * 60;
    k.turned([middle[0] + Math.sin(a) * reach, -3, middle[2] + Math.cos(a) * reach], [[r, 0], [r * 0.72, height * 0.3], [r * 0.4, height * 0.66], [r * 0.14, height * 0.94], [0, height]], P.rock, 1, 11);
  }
  for (const a of [0.9, 2.7, 4.9]) {
    k.place(middle[0] + Math.sin(a) * 600, -2, middle[2] + Math.cos(a) * 600, 0, () => {
      k.turned([0, 0, 0], [[60, 0], [44, 8], [34, 20], [0, 22]], P.rock, 1, 13);
      k.box([0, 18, 0], [34, 18, 34], P.plain, 1);
      k.teeth([0, 36, 0], 34, 34, 3);
      for (const x of [-17, 17]) for (const z of [-17, 17]) {
        k.tube([x, 14, z], 5, 5.6, 32, P.plain, 1, 12);
        k.tube([x, 46, z], 0.1, 7, 14, P.plain, 0.3, 12);
      }
      k.tube([0, 30, 0], 7, 8, 34, P.plain, 1, 12);
      k.tube([0, 64, 0], 0.1, 10, 20, P.plain, 0.3, 12);
    });
  }
  chessPiece(k, 'king', [middle[0] - 30, -2, -150], 12, true);
  chessPiece(k, 'king', [middle[0] + 10, -2, DEPTH * TILE + 150], 12, false);
  for (const [x, z, turn] of [[-14, 60, 0], [COLS * TILE + 16, 110, 1]]) {
    // Lighthouse rocks off the board.
    k.place(x, -1.4, z, turn, () => {
      k.turned([0, 0, 0], [[7, 0], [5.4, 0.8], [3.6, 1.5], [0, 1.8]], P.rock, 1, 11);
      k.tube([0, 1.4, 0], 1.3, 2, 12, P.stripes, 1, 18);
      k.tube([0, 13.4, 0], 1.9, 1.9, 0.3, P.plain, 0.02, 18);
      k.tube([0, 13.7, 0], 1, 1, 1.8, P.stripes, 1, 12);
      k.tube([0, 15.5, 0], 0.05, 1.5, 1.2, P.plain, 0.02, 14);
      door(k, 0, 1.6, 1.96, 0.9, 1.9, false);
    });
  }
}

/** Result of one chunk: the pieces to draw, the blockers, and the places where smoke rises as [x, y, z]. */
export type Built = { pieces: Piece[]; blockers: Blocker[]; chimneys: Triple[] };

/** Wooden take-off ramp of planks on a trestle, with its low end on the position and its way up along +z. */
function ramp(k: Kit): void {
  const { length, width, height } = RAMP;
  k.ground([0, 0.02, length / 2], width, length, 0.3, (_x, z) => rampHeight(z / length + 0.5), P.planks, 1);
  for (const s of [-1, 1]) {
    const x = (s * width) / 2;
    for (let i = 1; i <= 8; i++) {
      const [a, b] = [((i - 1) / 8) * length, (i / 8) * length];
      k.beam([x, rampHeight((i - 1) / 8) - 0.02, a], [x, rampHeight(i / 8) - 0.02, b], 0.06, P.plain, 0.02, 4);
    }
    for (const t of [0.4, 0.7, 1]) k.box([x, 0, t * length - 0.06], [0.1, rampHeight(t), 0.1]);
    k.beam([x, 0, length * 0.7], [x, height, length - 0.06], 0.04, P.plain, 1, 4);
  }
  k.box([0, 0.3, length], [width, 0.5, 0.06], P.checker, 1);
}

/** Builds the lots with their first tile in one chunk; cx and cy count chunks from the north-west corner. */
export function buildChunk(cx: number, cy: number): Built {
  const k = new Kit();
  const blockers: Blocker[] = [];
  const mine = (x: number, y: number): boolean => Math.floor(x / CHUNK) === cx && Math.floor(y / CHUNK) === cy;
  for (const lot of LOTS) {
    const { code, x, y, size } = lot;
    if (!mine(x, y)) continue;
    const mid = centre(x + (size - 1) / 2, y + (size - 1) / 2);
    const reach = (size * TILE) / 2;
    if (code === '~') {
      blockers.push({ x0: mid.x - reach, x1: mid.x + reach, z0: mid.z - reach, z1: mid.z + reach, height: -1 });
      continue;
    }
    const paved = '#=dbx'.includes(code);
    if (!paved) {
      // The plots are the squares of the chessboard.
      for (let j = y; j < y + size; j++) {
        for (let i = x; i < x + size; i++) {
          const c = centre(i, j);
          const black = (i + j) % 2 === 0;
          k.box([c.x, -3, c.z], [TILE, 3 + KERB, TILE], black ? P.darkMarble : P.lightMarble, black ? 0 : 1);
        }
      }
    }
    if (code === '=' && bridgeStep(lot) === 0) {
      for (const s of [-TOWER, TOWER]) {
        const [tx, tz] = runsSouth(lot) ? [mid.x + s, mid.z] : [mid.x, mid.z + s];
        blockers.push({ x0: tx - 1.4, x1: tx + 1.4, z0: tz - 1.4, z1: tz + 1.4, height: 6 });
      }
    }
    const turns = '#=+xX'.includes(code) ? 0 : facing(lot);
    k.place(mid.x, paved ? 0 : KERB, mid.z, turns, () => {
      const solid = BUILDERS[code](k, (salt) => tileRandom(x, y, salt), lot);
      if (!solid) return;
      const [w, d] = turns % 2 ? [solid[1], solid[0]] : solid;
      blockers.push({ x0: mid.x - w / 2, x1: mid.x + w / 2, z0: mid.z - d / 2, z1: mid.z + d / 2, height: solid[2] });
    });
  }
  // Posters stand beside the railway and face the street next to it.
  for (const { code, x, y } of LOTS) {
    if (code !== '+' || !mine(x, y)) continue;
    const c = centre(x, y);
    const text = POSTERS[(x + y) % POSTERS.length];
    if (y % 4 === 1 && isStreet(x + 1, y)) k.place(c.x + 3, KERB, c.z, 1, () => billboard(k, text, y % 8 === 1));
    if (x % 3 === 1 && isStreet(x, y - 1)) k.place(c.x, KERB, c.z - 3, 2, () => billboard(k, text, x % 2 === 0));
  }
  for (const { x, z, turns } of RAMPS) {
    if (!mine(toTile(x), toTile(z))) continue;
    k.place(x, 0, z, turns, () => ramp(k));
    // The high end stops those who come from the wrong side.
    const sin = Math.round(Math.sin((turns * Math.PI) / 2));
    const cos = Math.round(Math.cos((turns * Math.PI) / 2));
    const [endX, endZ] = [x + sin * (RAMP.length + 0.1), z + cos * (RAMP.length + 0.1)];
    const [wide, deep] = [cos ? RAMP.width / 2 : 0.08, cos ? 0.08 : RAMP.width / 2];
    blockers.push({ x0: endX - wide, x1: endX + wide, z0: endZ - deep, z1: endZ + deep, height: RAMP.height - 0.25 });
  }
  coast(k, cx * CHUNK, cy * CHUNK);
  return { pieces: k.pieces(), blockers, chimneys: k.marks.map((m) => [m.x, m.y, m.z]) };
}

/** Builds the sea and everything on the horizon. */
export function buildHorizon(): Built {
  const k = new Kit();
  const middle: Triple = [(COLS * TILE) / 2, -1.2, (DEPTH * TILE) / 2];
  k.box([middle[0], -1.3, middle[2]], [3200, 0.1, 3200], P.water, 0);
  horizon(k, middle);
  return { pieces: k.pieces(), blockers: [], chimneys: [] };
}
