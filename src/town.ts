// The common buildings of the city: houses, towers, flats, shops and factories.
import { LOTS } from './city';
import { P } from './kit';
import type { Kit } from './kit';
import {
  CORNERS, archWindow, awning, banner, barrel, bench, body, bush, cafeTable, chessPiece, column, cornice, crate, door, flag, flowers, frontGable,
  lawn, pediment, pickets, railing, roof, roofPlant, roofTank, scaled, spread, topiary, tree, walls, win,
} from './props';
import type { Builder, Random } from './props';
import { SHOP_NAMES, WORKS_NAMES } from './texts';

/** Dark beams of a half-timbered wall that faces +z. */
function timber(k: Kit, span: number, base: number, height: number, z: number): void {
  const bar = (x: number, y: number, w: number, h: number): void => k.box([x, y, z], [w, h, 0.12], P.plain, 0.02);
  for (const y of [base, base + height - 0.16]) bar(0, y, span + 0.1, 0.17);
  bar(0, base + height * 0.42, span, 0.12);
  const bays = Math.round(span / 1.15);
  for (const x of spread(bays + 1, span / bays)) bar(x, base, 0.15, height);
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
    k.box([x, 0, z], [0.9, 0.7, 1], P.siding);
    frontGable(k, [x, 0.7, z], [1.2, 0.5, 1.1]);
    k.arch([x, 0, z + 0.5], 0.42, 0.56, 0.06, P.plain, 0.02);
  } else if (pick < 0.6) {
    // Washing line.
    for (const s of [-1, 1]) k.box([x + s * 1.1, 0, z], [0.08, 1.9, 0.08], P.plain, 0.02);
    k.beam([x - 1.1, 1.8, z], [x + 1.1, 1.8, z], 0.02, P.plain, 0.02, 4);
    for (const [dx, w, h, pattern] of [[-0.7, 0.5, 0.7, P.stripes], [-0.05, 0.56, 0.55, P.plain], [0.65, 0.5, 0.8, P.checker]]) {
      k.box([x + dx, 1.78 - h, z], [w, h, 0.04], pattern);
    }
  } else if (pick < 0.8) {
    // Bird bath.
    k.turned([x, 0, z], [[0.3, 0], [0.3, 0.1], [0.1, 0.2], [0.1, 0.75], [0.5, 0.95], [0.5, 1.02], [0, 1.02]], P.plain, 1, 14);
    k.tube([x, 1, z], 0.4, 0.4, 0.04, P.plain, 0.02, 14);
  } else {
    flowers(k, x, z, 1.5, 1.1);
  }
}

/** Neighbours differ: clapboard cottage, half-timbered house, or stone house with a round stair tower. */
type Look = 'cottage' | 'timbered' | 'stone';

/** Every look of a house: the pattern of its walls, and what stands against them for a house of w metres wide and h metres high. */
const LOOKS: { look: Look; skin: number; annex?: (k: Kit, w: number, h: number) => void }[] = [
  { look: 'cottage', skin: P.siding, annex: porch }, { look: 'timbered', skin: P.plain }, { look: 'stone', skin: P.ashlar, annex: stairTower },
];

/** Depth of a house in metres. */
const DEEP = 4.4;

/** Windows of one wall of a house; the door takes the place of a window on the front. */
function houseWindows(k: Kit, look: Look, tall: boolean, span: number, z: number, front: boolean): void {
  const shutters = look === 'cottage';
  for (const s of front ? [-1, 1] : [-1]) win(k, s * span * 0.31, 0.95, z, 0.74, 1.12, { shutters, flowers: front && look === 'stone' });
  if (!tall) return;
  for (const s of [-1, 1]) win(k, s * span * 0.31, 3.35, z, 0.74, 1.12, { shutters, flowers: front });
  if (front) win(k, 0, 3.35, z, 0.66, 1.12);
}

/** Porch in front of the door of a cottage. */
function porch(k: Kit): void {
  const z = DEEP / 2;
  for (const s of [-1, 1]) k.turned([s * 1.05, 0.14, z + 1.15], [[0.12, 0], [0.12, 0.1], [0.07, 0.16], [0.07, 2], [0.12, 2.06], [0.12, 2.2]], P.plain, 1, 8);
  k.box([0, 0, z + 0.7], [2.5, 0.14, 1.3], P.planks);
  frontGable(k, [0, 2.34, z + 0.6], [1.6, 0.7, 2.7], P.shingle, 0.45);
  for (const s of [-1, 1]) railing(k, s * 0.82, 0.14, z + 1.2, 0.5, 0.6, 1);
}

