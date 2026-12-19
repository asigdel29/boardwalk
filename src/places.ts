// The large and rare places of the full city: works, airport, fun fair, sports grounds, the mountain, the garage, the track and the chess square.
import { BOARD, KERB, TILE, TRACK, trackHeight } from './city';
import { P } from './kit';
import type { Corner, Kit, Triple } from './kit';
import {
  archWindow, balustrade, banner, barrel, bench, bush, chessPiece, clock, columns, cornice, crate, door, flag, flowers, hydrant, lamp, lawn,
  pediment, pickets, railing, roof, roofPlant, roofTank, topiary, tree, walls, win,
} from './props';
import type { Builder } from './props';

/** Points on a circle, with the angle of each. */
const around = (count: number, radius: number): [number, number, number][] => Array.from({ length: count }, (_, i) => {
  const a = ((i + 0.5) / count) * Math.PI * 2;
  return [Math.sin(a) * radius, Math.cos(a) * radius, a];
});

/** Rows of seats that rise away from +z. */
function stand(k: Kit, length: number, rows: number): void {
  for (let i = 0; i < rows; i++) {
    k.box([0, 0, -i * 0.8], [length, 0.45 + i * 0.45, 0.8], P.plain, 1);
    k.box([0, 0.45 + i * 0.45, -i * 0.8 + 0.1], [length, 0.06, 0.4], P.planks, 1);
  }
  for (const s of [-1, 1]) k.beam([(s * length) / 2, 1.2, 0.3], [(s * length) / 2, 1.2 + rows * 0.45, -rows * 0.8], 0.04, P.plain, 0.02, 4);
  railing(k, 0, rows * 0.45, -rows * 0.8 + 0.3, length, 1);
}

/** Tall lattice mast with a frame of lights that looks along +z. */
function floodlight(k: Kit, x: number, z: number, height: number): void {
  k.loosely(() => {
    for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [0.35, 0.35], [-0.35, 0.35]]) k.beam([x + dx, 0, z + dz], [x + dx * 0.5, height, z + dz * 0.5], 0.05, P.plain, 0.02, 4);
    for (let i = 0; i < height / 1.2 - 1; i++) {
      const s = i % 2 ? 1 : -1;
      k.beam([x - s * 0.33, i * 1.2, z + 0.3], [x + s * 0.3, (i + 1) * 1.2, z + 0.3], 0.03, P.plain, 0.02, 4);
    }
    k.box([x, height, z], [2.6, 1.6, 0.3], P.plain, 0.02);
    for (let i = 0; i < 8; i++) k.round([x - 0.95 + (i % 4) * 0.63, height + 0.45 + Math.floor(i / 4) * 0.7, z + 0.2], 0.24, 0.16, 'z', P.plain, 1, 10);
  });
}

/** Fence of wire mesh between posts along x. */
function mesh(k: Kit, x: number, z: number, length: number, height: number): void {
  k.box([x, 0, z], [length, height, 0.04], P.mail, 1);
  const posts = Math.max(2, Math.round(length / 2.4) + 1);
  for (let i = 0; i < posts; i++) k.box([x - length / 2 + (i * length) / (posts - 1), 0, z], [0.1, height + 0.1, 0.1], P.plain, 0.02);
  k.box([x, height, z], [length, 0.07, 0.08], P.plain, 0.02);
}

/** Tapered chimney of brick with bands, a ladder and a smoke mark. */
function stack(k: Kit, x: number, z: number, height: number): void {
  k.box([x, 0, z], [3, 2.2, 3], P.ashlar, 1);
  k.tube([x, 2.2, z], 0.85, 1.25, height, P.brick, 1, 18);
  for (const t of [0.35, 0.7, 0.96]) k.tube([x, 2.2 + height * t, z], 1.28 - t * 0.36, 1.3 - t * 0.36, 0.4, P.checker, 1, 18);
  for (let i = 0; i < height / 1.1; i++) k.box([x, 2.6 + i * 1.1, z + 1.28 - (i * 0.42) / (height / 1.1)], [0.5, 0.06, 0.1], P.plain, 0.02);
  k.mark(x, height + 2.6, z);
}

/** Sports ground with mown stripes and a white border. */
function field(k: Kit, w: number, d: number, stripes: number): void {
  k.box([0, 0, 0], [w, 0.06, d], P.plain, 1);
  for (let i = 0; i < stripes; i++) k.box([0, 0.02, ((i + 0.5) / stripes - 0.5) * (d - 0.4)], [w - 0.4, 0.06, (d - 0.4) / stripes], P.grass, i % 2 ? 0.8 : 0.55);
}

const steelworks: Builder = (k, r) => {
  k.box([0, 0, 0], [23.6, 0.1, 23.6], P.cobble, 0.9);
  // Hall with a saw-tooth roof and glass on the steep sides.
  k.place(-2, 0, -3.5, 0, () => {
    k.box([0, 0, 0], [18, 7, 13], P.brick, 1);
    k.box([0, 0, 0], [18.3, 0.8, 13.3], P.ashlar, 1);
    walls(k, 18, 13, (span, reach, side) => {
      const count = Math.round(span / 3);
      for (let i = 0; i < count; i++) {
        const x = (i - (count - 1) / 2) * 3;
        if (side || Math.abs(x) > 4) archWindow(k, x, 1.6, reach + 0.02, 1.8, 3.6);
        k.box([x + 1.5, 0, reach + 0.1], [0.5, 7, 0.4], P.brick, 1);
      }
      k.box([0, 5.8, reach + 0.06], [span + 0.2, 0.3, 0.3], P.frieze, 1);
    });
    k.arch([0, 0, 6.55], 5.4, 5, 0.2, P.ashlar, 1);
    k.arch([0, 0, 6.62], 4.6, 4.5, 0.2, P.metal, 0.03);
    for (let i = 0; i < 4; i++) {
      const x = -6.75 + i * 4.5;
      k.reshape((c) => c.plate([0, 0, 0], [[-2.25, 0], [2.25, 0], [2.25, 2.6]], 13, P.siding, 0.8), (g) => g.translate(x, 7, 0));
      k.box([x + 2.2, 7.3, 0], [0.12, 2, 12], P.windows, 0.02);
      for (let j = 0; j < 7; j++) k.box([x + 2.28, 7.2, -5.4 + j * 1.8], [0.12, 2.2, 0.12]);
    }
    k.sign([0, 5.2, 6.9], 'GRAND BOARD STEEL', 11, 1.1);
  });
  for (const [i, x] of [[0, 9.6], [1, 9.6], [2, 5.6]]) stack(k, x, -9.5 + (i % 2) * 5, 15 + r(i) * 5);
  // Gantry crane over a yard of crates, and a conveyor that climbs to the hall.
  for (const s of [-1, 1]) for (const z of [5, 9.5]) {
    k.box([s * 5 + 3, 0, z], [0.4, 6.4, 0.4], P.metal, 0.03);
    k.beam([s * 5 + 3, 4.8, z], [s * 3.6 + 3, 6.4, z], 0.1, P.plain, 0.02, 4);
  }
  for (const z of [5, 9.5]) k.box([3, 6.4, z], [10.6, 0.6, 0.36], P.metal, 1);
  k.box([4.4, 7, 7.25], [0.9, 0.5, 5], P.stripes, 1);
  k.beam([4.4, 7, 7.25], [4.4, 3, 7.25], 0.04, P.plain, 0.02, 4);
  k.ring([4.4, 2.8, 7.25], 0.24, 0.07, 'z', P.plain, 0.02, 10);
  for (let i = 0; i < 9; i++) crate(k, -0.6 + (i % 4) * 2, i > 5 ? 1.3 : 0, 6 + Math.floor((i % 6) / 3) * 2, 1.3, i % 3 === 0);
  k.beam([-9, 0.8, 9], [-6, 6.4, 3.2], 0.36, P.planks, 1, 4);
  for (const t of [0.3, 0.65]) k.box([-9 + t * 3, 0, 9 - t * 5.8], [0.2, 0.8 + t * 5.4, 0.2], P.plain, 0.02);
  k.turned([-9.4, 0, 9.6], [[1.9, 0], [1.2, 0.9], [0, 1.7]], P.rock, 0.8, 10);
  for (let i = 0; i < 5; i++) barrel(k, -4.6 + (i % 3) * 0.9, 9.4 + Math.floor(i / 3) * 0.9, 1);
  return [[22, 20, 8]];
};