/** Round stair tower at the corner of a stone house. */
function stairTower(k: Kit, w: number, h: number): void {
  const [x, z] = [-w / 2 + 0.1, DEEP / 2 - 0.3];
  k.tube([x, 0, z], 1, 1.06, h + 1.1, P.ashlar, 1, 16);
  k.tube([x, h + 1.1, z], 1.2, 1.02, 0.3, P.plain, 1, 16);
  k.tube([x, h + 1.4, z], 0.02, 1.35, 2.3, P.shingle, 0.35, 16);
  k.ball([x, h + 3.75, z], 0.14, P.plain, 1, 1, 8);
  for (const y of [1.2, 3.1]) if (y < h) k.arch([x - 0.2, y, z + 1.02], 0.3, 0.95, 0.12, P.plain, 0.02);
}

/** Front garden of a house that is w metres wide: fence, path, letter box and plants. */
function garden(k: Kit, r: Random, w: number): void {
  pickets(k, 3.7, 7.5, 1.3);
  for (let i = 0; i < 4; i++) k.tube([Math.sin(i * 2) * 0.1, 0, 2.15 + i * 0.5], 0.34, 0.36, 0.05, P.plain, 1, 9);
  k.box([1.15, 0, 3.4], [0.09, 0.95, 0.09], P.plain, 0.02);
  k.round([1.15, 1.06, 3.4], 0.15, 0.46, 'z', P.plain, 0.02, 10);
  bush(k, -w / 2 - 0.35, 2.4, 0.9);
  bush(k, w / 2 + 0.3, 2.2, 1.1);
  flowers(k, w * 0.33, 2.9, 1.3, 0.4);
  if (r(5) < 0.5) tree(k, 3.1, -3, 0.75 + r(6) * 0.25);
  if (r(7) < 0.6) gardenThing(k, r(9), -2.8, 2.9);
}

/** House with a garden, and with a gable to the street or dormer windows. */
const house: Builder = (k, r, lot) => {
  const { look, skin, annex } = LOOKS[(lot.x + lot.y * 2 + Math.floor(r(1) * 2)) % 3];
  const tall = r(3) < 0.5;
  const w = 4.7 + r(2) * 0.6;
  const h = tall ? 5.1 : 2.9;
  const slate = 0.35 + r(4) * 0.3;
  const smoke = r(8) < 0.5;
  k.place(0, 0, -0.6, 0, () => {
    k.box([0, 0, 0], [w + 0.24, 0.34, DEEP + 0.24], P.ashlar);
    k.box([0, 0.34, 0], [w, h - 0.34, DEEP], skin);
    walls(k, w, DEEP, (span, reach, side) => {
      // The beams are on the top floor.
      const base = tall ? 2.6 : 0.3;
      if (look === 'timbered') timber(k, span, base, h - base, reach);
      houseWindows(k, look, tall, span, reach + 0.02, side === 0);
      if (look !== 'timbered') for (const s of [-1, 1]) k.box([s * (span / 2), 0.3, reach], [0.22, h - 0.3, 0.12]);
    });
    door(k, 0, 0.3, DEEP / 2 + 0.02, 0.92, 1.95);
    if (look === 'timbered') {
      // Gable to the street.
      k.place(0, 0, 0, 1, () => roof(k, h, DEEP + 0.8, w + 0.8, 2.7, slate, skin, smoke));
      timber(k, w * 0.72, h, 0.9, DEEP / 2 + 0.15);
      win(k, 0, h + 0.75, DEEP / 2 + 0.2, 0.6, 0.8);
    } else {
      roof(k, h, w + 0.8, DEEP + 0.8, 2.3, slate, skin, smoke);
      for (const x of tall ? [0] : [-1.15, 1.15]) {
        // Dormer window.
        k.box([x, h + 0.2, DEEP / 2 - 0.8], [1.15, 1.2, 1.2], skin);
        win(k, x, h + 0.5, DEEP / 2 - 0.18, 0.56, 0.62);
        frontGable(k, [x, h + 1.4, DEEP / 2 - 0.85], [1.7, 0.7, 1.6]);
      }
    }
    annex?.(k, w, h);
  });
  garden(k, r, w);
  return [[w + 0.8, DEEP + 0.9, h + 2.2]];
};