/** Parked biplane with its nose to +z. */
function biplane(k: Kit, x: number, z: number, turns: number): void {
  k.place(x, 0, z, turns, () => {
    k.reshape((c) => c.turned([0, 0, 0], [[0.08, 0], [0.3, 1], [0.55, 3.6], [0.58, 4.8], [0.46, 5.4], [0, 5.5]], P.metal, 1, 12), (g) => g.rotateX(Math.PI / 2 - 0.12).translate(0, 0.8, -3));
    for (const [y, w] of [[2.3, 8.6], [1, 7.6]]) k.box([0, y, 1], [w, 0.1, 1.2], P.stripes, 1);
    for (const sx of [-3.2, -1.4, 1.4, 3.2]) for (const dz of [0.6, 1.4]) k.beam([sx, 1, dz], [sx, 2.3, dz], 0.035, P.plain, 0.02, 4);
    k.box([0, 0.9, -2.7], [2.8, 0.08, 0.8], P.stripes, 1);
    k.box([0, 0.95, -2.7], [0.08, 1, 0.8], P.checker, 1);
    k.box([0, 0.6, 2.62], [0.16, 2, 0.06], P.plain, 1);
    k.round([0, 1.6, 2.6], 0.16, 0.3, 'z', P.plain, 0.02, 8);
    for (const s of [-1, 1]) {
      k.beam([s * 0.3, 1.1, 1.4], [s * 0.7, 0.34, 1.6], 0.05, P.plain, 0.02, 4);
      k.round([s * 0.76, 0.34, 1.6], 0.34, 0.14, 'x', P.plain, 0.02, 12);
    }
  });
}

const airport: Builder = (k) => {
  lawn(k, 31.6, 31.6);
  // Runway along x with piano keys, a centre line and lights.
  k.box([0, 0.06, 8.5], [31.6, 0.08, 9], P.cobble, 0.1);
  for (let i = 0; i < 9; i++) k.box([-12 + i * 3, 0.13, 8.5], [1.6, 0.03, 0.3], P.plain, 1);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box([s * 14.4, 0.13, 5.6 + i * 1.16], [1.8, 0.03, 0.6], P.plain, 1);
  for (let i = 0; i < 11; i++) for (const z of [3.7, 13.3]) k.turned([-15 + i * 3, 0.1, z], [[0.16, 0], [0.12, 0.2], [0.16, 0.26], [0, 0.42]], P.plain, 1, 8);
  // Terminal with a portico and a clock.
  k.place(-6, 0, -9, 0, () => {
    k.box([0, 0, 0], [17, 5, 8], P.ashlar, 1);
    walls(k, 17, 8, (span, reach) => {
      const count = Math.round(span / 2.4);
      for (let i = 0; i < count; i++) archWindow(k, (i - (count - 1) / 2) * 2.4, 0.7, reach + 0.02, 1.5, 3);
    });
    cornice(k, 5, 17, 8, 1);
    k.box([0, 5.6, 0], [8, 2.6, 6], P.plain, 1);
    cornice(k, 8.2, 8, 6, 0.8);
    k.sign([0, 6.2, 3.1], 'CASTLING AIR', 7, 1);
    columns(k, 8, 13, 0, 5.2, 4.2, 0.3);
    k.box([0, 4.3, 4.9], [14.4, 0.4, 2], P.frieze, 1);
    roofPlant(k, 5.7, 15, 6, (salt) => ((salt * 7) % 10) / 10);
  });
  // Control tower like a rook with a glass crown.
  k.place(8, 0, -8, 0, () => {
    k.box([0, 0, 0], [6, 3, 6], P.ashlar, 1);
    k.tube([0, 3, 0], 1.5, 2.1, 11, P.brick, 1, 18);
    for (let i = 0; i < 4; i++) k.ring([0, 4.6 + i * 2.4, 0], 2 - i * 0.12, 0.08, 'y', P.plain, 0.02, 18);
    k.tube([0, 14, 0], 2.9, 1.6, 0.9, P.plain, 1, 8);
    k.tube([0, 14.9, 0], 2.9, 2.5, 2, P.pane, 0.02, 8);
    for (const [x, z] of around(8, 2.75)) k.beam([x * 0.94, 14.9, z * 0.94], [x * 1.06, 16.9, z * 1.06], 0.07, P.plain, 1, 4);
    k.tube([0, 16.9, 0], 2.6, 3.2, 0.4, P.frieze, 1, 8);
    k.teeth([0, 17.3, 0], 4.2, 4.2, 0.6);
    k.beam([0, 17.3, 0], [0, 21, 0], 0.06, P.plain, 0.02, 5);
    k.ball([0, 21, 0], 0.18, P.plain, 0.02, 1, undefined, 8);
    door(k, 0, 0.2, 3.1, 1.2, 2.1);
  });
  // Hangar with a barrel roof.
  k.place(13, 0, 0, 3, () => {
    k.reshape((c) => c.plate([0, 0, 0], [[-3.6, 0], [3.6, 0], ...Array.from({ length: 9 }, (_, i): Corner => [Math.cos((i * Math.PI) / 8) * 3.6, 1.6 + Math.sin((i * Math.PI) / 8) * 2.6])], 5, P.siding, 1), (g) => g);
    k.box([0, 0, 2.5], [5.6, 2.9, 0.12], P.metal, 0.03);
    for (const x of [-1.4, 1.4]) k.box([x, 0, 2.62], [2.6, 2.8, 0.1], P.metal, 1);
  });
  biplane(k, -10, 0, 1);
  biplane(k, -1.5, 0.4, 2);
  biplane(k, 4, 8.5, 1);
  // Windsock.
  k.loosely(() => {
    k.tube([14.4, 0, 14.6], 0.05, 0.07, 5, P.plain, 0.02, 6);
    k.reshape((c) => c.tube([0, 0, 0], 0.18, 0.4, 2, P.stripes, 1, 12), (g) => g.rotateZ(Math.PI / 2 - 0.2).translate(14.2, 4.7, 14.6));
  });
  for (let i = 0; i < 4; i++) crate(k, 1.6 + i * 1.1, 0, -5.4, 0.8, true);
  return [[17, 10, 9, -6, -8], [6, 6, 20, 8, -8], [5.2, 7.4, 4, 13, 0]];
};