/** Height of the arcade at the foot of a tower, and of one floor above it. */
const [ARCADE, FLOOR] = [5.1, 2.4];

/** Foot of a tower: two steps, arches on every side, the door, and a pawn on each corner. */
function arcade(k: Kit, black: boolean): void {
  k.box([0, 0, 0], [13, 0.22, 13]);
  k.box([0, 0.22, 0], [12.4, 0.22, 12.4]);
  k.box([0, 0.44, 0], [11.2, ARCADE - 0.44, 11.2], P.ashlar);
  walls(k, 11.2, 11.2, (_span, reach, side) => {
    for (const x of side ? [-3.5, 0, 3.5] : [-3.5, 3.5]) {
      k.arch([x, 0.44, reach], 2.6, 3.9, 0.24);
      k.arch([x, 0.6, reach + 0.08], 2.1, 3.5, 0.16, P.goods, 0.02);
      k.box([x, 0.6, reach + 0.16], [0.08, 3.4, 0.08]);
      k.box([x, 2.5, reach + 0.16], [2.1, 0.08, 0.08]);
      k.box([x, 4.2, reach + 0.12], [0.34, 0.5, 0.2]);
    }
    for (const x of [-5.2, -1.75, 1.75, 5.2]) column(k, x, 0.44, reach + 0.3, 4.3, 0.3);
    if (!side) for (const s of [-1, 1]) topiary(k, s * 2.1, reach + 1.1, 0.95);
  });
  door(k, 0, 0.44, 5.62, 1.7, 2.6);
  k.sign([0, 3.5, 5.75], black ? 'BLACK TOWER' : 'WHITE TOWER', 2.9, 0.5, black);
  cornice(k, ARCADE, 11.2, 11.2, 0.9);
  for (const [x, z] of scaled(CORNERS, 5.4)) chessPiece(k, 'pawn', [x, ARCADE + 0.94, z], 0.34, black);
}

/** Pattern and tone of the stone of a tower. */
type Stone = [pattern: number, tone: number];

/** Shaft of a tower with its ribs, a few balconies, and the brackets that carry the crown. */
function shaft(k: Kit, r: Random, floors: number, stone: Stone, black: boolean): void {
  const h = floors * FLOOR;
  const [, tone] = stone;
  k.box([0, ARCADE, 0], [9.6, h, 9.6], black ? P.windows : P.arcade, tone);
  walls(k, 9.6, 9.6, (span, reach, side) => {
    for (const s of [-1, 1]) k.box([s * (span / 2 - 0.36), ARCADE, reach], [0.86, h, 0.4], ...stone);
    for (const s of [-1, 1]) k.box([s * 2.4, ARCADE, reach], [0.2, h, 0.22], P.plain, tone);
    for (let f = 3; f < floors; f += 3) k.box([0, ARCADE + f * FLOOR - 0.12, reach], [span + 0.2, 0.26, 0.5]);
    for (let i = 0; i < 4; i++) {
      const y = ARCADE + (1 + Math.floor(r(side * 9 + i) * (floors - 2))) * FLOOR;
      const x = [-3.2, 0, 3.2][Math.floor(r(side * 9 + i + 40) * 3)];
      k.box([x, y + 0.28, reach + 0.5], [1.5, 0.16, 1]);
      railing(k, x, y + 0.44, reach + 0.96, 1.4, 0.6, black ? 1 : 0.02);
    }
    for (const x of spread(9, 1.1)) k.box([x, ARCADE + h - 0.9, reach + 0.34], [0.36, 0.9, 0.7]);
  });
}

/** Crown of a tower: a wall of teeth between four round turrets. */
function crown(k: Kit, top: number, stone: Stone, black: boolean): void {
  k.box([0, top, 0], [10.9, 0.34, 10.9]);
  k.box([0, top + 0.34, 0], [11, 1.5, 11], ...stone);
  k.box([0, top + 1.84, 0], [11.4, 0.24, 11.4]);
  k.teeth([0, top + 2.08, 0], 11.2, 11.2, 1.1, ...stone);
  for (const [x, z] of scaled(CORNERS, 5.1)) {
    k.tube([x, top - 1.6, z], 1.05, 0.3, 1.6, P.plain, 1, 12);
    k.tube([x, top, z], 1.05, 1.05, 3.9, ...stone, 12);
    k.tube([x, top + 3.9, z], 1.2, 1.05, 0.24, P.plain, 1, 12);
    k.tube([x, top + 4.14, z], 0.02, 1.25, 1.9, P.shingle, black ? 0.1 : 0.5, 12);
  }
}

/** Every skyscraper is a rook: arcade, shaft, crown of teeth. */
const tower: Builder = (k, r, lot) => {
  const black = (lot.x + lot.y) % 2 === 0;
  const stone: Stone = black ? [P.darkMarble, 0] : [P.ashlar, 1];
  const floors = 8 + Math.round(r(1) * 5);
  const h = floors * FLOOR;
  const top = ARCADE + h;
  arcade(k, black);
  shaft(k, r, floors, stone, black);
  if (r(3) < 0.6) banner(k, 0, ARCADE + h * 0.8, 4.95, 2.1, Math.min(9, h * 0.45), !black);
  crown(k, top, stone, black);
  const pick = r(2);
  if (pick < 0.35) {
    k.tube([0, top + 2, 0], 0.3, 5.2, 6, P.shingle, black ? 0.1 : 0.45, 4);
    flag(k, 0, top + 8, 0, 4);
    walls(k, 5, 5, (_span, reach) => archWindow(k, 0, top + 3, reach, 0.9, 1.5));
  } else if (pick < 0.7) {
    roofTank(k, 2, top + 2, -2, 1.1);
    roofPlant(k, top + 2, 9, 9, r);
  } else {
    chessPiece(k, (['king', 'queen', 'knight'] as const)[lot.x % 3], [0, top + 2, 0], 1.35, !black);
  }
  return [[11.2, 11.2, top + 4]];
};

/** Balcony with a plant or a cloth on the rail; the dice chooses. */
function balcony(k: Kit, x: number, y: number, reach: number, pick: number): void {
  k.box([x, y + 0.1, reach + 0.6], [2.9, 0.16, 1.2]);
  k.box([x, y - 0.1, reach + 0.4], [2.5, 0.2, 0.8], P.frieze);
  railing(k, x, y + 0.26, reach + 1.14, 2.8);
  for (const s of [-1, 1]) k.box([x + s * 1.4, y + 0.26, reach + 0.6], [0.06, 0.95, 1.1], P.stripes);
  if (pick < 0.5) k.place(0, y + 0.26, 0, 0, () => topiary(k, x + 0.9, reach + 0.6, 0.6));
  if (pick > 0.6) k.box([x - 0.4, y + 0.7, reach + 1.2], [1.1, 0.9, 0.04], pick > 0.8 ? P.checker : P.stripes);
}

/** Fire stairs that climb a wall to the top floor. */
function fireStairs(k: Kit, floors: number): void {
  for (let f = 1; f < floors; f++) {
    k.box([0, f * 2.4, 0.6], [3.6, 0.08, 1.1], P.plain, 0.02);
    railing(k, 0, f * 2.4, 1.1, 3.6, 0.9);
    const s = f % 2 ? 1 : -1;
    if (f + 1 < floors) for (const z of [0.3, 0.9]) k.beam([s * 1.5, f * 2.4, z], [-s * 1.3, (f + 1) * 2.4, z], 0.05, P.plain, 0.02, 4);
  }
}

/** Block of flats with balconies and fire stairs. */
const flats: Builder = (k, r) => {
  const floors = 4 + Math.floor(r(1) * 3);
  const h = floors * 2.4;
  k.place(0, 0, -1, 0, () => {
    body(k, 12, h, 7.5, P.windows, 0.6);
    cornice(k, h, 12, 7.5, 0.8);
    k.teeth([0, h + 0.84, 0], 12.6, 8.1, 0.55);
    walls(k, 12, 7.5, (span, reach, side) => {
      for (const s of [-1, 1]) k.box([s * (span / 2 - 0.15), 0, reach], [0.5, h, 0.24], P.ashlar);
      if (side % 2) return;
      for (let f = 1; f < floors; f++) for (const x of [-3.2, 3.2]) balcony(k, x, f * 2.4, reach, r(f * 5 + x + side));
    });
    k.place(6, 0, 0, 1, () => fireStairs(k, floors));
    roofPlant(k, h + 0.8, 11, 7, r);
    roofTank(k, 3.6, h + 0.8, -1.6, 0.8);
    k.mark(-2.8, h + 3.6, -1);
    door(k, 0, 0.3, 3.8, 1.5, 2.2);
    k.box([0, 2.9, 4.5], [3, 0.2, 1.6]);
    for (const s of [-1, 1]) k.beam([s * 1.4, 2.9, 5.2], [s * 1.4, 4.2, 3.8], 0.04, P.plain, 0.02);
  });
  for (const s of [-1, 1]) {
    lawn(k, 5.4, 3.4, s * 4.4, 5.2);
    tree(k, s * 5.8, 5.6, 0.9 + r(s + 3) * 0.3);
    bush(k, s * 3.2, 4.4, 1);
    k.place(s * 3.9, 0.1, 5.9, 0, () => bench(k, 0, 0));
  }
  return [[12.2, 9, h]];
};