/** Striped tent with a scalloped rim, a ball on top and a counter. */
function tent(k: Kit, x: number, z: number, size: number, text?: string): void {
  k.place(x, 0, z, 0, () => {
    k.tube([0, 0, 0], size, size, 2.2, P.stripes, 1, 16);
    k.tube([0, 2.2, 0], 0.05, size * 1.2, size * 1.1, P.stripes, 1, 16);
    for (const [bx, bz] of around(16, size * 1.16)) k.ball([bx, 2.1, bz], size * 0.2, P.plain, bx * bz > 0 ? 1 : 0.02, 1, undefined, 7);
    k.ball([0, 2.3 + size * 1.1, 0], 0.2, P.plain, 1, 1, undefined, 8);
    k.arch([0, 0, size - 0.02], 1.4, 1.9, 0.2, P.plain, 0.02);
    if (text) k.sign([0, 2.6, size * 0.95], text, 2.4, 0.5);
  });
}

const funFair: Builder = (k) => {
  k.box([0, 0, 0], [31.6, 0.1, 31.6], P.cobble, 1);
  // Gate between two rooks.
  for (const s of [-1, 1]) chessPiece(k, 'rook', [s * 5, 0.1, 14.4], 0.95, s > 0);
  k.box([0, 4.6, 14.4], [8.6, 1.5, 0.4], P.checker, 1);
  k.sign([0, 4.75, 14.66], 'FUN FAIR', 6.6, 1.2);
  // Frame of the big wheel; the wheel itself turns and belongs to the scenery.
  k.place(-8, 0, -8, 0, () => {
    for (const z of [-1.5, 1.5]) for (const s of [-1, 1]) {
      k.beam([s * 4.6, 0, z], [0, 9.4, z], 0.22, P.metal, 1, 6);
      k.beam([s * 3, 3.2, z], [-s * 1, 7.4, z], 0.06, P.plain, 0.02, 4);
    }
    k.box([0, 3, 1.5], [6.4, 0.16, 0.16], P.plain, 0.02);
    k.box([0, 0.1, 0], [6, 0.5, 5], P.planks, 1);
    railing(k, 0, 0.6, 2.4, 6);
  });
  // Carousel with knights on poles.
  k.place(8.5, 0, -7, 0, () => {
    k.tube([0, 0.1, 0], 5, 5.2, 0.5, P.stripes, 1, 28);
    k.tube([0, 0.6, 0], 1, 1.2, 3.8, P.fluted, 1, 16);
    k.tube([0, 4.2, 0], 5.4, 5.4, 0.5, P.frieze, 1, 28);
    k.tube([0, 4.7, 0], 0.2, 5.5, 2.4, P.stripes, 1, 28);
    for (const [x, z] of around(20, 5.35)) k.ball([x, 4.2, z], 0.26, P.plain, Math.round(x * 3) % 2 ? 1 : 0.02, 1, undefined, 8);
    for (const [i, [x, z]] of around(10, 3.8).entries()) {
      k.tube([x, 0.6, z], 0.05, 0.05, 3.6, P.plain, 0.02, 6);
      chessPiece(k, 'knight', [x, 1.1 + (i % 3) * 0.3, z], 0.36, i % 2 === 0);
    }
    flag(k, 0, 7, 0, 2);
  });
  // Helter-skelter: a striped tower with a slide around it.
  k.place(9.5, 0, 6, 0, () => {
    k.tube([0, 0, 0], 1.2, 2, 11, P.stripes, 1, 18);
    k.tube([0, 11, 0], 1.7, 1.7, 0.3, P.plain, 1, 14);
    k.tube([0, 11.3, 0], 1.2, 1.2, 1.7, P.arcade, 1, 12);
    k.tube([0, 13, 0], 0.04, 1.8, 2.2, P.shingle, 0.35, 14);
    const spiral = (i: number, grow: number): Triple => [Math.sin(i * 0.42) * (2.7 - i * 0.02 + grow), 10.8 - i * 0.22, Math.cos(i * 0.42) * (2.7 - i * 0.02 + grow)];
    for (let i = 0; i < 48; i++) {
      k.beam(spiral(i, 0), spiral(i + 1, 0), 0.4, P.plain, 1, 4);
      k.beam(spiral(i, 0.46), spiral(i + 1, 0.46), 0.1, P.plain, 0.02, 4);
    }
  });
  // Small coaster that runs along the west and south sides.
  const track = (t: number): Triple => [-13.6 + Math.max(0, t - 20) * 0.95, 2.2 + Math.abs(Math.sin(t * 0.33)) * 4.4, Math.min(14 - (20 - t), 13.4)];
  for (let i = 0; i < 36; i++) {
    const [a, b] = [track(i), track(i + 1)];
    for (const o of [-0.4, 0.4]) {
      const side: Triple = i < 20 ? [o, 0, 0] : [0, 0, o];
      k.beam([a[0] + side[0], a[1], a[2] + side[2]], [b[0] + side[0], b[1], b[2] + side[2]], 0.07, P.plain, 0.02, 5);
    }
    k.box([a[0], a[1] - 0.1, a[2]], i < 20 ? [1, 0.08, 0.16] : [0.16, 0.08, 1], P.plain, 1);
    if (i % 2 === 0 && Math.abs(a[0]) > 4.5) for (const s of [-0.5, 0.5]) k.box(i < 20 ? [a[0] + s, 0, a[2]] : [a[0], 0, a[2] + s], [0.14, a[1], 0.14], P.plain, 1);
  }
  tent(k, -4, 8, 1.9, 'RIDES');
  tent(k, 2.6, 7.4, 1.5);
  tent(k, 1, -11, 2.2);
  for (const [x, z] of [[0, 1], [-4.5, 2.4], [4.5, 1.4], [14, 12]]) lamp(k, x, z, true);
  for (let i = 0; i < 7; i++) bench(k, -2 + (i % 4) * 2.4, i < 4 ? -1.4 : 4);
  for (const x of [-1.5, 3.5]) {
    k.loosely(() => {
      for (let i = 0; i < 6; i++) k.ball([x + Math.sin(i * 2) * 0.4, 2.4 + (i % 3) * 0.36, 11 + Math.cos(i * 2) * 0.4], 0.26, P.plain, i % 2 ? 1 : 0.02, 1.15, undefined, 9);
      for (let i = 0; i < 6; i++) k.beam([x, 0.8, 11], [x + Math.sin(i * 2) * 0.4, 2.2 + (i % 3) * 0.36, 11 + Math.cos(i * 2) * 0.4], 0.012, P.plain, 0.02, 3);
      k.box([x, 0, 11], [0.8, 0.8, 0.6], P.stripes, 1);
    });
  }
  return [[9.4, 3.6, 6, -8, -8], [9.4, 9.4, 7, 8.5, -7], [5, 5, 13, 9.5, 6], [3.4, 3.4, 4, -4, 8], [2.6, 2.6, 4, 2.6, 7.4], [4, 4, 4, 1, -11]];
};

const baseball: Builder = (k) => {
  field(k, 15.6, 15.6, 12);
  k.place(0, 0.08, 4.6, 0, () => {
    k.reshape((c) => c.box([0, 0, 0], [7.4, 0.04, 7.4], P.dirt, 1), (g) => g.rotateY(Math.PI / 4).translate(0, 0, -4));
    k.reshape((c) => c.box([0, 0.02, 0], [5, 0.04, 5], P.grass, 0.6), (g) => g.rotateY(Math.PI / 4).translate(0, 0, -4));
    for (const [x, z] of [[0, 0.6], [4.6, -4], [0, -8.6], [-4.6, -4]]) k.box([x, 0.06, z], [0.5, 0.08, 0.5]);
    k.turned([0, 0.03, -4], [[0.9, 0], [0.4, 0.16], [0, 0.18]], P.dirt, 1, 12);
    for (const s of [-1, 1]) k.beam([0, 0.08, 0.6], [s * 7.4, 0.08, -6.8], 0.05, P.plain, 1, 4);
  });
  for (const s of [-1, 1]) k.place(s * 4.4, 0, 7.4, 0, () => mesh(k, 0, 0, 6.4, 3));
  k.place(-6.2, 0, 2.8, 1, () => stand(k, 6, 4));
  k.place(6.2, 0, 2.8, 3, () => stand(k, 6, 4));
  // Scoreboard that shows a chess result.
  for (const x of [-2.4, 2.4]) k.box([x, 0, -7.3], [0.24, 3, 0.24], P.plain, 0.02);
  k.box([0, 2.2, -7.3], [6, 2.4, 0.3], P.plain, 0.02);
  for (let i = 0; i < 10; i++) k.box([-2.4 + i * 0.53, 2.6 + (i % 2) * 0.8, -7.1], [0.36, 0.5, 0.06], P.checker, 1);
  clock(k, 0, 5.1, -7.1, 0.5);
  for (const x of [-7.2, 7.2]) floodlight(k, x, -7.2, 8);
  return undefined;
};

const basketball: Builder = (k) => {
  k.box([0, 0, 0], [7.7, 0.08, 7.7], P.cobble, 0.6);
  k.box([0, 0.06, 0], [6, 0.06, 7], P.planks, 1);
  k.ring([0, 0.13, 0], 0.9, 0.04, 'y', P.plain, 0.02, 20);
  k.box([0, 0.12, 0], [6, 0.02, 0.08], P.plain, 0.02);
  for (const s of [-1, 1]) {
    k.box([0, 0.12, s * 2.6], [1.8, 0.02, 1.7], P.checker, 1);
    k.tube([0, 0, s * 3.5], 0.08, 0.1, 3.2, P.plain, 0.02, 8);
    k.box([0, 2.7, s * 3.3], [1.5, 1.05, 0.08], P.plain, 1);
    k.box([0, 2.85, s * 3.25], [0.5, 0.4, 0.1], P.plain, 0.02);
    k.ring([0, 2.86, s * 2.95], 0.25, 0.03, 'y', P.plain, 0.02, 12);
    k.tube([0, 2.46, s * 2.95], 0.24, 0.15, 0.4, P.mail, 1, 10);
    k.place(s * 3.7, 0, 0, 1, () => mesh(k, 0, 0, 7.4, 2.6));
  }
  k.ball([0.8, 0.3, 1.2], 0.17, P.stripes, 1, 1, undefined, 10);
  bench(k, 0, -3.75);
  return undefined;
};

const cabin: Builder = (k, r) => {
  lawn(k, 7.8, 7.8);
  k.place(0.2, 0, -0.8, 0, () => {
    for (let i = 0; i < 9; i++) {
      for (const z of [-2, 2]) k.round([0, 0.2 + i * 0.32, z], 0.18, 5.6, 'x', P.planks, 1, 9);
      for (const x of [-2.5, 2.5]) k.round([x, 0.36 + i * 0.32, 0], 0.18, 4.6, 'z', P.planks, 1, 9);
    }
    k.box([0, 0, 0], [5, 3, 4], P.planks, 0.5);
    roof(k, 3, 6.4, 5.4, 2.5, 0.35, P.planks, false);
    k.box([1.8, 0, -1], [1, 6.6, 1], P.ashlar, 1);
    k.mark(1.8, 6.8, -1);
    door(k, -0.9, 0.2, 2.22, 1, 2);
    win(k, 1.2, 1, 2.2, 1, 1, { shutters: true });
    k.box([0, 0, 2.9], [5.4, 0.2, 1.5], P.planks, 1);
    for (const x of [-2.5, 2.5]) k.box([x, 0.2, 3.5], [0.18, 2.4, 0.18]);
    k.box([0, 2.6, 3], [5.6, 0.14, 1.6], P.shingle, 0.4);
  });
  // Woodpile with an axe.
  for (let i = 0; i < 10; i++) k.round([-3.1, 0.2 + Math.floor(i / 4) * 0.3, -1.4 + (i % 4) * 0.34 + (Math.floor(i / 4) % 2) * 0.17], 0.16, 1, 'x', P.plain, i % 3 ? 1 : 0.5, 8);
  k.tube([-2.6, 0, 2], 0.3, 0.34, 0.5, P.planks, 1, 10);
  k.beam([-2.6, 0.5, 2], [-2.2, 1.2, 2.2], 0.03, P.plain, 0.02, 4);
  k.box([-2.64, 0.46, 2], [0.3, 0.2, 0.05], P.steel, 1);
  tree(k, 3, 2.8, 0.9 + r(1) * 0.3);
  return [[5.6, 5, 5]];
};