/** Front of a shop: two lit windows around a door, the name and an awning. */
function shopFront(k: Kit, name: string, black: boolean): void {
  for (const s of [-1, 1]) {
    k.box([s * 1.95, 0.4, 2.6], [2.1, 2.1, 0.1]);
    k.box([s * 1.95, 0.5, 2.64], [1.9, 1.9, 0.1], P.goods, 0.02);
    for (const dx of [-0.6, 0.6]) k.box([s * 1.95 + dx, 0.5, 2.7], [0.06, 1.9, 0.06]);
    k.box([s * 3.1, 0, 2.6], [0.34, 2.95, 0.3], P.fluted);
    k.box([s * 3.1, 2.95, 2.66], [0.44, 0.5, 0.44]);
  }
  door(k, 0, 0.2, 2.6, 1, 2.1, false);
  k.sign([0, 2.86, 2.72], name, 5.6, 0.62, black);
  k.box([0, 3.48, 2.72], [6.7, 0.16, 0.5]);
  awning(k, 0, 2.28, 2.75, 5.6, 1.25);
}

/** Height of the ground floor of a shop. */
const SHOP = 3.5;

/** Floor over a shop with one of three styles of windows; only the first floor has flowers. */
function shopFloor(k: Kit, y: number, style: number): void {
  walls(k, 6.4, 5.2, (_span, reach, side) => {
    for (const x of side ? [-1.3, 1.3] : [-2, 0, 2]) {
      if (style === 0) archWindow(k, x, y + 0.6, reach + 0.02, 0.84, 1.45);
      else win(k, x, y + 0.6, reach + 0.02, 0.84, 1.3, { shutters: style === 1, flowers: side === 0 && y === SHOP });
    }
  });
  if (y > SHOP) k.box([0, y - 0.1, 0], [6.6, 0.2, 5.4]);
}

/** Sign with a pawn on it that hangs over the pavement. */
function hangingSign(k: Kit, black: boolean): void {
  const [board, pawn] = black ? [0.02, 1] : [1, 0.02];
  k.beam([3.3, 3.9, 2.7], [3.3, 3.9, 4], 0.04, P.plain, 0.02);
  k.round([3.3, 3.2, 3.5], 0.56, 0.1, 'x', P.plain, board, 18);
  k.round([3.3, 3.42, 3.5], 0.15, 0.16, 'x', P.plain, pawn, 10);
  k.place(3.3, 2.84, 3.5, 1, () => k.plate([0, 0, 0], [[-0.28, 0], [0.28, 0], [0.22, 0.12], [0.08, 0.5], [-0.08, 0.5], [-0.22, 0.12]], 0.16, P.plain, pawn));
}

/** Goods or a table on the pavement at one side of the door. */
function wares(k: Kit, s: number, pick: number): void {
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

/** Shop, which can have more floors above it. */
const shop: Builder = (k, r, lot) => {
  const index = LOTS.filter((l) => l.code === 's').indexOf(lot);
  const style = index % 3;
  const black = index % 2 === 0;
  const h = SHOP + Math.floor(r(1) * 2.6) * 2.5;
  k.place(0, 0, -0.6, 0, () => {
    k.box([0, 0, 0], [6.4, h, 5.2], [P.brick, P.siding, P.ashlar, P.plain][index % 4]);
    k.box([0, 0, 0], [6.5, 0.4, 5.3], P.plain, 0.02);
    shopFront(k, SHOP_NAMES[index % SHOP_NAMES.length], black);
    for (let y = SHOP; y < h; y += 2.5) shopFloor(k, y, style);
    if (h === SHOP) walls(k, 6.4, 5.2, (_span, reach, side) => { if (side) win(k, 0, 1.1, reach + 0.02, 1, 1.2); });
    cornice(k, h, 6.4, 5.2, 0.62);
    if (style === 1) pediment(k, h + 0.64, 2.2, 3.4, 0.9, 0.8);
    else for (const s of [-1, 1]) k.turned([s * 2.9, h + 0.64, 2.3], [[0.2, 0], [0.12, 0.14], [0.34, 0.5], [0.3, 0.7], [0.1, 0.84], [0.14, 0.94], [0, 1.04]], P.plain, 1, 10);
    roofPlant(k, h + 0.6, 5.6, 4.4, r);
    if (r(8) < 0.4) k.mark(-1.4, h + 3, -0.7);
    hangingSign(k, black);
  });
  for (const s of [-1, 1]) wares(k, s, r(s + 12));
  return [[6.5, 5.6, h + 0.6]];
};

/** Factory with a saw-tooth roof. */
const factory: Builder = (k, r) => {
  body(k, 6.8, 3.6, 6.4, P.brick);
  walls(k, 6.8, 6.4, (span, reach, side) => {
    for (const s of [-1, 1]) k.box([s * (span / 2 - 0.15), 0, reach], [0.5, 3.7, 0.24], P.brick);
    k.box([0, 3.45, reach], [span + 0.2, 0.22, 0.3]);
    if (side) for (const x of [-1.6, 0, 1.6]) archWindow(k, x, 1.1, reach + 0.02, 1, 1.8);
  });
  for (const z of [-2.1, 0, 2.1]) {
    // Saw-tooth roof light.
    k.gable([0, 3.6, z], [6.8, 1.5, 2.1], P.shingle, 0.5, P.brick);
    k.reshape((c) => c.box([0, 0, 0], [5.8, 1.2, 0.06], P.checker), (g) => g.rotateX(-0.6).translate(0, 3.75, z + 0.92));
  }
  const tall = 7 + r(1) * 3;
  k.box([2.3, 3, -2.1], [1.7, 1.2, 1.7], P.ashlar);
  k.tube([2.3, 4.2, -2.1], 0.5, 0.74, tall, P.brick);
  for (const t of [0.3, 0.62, 0.94]) k.ring([2.3, 4.2 + tall * t, -2.1], 0.76 - t * 0.22, 0.07, 'y', P.plain, 1, 14);
  k.tube([2.3, 4.2 + tall, -2.1], 0.66, 0.52, 0.34, P.plain, 0.02);
  k.mark(2.3, 4.8 + tall, -2.1);
  k.box([-1.3, 0, 3.22], [2.9, 2.75, 0.16]);
  k.box([-1.3, 0, 3.28], [2.5, 2.5, 0.14], P.metal, 0.4);
  k.sign([-0.2, 2.9, 3.3], WORKS_NAMES[Math.floor(r(4) * WORKS_NAMES.length)], 4.6, 0.6);
  win(k, 1.9, 1.1, 3.22, 1.2, 1.2);
  // Pipes and a tank at the side.
  k.round([-3.9, 1.5, -1.2], 0.75, 2.4, 'z', P.metal);
  for (const z of [-2, -0.4]) k.box([-3.9, 0, z], [1, 0.9, 0.2], P.plain, 0.02);
  for (const i of [0, 1, 2]) {
    const [y, z] = [2.9 + i * 0.26, 1.8 - i * 0.3];
    k.beam([-3.5, y, z], [-3.5, y, -2.9], 0.09, P.plain, i % 2 ? 1 : 0.02, 7);
    k.beam([-3.5, 0, z], [-3.5, y, z], 0.09, P.plain, i % 2 ? 1 : 0.02, 7);
  }
  crate(k, 2.8, 0, 3.6, 0.8);
  crate(k, 2, 0, 3.7, 0.65);
  crate(k, 2.6, 0.64, 3.55, 0.6);
  barrel(k, 0.7, 3.7, 0.9);
  return [[7.6, 6.6, 5.2]];
};

/** Builders by their map letter. */
export const TOWN: Record<string, Builder> = { h: house, A: tower, a: flats, s: shop, f: factory };