const lodge: Builder = (k) => {
  lawn(k, 15.6, 15.6);
  k.place(0, 0, -2, 0, () => {
    k.box([0, 0, 0], [12, 3.4, 8], P.ashlar, 1);
    k.box([0, 3.4, 0], [12.4, 3, 8.4], P.planks, 1);
    walls(k, 12, 8, (span, reach, side) => {
      for (const x of side % 2 ? [-2.4, 0, 2.4] : [-4.4, -2.2, 2.2, 4.4]) {
        archWindow(k, x, 1, reach + 0.02, 1.1, 1.9);
        win(k, x, 4.2, reach + 0.24, 1, 1.4, { shutters: true, flowers: true });
      }
      k.box([0, 3.3, reach + 0.3], [span + 1, 0.2, 1], P.planks, 1);
    });
    k.place(0, 0, 0, 1, () => roof(k, 6.4, 10.4, 14.4, 5.6, 0.35, P.planks, false));
    for (const x of [-1.6, 0, 1.6]) win(k, x, 7.2, 4.4, 1, 1.4);
    k.place(0, 3.5, 4.9, 0, () => balustrade(k, 0, 0, 0, 12));
    k.sign([0, 5.9, 4.6], 'ROYAL LODGE', 4.4, 0.6);
    // Crossed antlers under the ridge.
    for (const s of [-1, 1]) {
      k.beam([0, 10, 5.3], [s * 1.2, 10.9, 5.4], 0.07, P.plain, 1, 5);
      for (const t of [0.4, 0.7, 1]) k.beam([s * 1.2 * t, 10 + 0.9 * t, 5.4], [s * (1.2 * t + 0.2), 10.6 + 0.9 * t, 5.4], 0.05, P.plain, 1, 4);
    }
    for (const x of [-4.6, 4.6]) {
      k.box([x, 0, -2.4], [1.3, 12, 1.3], P.ashlar, 1);
      k.mark(x, 12.4, -2.4);
    }
    door(k, 0, 0.3, 4.1, 1.8, 2.6);
  });
  for (const s of [-1, 1]) {
    tree(k, s * 6.4, 5.6, 1.5);
    tree(k, s * 6.9, -6.8, 1.7);
    k.place(s * 3.6, 0, 5.6, 0, () => bench(k, 0, 0));
  }
  for (let i = 0; i < 4; i++) k.box([0, 0, 3.4 + i * 0.4], [3.4, 0.5 - i * 0.12, 0.4]);
  return [[12.6, 8.6, 9, 0, -2]];
};

const mountain: Builder = (k) => {
  lawn(k, 23.6, 23.6);
  // Layers of rock with a path that winds to the summit, where a king stands.
  const layers: [number, number, number][] = [[9.6, 0, 4.2], [7.6, 3.6, 4], [5.6, 7, 4], [3.6, 10.4, 4.2], [2, 14, 3.4]];
  for (const [radius, y, height] of layers) {
    k.turned([0, y, 0], [[radius, 0], [radius * 0.94, height * 0.5], [radius * 0.82, height * 0.86], [radius * 0.6, height], [0, height]], P.rock, 1, 11);
  }
  const path = (i: number): Triple => {
    const t = i / 90;
    const radius = 9.3 * (1 - t) + 1.2;
    return [Math.sin(i * 0.2) * radius, 1 + t * 15.6, Math.cos(i * 0.2) * radius];
  };
  for (let i = 0; i < 90; i++) {
    k.beam(path(i), path(i + 1), 0.5, P.planks, 1, 4);
    if (i % 4 === 0) {
      const [x, y, z] = path(i);
      k.beam([x * 1.05, y, z * 1.05], [x * 1.05, y + 1.2, z * 1.05], 0.05, P.plain, 0.02, 4);
    }
  }
  chessPiece(k, 'king', [0, 17, 0], 0.9, false);
  for (const [i, [x, z]] of around(13, 10.4).entries()) tree(k, x, z, 0.9 + (i % 4) * 0.25);
  for (const [x, z] of around(7, 6.6)) k.place(x, 6.6, z, 0, () => tree(k, 0, 0, 0.7));
  // Sign at the trailhead and a tent.
  for (const s of [-1, 1]) k.box([s * 2.2, 0, 10.9], [0.2, 2.8, 0.2], P.planks, 1);
  k.sign([0, 1.9, 10.9], 'MOUNT CAISSA', 4.4, 0.8);
  k.gable([7.6, 0, 8.6], [2.6, 1.7, 2], P.stripes, 1, P.plain, 0.02);
  return [[17, 17, 12]];
};

const football: Builder = (k) => {
  field(k, 15.6, 15.6, 10);
  for (let i = 0; i < 9; i++) k.box([0, 0.1, -5.6 + i * 1.4], [10.4, 0.02, 0.09]);
  for (const x of [-5.2, 5.2]) k.box([x, 0.1, 0], [0.12, 0.02, 14.4]);
  k.ring([0, 0.11, 0], 1.8, 0.05, 'y', P.plain, 1, 24);
  for (const s of [-1, 1]) {
    k.box([0, 0.1, s * 6.4], [10.4, 0.03, 1.3], P.checker, 1);
    k.beam([0, 0, s * 7.5], [0, 2.4, s * 7.2], 0.1, P.plain, 1, 8);
    k.box([0, 2.4, s * 7.2], [4.2, 0.14, 0.14]);
    for (const x of [-2.1, 2.1]) k.beam([x, 2.4, s * 7.2], [x, 6.4, s * 7.2], 0.06, P.plain, 1, 6);
    k.place(s * 6.5, 0, 0, s > 0 ? 3 : 1, () => stand(k, 12, 3));
    for (const z of [-7.2, 7.2]) floodlight(k, s * 7.3, z, 9);
  }
  return undefined;
};

const stadium: Builder = (k) => {
  k.box([0, 0, 0], [23.6, 0.1, 23.6], P.cobble, 1);
  // Oval arena: an arcade of two floors outside, steps inside.
  const squash = (draw: (c: Kit) => void): void => k.reshape(draw, (g) => g.scale(1, 1, 0.86));
  squash((c) => {
    c.turned([0, 0, 0], [[11.2, 0], [11.2, 8.4], [11.5, 8.6], [11.5, 9.2], [10.9, 9.2], [6.6, 1.2], [6.4, 1.2], [6.4, 0.2]], P.plain, 1, 48);
    for (let i = 0; i < 9; i++) c.ring([0, 1.5 + i * 0.88, 0], 6.9 + i * 0.46, 0.07, 'y', P.plain, 0.02, 48);
    c.tube([0, 0.1, 0], 6.4, 6.4, 0.2, P.checker, 1, 36);
    c.ring([0, 4.3, 0], 11.3, 0.16, 'y', P.plain, 1, 48);
    c.ring([0, 8.2, 0], 11.3, 0.16, 'y', P.plain, 1, 48);
  });
  for (const [i, [x, z, a]] of around(32, 11.2).entries()) {
    k.reshape((c) => {
      for (const y of [0.3, 4.6]) {
        c.arch([0, y, 0], 1.5, 3.2, 0.24, P.ashlar, 1);
        c.arch([0, y, 0.06], 1.1, 2.9, 0.24, P.plain, 0.02);
        c.tube([1.1, y, 0.1], 0.14, 0.16, 3.5, P.plain, 1, 8);
      }
      if (i % 4 === 0) c.beam([0, 9.2, -0.2], [0, 12.4, -0.2], 0.05, P.plain, 0.02, 5);
      if (i % 4 === 0) c.plate([0.7, 11.8, -0.2], [[-0.7, -0.4], [0.7, 0], [-0.7, 0.5]], 0.04, i % 8 ? P.checker : P.stripes, 1);
    }, (g) => g.rotateY(Math.atan2(Math.sin(a), Math.cos(a) / 0.86)).translate(x, 0, z * 0.86));
  }
  k.box([0, 0, 9.7], [6.4, 6.4, 1.6], P.ashlar, 1);
  k.arch([0, 0.1, 10.5], 2.8, 4, 0.2, P.door, 0.02);
  k.sign([0, 4.8, 10.6], 'THE ARENA', 5.4, 1);
  pediment(k, 6.4, 9.7, 6.8, 1.6, 1.8);
  for (const s of [-1, 1]) {
    chessPiece(k, s < 0 ? 'queen' : 'king', [s * 4.4, 0.1, 11], 0.6, s > 0);
    for (const z of [-10.8, 10.8]) floodlight(k, s * 10.8, z, 13);
  }
  return [[22, 19, 9]];
};

const office: Builder = (k, r) => {
  k.box([0, 0, 0], [7.8, 0.14, 7.8], P.cobble, 1);
  k.box([0, 0, -0.4], [6.2, 11, 5.6], P.ashlar, 1);
  k.place(0, 0, -0.4, 0, () => {
    walls(k, 6.2, 5.6, (span, reach, side) => {
      for (let f = 1; f < 4; f++) for (const x of [-1.8, 0, 1.8]) win(k, x, 0.9 + f * 2.6, reach + 0.02, 1, 1.5);
      if (side) for (const x of [-1.5, 1.5]) archWindow(k, x, 0.8, reach + 0.02, 1.2, 1.9);
      k.box([0, 3.1, reach + 0.04], [span + 0.2, 0.26, 0.24], P.frieze, 1);
    });
    cornice(k, 11, 6.2, 5.6, 0.9);
    roofPlant(k, 11.8, 5, 4.4, r);
    door(k, 0, 0.2, 2.86, 1.5, 2.3);
    k.sign([0, 2.75, 2.95], 'PAWN & PARTNERS', 4.8, 0.42);
  });
  for (const s of [-1, 1]) topiary(k, s * 2.4, 3.2, 1);
  return [[6.4, 6.2, 11]];
};

const skyscraper: Builder = (k, r) => {
  k.box([0, 0, 0], [15.6, 0.14, 15.6], P.cobble, 1);
  // Steps of an art deco tower, with fins between the windows.
  const steps: [number, number, number][] = [[12.6, 0, 8], [10.2, 8, 12], [7.8, 20, 11], [5.4, 31, 7]];
  for (const [i, [w, y, h]] of steps.entries()) {
    k.box([0, y, 0], [w, h, w], P.plain, 1);
    k.place(0, y, 0, 0, () => walls(k, w, w, (span, reach) => {
      const bays = Math.round(span / 1.7);
      for (let b = 0; b < bays; b++) {
        const x = (b - (bays - 1) / 2) * 1.7;
        k.box([x, 0.6, reach], [0.9, h - 1.2, 0.08], P.windows, 0.02);
        for (let f = 0; f < Math.floor(h / 2.4); f++) k.box([x, 1 + f * 2.4, reach + 0.05], [0.96, 0.5, 0.1], P.frieze, 1);
      }
      for (let b = 0; b <= bays; b++) k.box([(b - bays / 2) * 1.7, 0, reach + 0.12], [0.3, h + 0.7, 0.34]);
      k.box([0, h - 0.5, reach + 0.08], [span, 0.5, 0.3], P.checker, 1);
    }));
    if (i) for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turned([(sx * steps[i - 1][0]) / 2 - sx * 0.6, y, (sz * steps[i - 1][0]) / 2 - sz * 0.6], [[0.4, 0], [0.3, 0.8], [0.45, 1], [0, 2]], P.plain, 1, 10);
  }
  k.tube([0, 38, 0], 1.8, 2.6, 2, P.frieze, 1, 8);
  chessPiece(k, 'king', [0, 40, 0], 1.1, r(1) < 0.5);
  k.sign([0, 6.4, 6.5], 'ROOK TOWER', 6, 0.9, false);
  k.arch([0, 0.1, 6.4], 4.2, 5.4, 0.3, P.ashlar, 1);
  k.arch([0, 0.1, 6.5], 3.4, 4.8, 0.3, P.door, 0.02);
  for (const s of [-1, 1]) {
    k.loosely(() => banner(k, s * 4.2, 7, 6.6, 1.2, 4.4, s > 0));
    lamp(k, s * 6.8, 6.8, true);
    topiary(k, s * 5, 7.1, 1.1);
  }
  return [[12.8, 12.8, 36]];
};

/** Frame with two swings. */
function swings(k: Kit, x: number, z: number): void {
  for (const s of [-1, 1]) for (const d of [-1, 1]) k.beam([x + s * 1.7, 0, z + d * 0.8], [x + s * 1.5, 2.4, z], 0.07, P.plain, 0.02, 6);
  k.round([x, 2.4, z], 0.07, 3.3, 'x', P.stripes, 1, 8);
  for (const [i, s] of [-0.7, 0.7].entries()) {
    const push = i ? 0.5 : -0.3;
    for (const e of [-0.22, 0.22]) k.beam([x + s + e, 2.4, z], [x + s + e, 0.6, z + push], 0.015, P.plain, 0.02, 3);
    k.box([x + s, 0.56, z + push], [0.5, 0.06, 0.24], P.planks, 1);
  }
}

/** Rook with a slide that comes out of it. */
function rookSlide(k: Kit, x: number, z: number, size: number): void {
  k.place(x, 0, z, 0, () => {
    k.tube([0, 0, 0], size * 0.5, size * 0.6, size * 1.3, P.ashlar, 1, 14);
    k.tube([0, size * 1.3, 0], size * 0.72, size * 0.5, size * 0.2, P.plain, 1, 14);
    k.teeth([0, size * 1.5, 0], size * 1.2, size * 1.2, size * 0.22);
    k.arch([0, size * 1.3, size * 0.6], size * 0.5, size * 0.5, 0.1, P.plain, 0.02);
    for (const s of [-1, 1]) k.beam([s * 0.34, size * 1.3, size * 0.6], [s * 0.34, 0.3, size * 2.1], 0.07, P.plain, 0.02, 5);
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.5) / 8;
      k.box([0, size * 1.3 * (1 - t) + 0.2 * t, size * (0.6 + 1.5 * t)], [0.66, 0.08, size * 0.26], P.plain, 1);
    }
  });
}

/** Sand pit with castles. */
function sandPit(k: Kit, x: number, z: number, size: number): void {
  k.box([x, 0, z], [size, 0.3, size], P.planks, 1);
  k.box([x, 0.12, z], [size - 0.4, 0.2, size - 0.4], P.dirt, 1);
  for (const [dx, dz, s] of [[-0.3, 0.2, 0.5], [0.3, -0.3, 0.36]]) {
    k.tube([x + dx * size * 0.6, 0.3, z + dz * size * 0.6], s * 0.6, s * 0.8, s, P.plain, 0.6, 10);
    k.teeth([x + dx * size * 0.6, 0.3 + s, z + dz * size * 0.6], s * 1.1, s * 1.1, s * 0.24, P.plain, 0.6);
  }
}

const playground: Builder = (k) => {
  lawn(k, 15.6, 15.6);
  k.tube([0, 0.1, 0], 6, 6, 0.06, P.dirt, 1, 28);
  rookSlide(k, 0, -3.4, 2.6);
  swings(k, -4.4, 3);
  swings(k, 4.4, 3);
  sandPit(k, -4.8, -4.6, 3);
  // Roundabout, a seesaw and a spring horse.
  k.tube([4.6, 0.3, -4.4], 1.4, 1.4, 0.14, P.stripes, 1, 18);
  for (const [x, z] of around(6, 1.2)) k.beam([4.6 + x, 0.4, -4.4 + z], [4.6 + x * 0.3, 1.2, -4.4 + z * 0.3], 0.04, P.plain, 0.02, 5);
  k.beam([-1.6, 0.4, 5.6], [1.6, 0.9, 5.6], 0.14, P.planks, 1, 4);
  k.gable([0, 0, 5.6], [0.4, 0.6, 0.6], P.plain, 0.02);
  for (const s of [-1, 1]) {
    k.tube([s * 1.9, 0, 2.2], 0.08, 0.14, 0.5, P.stripes, 1, 8);
    chessPiece(k, 'knight', [s * 1.9, 0.5, 2.2], 0.34, s > 0);
    tree(k, s * 6.8, -6.9, 1.3);
    bench(k, s * 6.6, 6.8);
  }
  k.place(0, 0, 7.6, 0, () => pickets(k, 0, 15, 3));
  return undefined;
};

const playgroundSmall: Builder = (k) => {
  lawn(k, 7.8, 7.8);
  k.box([0, 0.06, 0], [6.6, 0.08, 6.6], P.dirt, 1);
  rookSlide(k, -2, -2.4, 1.5);
  swings(k, 1.6, 2);
  sandPit(k, 2.1, -2, 2);
  bench(k, -2.6, 3.3);
  return undefined;
};

const garage: Builder = (k) => {
  k.box([0, 0, 0], [7.8, 0.1, 7.8], P.cobble, 1);
  k.place(0, 0, -1.4, 0, () => {
    k.box([0, 0, 0], [7.4, 4, 4.6], P.brick, 1);
    k.box([0, 0, 0], [7.6, 0.4, 4.8], P.ashlar, 1);
    k.box([0, 4, 1.8], [7.6, 1.5, 1.2], P.siding, 1);
    k.sign([0, 4.14, 2.46], "ANU'S GARAGE", 6.8, 1.15);
    cornice(k, 5.5, 7.4, 1.3, 0.5);
    // Open door: a dark shop with a bike on a lift, tools on the wall and a lamp.
    k.box([-1.3, 0.1, 2.28], [4, 3.2, 0.12], P.plain, 0.02);
    k.box([-1.3, 3.1, 2.4], [4.2, 0.5, 0.2], P.stripes, 1);
    for (const [i, x] of [-2.9, -2.4, -1.9, -0.6, -0.1, 0.3].entries()) {
      k.beam([x, 2.1, 2.38], [x, 2.7, 2.38], 0.035, P.plain, 1, 4);
      if (i % 2) k.ring([x, 2.06, 2.38], 0.09, 0.03, 'z', P.plain, 1, 8);
      else k.box([x, 2.62, 2.38], [0.24, 0.12, 0.05], P.plain, 1);
    }
    for (const x of [-2.2, -0.5]) {
      k.ring([x, 0.85, 2.4], 0.4, 0.07, 'z', P.plain, 1, 16);
      for (let i = 0; i < 4; i++) k.beam([x - Math.cos(i * 0.785) * 0.38, 0.85 - Math.sin(i * 0.785) * 0.38, 2.4], [x + Math.cos(i * 0.785) * 0.38, 0.85 + Math.sin(i * 0.785) * 0.38, 2.4], 0.015, P.plain, 1, 3);
    }
    for (const [a, b] of [[[-2.2, 0.85], [-1.6, 1.4]], [[-1.6, 1.4], [-0.9, 1.45]], [[-0.9, 1.45], [-0.5, 0.85]], [[-1.6, 0.8], [-2.2, 0.85]], [[-1.6, 0.8], [-0.95, 1.4]], [[-0.9, 1.45], [-0.98, 1.75]]]) k.beam([a[0], a[1], 2.4], [b[0], b[1], 2.4], 0.05, P.plain, 1, 5);
    win(k, 2.3, 1.2, 2.32, 1.6, 1.4);
    k.tube([2.8, 4, -1], 0.24, 0.24, 2.2, P.metal, 1, 8);
    roofTank(k, -2, 4, -1, 0.7);
  });
  // Pump, tyres, drums and a spare exhaust.
  k.loosely(() => {
    k.box([3.2, 0.1, 2.8], [0.6, 1.5, 0.45], P.stripes, 1);
    k.ball([3.2, 1.95, 2.8], 0.34, P.plain, 1, 1, undefined, 12);
    k.round([3.2, 1.3, 3.04], 0.18, 0.05, 'z', P.plain, 0.02, 12);
    for (let i = 0; i < 6; i++) k.beam([3.5 + Math.sin(i * 0.5) * 0.16, 1.3 - i * 0.18, 2.8], [3.5 + Math.sin(i * 0.5 + 0.5) * 0.16, 1.12 - i * 0.18, 2.8], 0.03, P.plain, 0.02, 4);
  });
  for (let i = 0; i < 9; i++) k.ring([-3.3 + Math.floor(i / 5) * 0.9, 0.2 + (i % 5) * 0.17, 2], 0.3, 0.1, 'y', P.plain, i === 4 ? 1 : 0.02, 12);
  barrel(k, 2.2, 1.6, 0.9);
  barrel(k, 1.4, 1.5, 0.9);
  hydrant(k, -3.4, 3.5);
  return [[7.4, 4.8, 5]];
};

const track: Builder = (k, r, lot) => {
  const from = (lot.y - TRACK.from) * TILE;
  const side = (x: number): number => Math.min(1, Math.max(0, (3.6 - Math.abs(x)) / 0.9));
  k.ground([0, 0.01, 0], TILE, TILE, 0.4, (x, z) => trackHeight(from + z + TILE / 2) * side(x), P.dirt, 1);
  k.box([0, -3, 0], [TILE, 3, TILE], P.dirt, 1);
  for (const s of [-1, 1]) {
    // Tyre walls and hay bales along the edges, with gaps for walkers.
    for (let i = 0; i < 7; i++) {
      const z = -3.4 + i * 1.14;
      const pick = r(i * 3 + s);
      if (pick < 0.4) for (let j = 0; j < 2; j++) k.ring([s * 3.8, 0.14 + j * 0.2, z], 0.3, 0.11, 'y', P.plain, (i + j) % 2 ? 1 : 0.02, 11);
      else if (pick < 0.55) k.box([s * 3.8, 0, z], [0.6, 0.55, 1], P.stripes, 1);
    }
    k.loosely(() => {
      k.beam([s * 3.95, 0, 2], [s * 3.95, 2.6, 2], 0.04, P.plain, 0.02, 4);
      k.plate([s * 3.95 - s * 0.5, 2.2, 2], [[-0.5, -0.4], [0.5, -0.4], [0.5, 0.4], [-0.5, 0.4]], 0.03, P.checker, 1);
    });
  }
  if (lot.y !== TRACK.from && lot.y !== TRACK.to) return undefined;
  const z = lot.y === TRACK.from ? -3.4 : 3.4;
  for (const s of [-1, 1]) {
    k.box([s * 3.6, 0, z], [0.5, 4.4, 0.5], P.checker, 1);
    chessPiece(k, 'knight', [s * 3.6, 4.4, z], 0.4, s > 0);
  }
  k.loosely(() => {
    for (const turn of [0, 2]) k.place(0, 3.6, z, turn, () => k.sign([0, 0, 0.1], 'DIRT MILE', 6.8, 0.9));
  });
  return undefined;
};

/** Public square with the giant board; its sides follow the compass, with the white pieces in the south. */
const chessSquare: Builder = (k) => {
  const { square } = BOARD;
  const floor = BOARD.floor - KERB;
  const reach = square * 4;
  k.box([0, 0, 0], [23.8, 0.08, 23.8], P.cobble, 1);
  k.box([0, 0, 0], [reach * 2 + 1.6, floor - 0.02, reach * 2 + 1.6], P.ashlar, 1);
  k.box([0, 0, 0], [reach * 2 + 1, floor - 0.005, reach * 2 + 1], P.plain, 0.02);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const black = (i + j) % 2 === 1;
      k.box([(i - 3.5) * square, 0, (j - 3.5) * square], [square, floor, square], black ? P.darkMarble : P.lightMarble, black ? 0 : 1);
    }
  }
  // Corner towers with lamps, and stands for the public on the west and the north side.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    k.loosely(() => {
      k.tube([x * 10.9, 0, z * 10.9], 0.7, 0.85, 2.6, P.ashlar, 1, 14);
      k.tube([x * 10.9, 2.6, z * 10.9], 1, 0.7, 0.3, P.plain, 1, 14);
      k.teeth([x * 10.9, 2.9, z * 10.9], 1.8, 1.8, 0.34);
      flag(k, x * 10.9, 2.9, z * 10.9, 3.4);
    });
  }
  k.place(-11, 0, 0, 1, () => stand(k, 14, 2));
  for (const x of [-6, 0, 6]) k.place(x, 0, -11, 0, () => bench(k, 0, 0));
  for (const s of [-1, 1]) {
    topiary(k, 10.9, s * 7.4, 1.2);
    flowers(k, s * 5.4, 11, 4, 1);
    lamp(k, 10.9, s * 4, true);
    bush(k, s * 9, -11, 1);
  }
  // Gate on the east side.
  k.place(11.2, 0, 0, 1, () => {
    for (const s of [-1, 1]) chessPiece(k, 'pawn', [s * 2.4, 0, 0], 0.62, s > 0);
    k.loosely(() => {
      for (const s of [-1, 1]) k.box([s * 3.4, 0, 0], [0.24, 4, 0.24], P.plain, 0.02);
      k.box([0, 3.9, 0], [7.4, 0.2, 0.4], P.frieze, 1);
    });
    for (const turn of [0, 2]) k.place(0, 3.1, 0, turn, () => k.sign([0, 0, 0.06], 'THE SQUARE', 5, 0.8));
  });
  return undefined;
};

/** Poster on posts with a catwalk and lamps, front to +z. */
export function billboard(k: Kit, text: string, black: boolean): void {
  k.loosely(() => {
    for (const x of [-2.4, 0, 2.4]) {
      k.box([x, 0, -0.2], [0.2, 5.4, 0.2], P.plain, 0.02);
      k.beam([x, 0, -1.2], [x, 3.6, -0.2], 0.06, P.plain, 0.02, 4);
    }
    k.box([0, 2.2, 0], [7, 3.2, 0.14], P.plain, 1);
    k.box([0, 2.36, 0.04], [6.7, 2.88, 0.14], P.checker, 1);
    k.sign([0, 3, 0.1], text, 6.2, 1.6, black);
    k.box([0, 2.1, 0.5], [7, 0.08, 0.8], P.planks, 1);
    for (const x of [-2.2, 0, 2.2]) {
      k.beam([x, 2.2, 0.8], [x, 2.5, 1], 0.03, P.plain, 0.02, 4);
      k.tube([x, 2.44, 1], 0.06, 0.18, 0.2, P.plain, 0.02, 8);
    }
  });
}

/** Builders by their map letter. */
export const PLACES: Record<string, Builder> = {
  K: steelworks, E: airport, R: funFair, B: baseball, k: basketball, n: cabin, l: lodge, r: mountain, N: football, Q: stadium,
  q: office, D: skyscraper, y: playground, z: playgroundSmall, G: garage, x: track, X: chessSquare,
};
