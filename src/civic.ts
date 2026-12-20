// The public buildings of the city: the town hall, the schools, the services, the mall and the places where people meet.
import { P } from './kit';
import type { Corner, Kit, Triple } from './kit';
import {
  CORNERS, archWindow, around, awning, balustrade, banner, bench, body, bush, cafeTable, chessPiece, chessTable, clock, column, columns, cornice, cross, door,
  flag, fountain, frontGable, hydrant, lamp, lawn, pediment, quoins, railing, roof, roofPlant, spread, topiary, tree, walls, win,
} from './props';
import type { Builder } from './props';

/** Fire station with two gates and a lookout tower. */
const fireStation: Builder = (k) => {
  k.place(0, 0, -0.4, 0, () => {
    body(k, 7, 5.6, 5.6, P.brick, 0.4);
    walls(k, 7, 5.6, (span, reach, side) => {
      for (const x of [-2.1, 0, 2.1]) archWindow(k, x * (span / 7), 3.95, reach + 0.02, 0.84, 1.1);
      k.box([0, 3.02, reach], [span + 0.1, 0.18, 0.2]);
      if (side) win(k, 0, 0.9, reach + 0.02, 1.1, 1.4);
    });
    cornice(k, 5.6, 7, 5.6, 0.7);
    k.teeth([0, 6.3, 0], 7.2, 5.8, 0.6, P.ashlar);
    for (const x of [-0.85, 2.05]) {
      k.arch([x, 0, 2.82], 2.5, 3, 0.16, P.ashlar);
      k.arch([x, 0, 2.88], 2.1, 2.7, 0.16, P.door, 0.02);
      for (const s of [-1, 1]) k.ball([x + s * 0.2, 1.2, 3], 0.07, P.plain, 1, 1, 6);
    }
    k.sign([0, 3.22, 2.86], 'FIRE STATION', 4.6, 0.48);
  });
  // Lookout tower with a bell.
  k.box([-2.4, 0, -2], [2.3, 10, 2.3], P.brick);
  k.place(-2.4, 0, -2, 0, () => {
    walls(k, 2.3, 2.3, (_span, reach) => {
      k.arch([0, 7.6, reach], 1.1, 1.9, 0.1, P.plain, 0.02);
      k.box([0, 7.4, reach + 0.1], [1.4, 0.14, 0.3]);
    });
    k.turned([0, 7.9, 0], [[0.5, 0], [0.4, 0.3], [0.3, 0.8], [0, 1]], P.plain, 1, 12);
    k.box([0, 10, 0], [2.8, 0.3, 2.8], P.frieze);
    k.teeth([0, 10.3, 0], 2.8, 2.8, 0.5);
    k.tube([0, 10.3, 0], 0.02, 1.3, 2, P.shingle, 0.4, 4);
    flag(k, 0, 12.2, 0, 2.2);
  });
  hydrant(k, 3.3, 3.4);
  for (let i = 0; i < 3; i++) k.ring([3.2, 0.5 + i * 0.1, 2.7], 0.28, 0.05, 'y', P.plain, 1, 12);
  return [[7, 5.6, 9]];
};

/** Police station with bars in front of its windows. */
const police: Builder = (k) => {
  k.place(0, 0, -0.7, 0, () => {
    k.box([0, 0, 0], [6.8, 5, 5], P.ashlar);
    walls(k, 6.8, 5, (span, reach, side) => {
      for (const x of side ? [-1.4, 1.4] : [-2.4, 2.4]) {
        archWindow(k, x, 1, reach + 0.02, 0.9, 1.6);
        win(k, x, 3.35, reach + 0.02, 0.8, 0.95);
        // Bars in front of the glass.
        for (const dx of [-0.24, 0, 0.24]) k.box([x + dx, 3.35, reach + 0.14], [0.04, 0.95, 0.04]);
      }
      k.box([0, 2.95, reach], [span + 0.1, 0.16, 0.18]);
    });
    cornice(k, 5, 6.8, 5, 0.7);
    roofPlant(k, 5.7, 6, 4.4, () => 0.2);
  });
  k.box([0, 0, 2.6], [4.4, 0.16, 2]);
  k.box([0, 0.16, 2.5], [4, 0.16, 1.7]);
  columns(k, 4, 3.4, 0.32, 3, 2.9, 0.2);
  k.box([0, 3.2, 2.5], [4.2, 0.6, 1.6], P.frieze);
  k.sign([0, 3.24, 3.3], 'POLICE', 2.4, 0.5);
  pediment(k, 3.8, 2.5, 4.4, 1, 1.6);
  door(k, 0, 0.32, 1.82, 1.3, 2.1, false);
  for (const x of [-2.9, 2.9]) lamp(k, x, 3.4);
  flag(k, 0, 5.7, -0.6, 4);
  return [[6.8, 5.6, 5.4]];
};

/** Clock tower of the school, over its door. */
function clockTower(k: Kit): void {
  k.box([0, 0, 0], [3.3, 10.4, 3.3], P.brick);
  walls(k, 3.3, 3.3, (span, reach, side) => {
    quoins(k, span, reach, [0.44, 10.4, 0.2]);
    // The hall hides the back.
    if (side === 2) return;
    clock(k, 8.5, reach + 0.06, 1.05);
    archWindow(k, 0, 4.6, reach + 0.02, 1, 2);
  });
  cornice(k, 10.4, 3.3, 3.3, 0.6);
  for (const [x, z] of CORNERS) k.tube([x * 1.5, 11, z * 1.5], 0, 0.24, 1, P.plain, 1, 8);
  k.tube([0, 11, 0], 0.05, 2.3, 3.6, P.shingle, 0.4, 4);
  flag(k, 0, 14.5, 0, 2.4);
  door(k, 0, 0.3, 1.67, 1.5, 2.4);
  k.sign([0, 3.4, 1.8], 'OPENING SCHOOL', 3.1, 0.5);
}

/** Two swings, and a hopscotch board in front of them. */
function playYard(k: Kit): void {
  for (const [s, z] of CORNERS) k.beam([s * 1.5, 0, z * 0.5], [s * 1.5, 2.2, 0], 0.06, P.plain, 0.02);
  k.beam([-1.6, 2.2, 0], [1.6, 2.2, 0], 0.07, P.plain, 0.02);
  for (const x of [-0.8, 0.5]) {
    for (const s of [-0.2, 0.2]) k.beam([x + s, 2.2, 0], [x + s, 0.55, 0.2], 0.02, P.plain, 0.02, 4);
    k.box([x, 0.5, 0.2], [0.56, 0.06, 0.24]);
  }
  k.box([0, 0, 1.6], [3.2, 0.03, 0.8], P.checker);
}

/** School with a clock tower and a yard to play in. */
const school: Builder = (k) => {
  k.place(0, 0, -1, 0, () => {
    body(k, 13, 5.6, 6.4, P.brick);
    walls(k, 13, 6.4, (span, reach, side) => {
      for (const x of side % 2 ? [-2, 0, 2] : [-5.4, -3.8, -2.2, 2.2, 3.8, 5.4]) {
        win(k, x, 1, reach + 0.02, 0.96, 1.4);
        archWindow(k, x, 3.5, reach + 0.02, 0.9, 1.5);
      }
      k.box([0, 2.9, reach], [span + 0.1, 0.18, 0.2]);
      quoins(k, span, reach, [0.5, 5.6, 0.2]);
    });
    roof(k, 5.6, 13.9, 7.4, 2.8, 0.4, P.brick, true);
  });
  k.place(0, 0, 2.2, 0, () => clockTower(k));
  lawn(k, 4.6, 4, -5.2, 5.4);
  k.place(5, 0, 5.4, 0, () => playYard(k));
  tree(k, -6, 5.8, 1);
  tree(k, -4.2, 4.6, 0.82);
  bench(k, -5, 6.9);
  return [[13.8, 9, 10]];
};

/** Ambulance with its front to +z. */
function ambulance(k: Kit): void {
  k.box([0, 0.4, -0.3], [1.7, 1.6, 2.6]);
  k.box([0, 0.4, 1.35], [1.6, 0.75, 0.8]);
  k.box([0, 1.2, 1.1], [1.5, 0.6, 0.3], P.plain, 0.02);
  k.box([0, 2, 0.7], [0.8, 0.16, 0.3], P.checker);
  for (const s of [-1, 1]) {
    k.box([s * 0.86, 1, -0.4], [0.04, 0.7, 0.2], P.plain, 0.02);
    k.box([s * 0.86, 1.25, -0.4], [0.04, 0.2, 0.7], P.plain, 0.02);
    for (const z of [-1, 1.1]) k.round([s * 0.8, 0.36, z], 0.36, 0.24, 'x', P.plain, 0.02, 12);
  }
}

/** Hospital with a place for a helicopter on its roof. */
const hospital: Builder = (k, r) => {
  k.place(0, 0, -2, 0, () => {
    k.box([0, 0, 0], [8, 14.4, 8], P.windows);
    walls(k, 8, 8, (span, reach) => {
      quoins(k, span, reach, [0.5, 14.4, 0.24]);
      for (const f of [2, 4]) k.box([0, f * 2.4 - 0.1, reach], [span + 0.2, 0.22, 0.4]);
    });
    cornice(k, 14.4, 8, 8, 0.8);
    for (const z of [4, -4]) railing(k, 0, 15.2, z, 8);
    // Place for a helicopter on the roof.
    k.tube([0, 15.2, 0], 3.1, 3.1, 0.12, P.plain, 1, 28);
    k.ring([0, 15.34, 0], 2.8, 0.09, 'y', P.plain, 0.02, 28);
    for (const x of [-0.9, 0.9]) k.box([x, 15.3, 0], [0.44, 0.08, 2.8], P.plain, 0.02);
    k.box([0, 15.3, 0], [1.6, 0.08, 0.44], P.plain, 0.02);
    // Cross on the front.
    k.box([0, 10.2, 4.06], [2.9, 2.9, 0.2]);
    cross(k, [0, 10.6, 4.2], [2.1, 2.1, 0.16], 0.7, 0.7);
  });
  k.place(0, 0, 1.6, 0, () => {
    body(k, 14, 4.8, 7, P.windows);
    cornice(k, 4.8, 14, 7, 0.7);
    for (const s of [-1, 1]) k.place(s * 5.4, 5.5, 0, 0, () => roofPlant(k, 0, 3, 5, (salt) => r(salt + s)));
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
  k.place(4.6, 0, 7.1, 1, () => ambulance(k));
  return [[14.2, 12, 15]];
};

/** Ribbed dome with a lantern on top. */
function dome(k: Kit, y: number, z: number, r: number): void {
  k.ball([0, y, z], r, P.siding, 0.95, 1.1, 24);
  for (const [sin, cos] of around(12, 1)) {
    const at = (t: number): Triple => [sin * Math.cos(t) * r * 1.01, y + Math.sin(t) * r * 1.11, z + cos * Math.cos(t) * r * 1.01];
    for (let j = 0; j < 4; j++) k.beam(at(j * 0.36), at((j + 1) * 0.36), r * 0.03, P.plain, 1, 4);
  }
  k.tube([0, y + r * 1.06, z], r * 0.26, r * 0.3, r * 0.4, P.stripes, 1, 12);
  k.tube([0, y + r * 1.46, z], r * 0.06, r * 0.34, r * 0.26, P.plain, 0.02, 12);
  k.ball([0, y + r * 1.78, z], r * 0.08, P.plain, 1, 1, 8);
}

/** Wing of the university, with a chess piece on its roof. */
function wing(k: Kit, piece: 'bishop' | 'knight'): void {
  body(k, 5.6, 6.2, 8, P.brick, 0.6);
  walls(k, 5.6, 8, (span, reach, side) => {
    for (const x of side % 2 ? [-2.6, 0, 2.6] : [-1.4, 1.4]) {
      archWindow(k, x, 1.1, reach + 0.02, 1, 2);
      win(k, x, 4, reach + 0.02, 0.9, 1.3);
    }
    quoins(k, span, reach, [0.5, 6.2, 0.2]);
  });
  cornice(k, 6.2, 5.6, 8, 0.8);
  k.teeth([0, 7, 0], 6.2, 8.6, 0.6);
  chessPiece(k, piece, [0, 7, 2.4], 0.5, false);
}

/** University with a dome over its library, around a court with a fountain. */
const university: Builder = (k) => {
  k.place(0, 0, -6, 0, () => {
    body(k, 20, 7.2, 7, P.brick, 0.6);
    walls(k, 20, 7, (span, reach, side) => {
      for (const x of spread(side % 2 ? 3 : 9, 2.1)) {
        archWindow(k, x, 1.1, reach + 0.02, 1, 2);
        win(k, x, 4.5, reach + 0.02, 0.96, 1.5);
      }
      k.box([0, 3.8, reach], [span + 0.1, 0.22, 0.24]);
    });
    k.box([0, 7, 0], [20.4, 0.3, 7.4], P.frieze);
    roof(k, 7.3, 21, 8, 3, 0.4, P.brick, false);
    for (const x of [-7, -4, 4, 7]) {
      k.box([x, 7.8, 2.6], [1.3, 1.5, 1.4], P.brick);
      win(k, x, 8.2, 3.32, 0.7, 0.8);
      frontGable(k, [x, 9.3, 2.5], [1.8, 0.8, 1.8]);
    }
    // Dome over the library.
    k.tube([0, 9.2, 0], 2.6, 2.8, 3, P.arcade, 1, 20);
    for (const [x, z] of around(10, 2.9)) k.tube([x, 9.2, z], 0.16, 0.2, 2.9, P.plain, 1, 8);
    k.tube([0, 12.1, 0], 3.2, 3.2, 0.36, P.frieze, 1, 24);
    dome(k, 12.4, 0, 2.7);
    flag(k, 0, 16.6, 0, 3);
  });
  k.place(-7.5, 0, 1.6, 0, () => wing(k, 'bishop'));
  k.place(7.5, 0, 1.6, 0, () => wing(k, 'knight'));
  for (let i = 0; i < 4; i++) k.box([0, i * 0.2, -0.9 - i * 0.2], [9 - i * 0.4, 0.2, 4.4 - i * 0.4]);
  columns(k, 6, 7.4, 0.8, 0.3, 5.2, 0.34);
  k.box([0, 6, -1.1], [8.6, 0.8, 3.4], P.frieze);
  k.sign([0, 6.1, 0.64], 'RANK & FILE UNIVERSITY', 7, 0.55, false);
  pediment(k, 6.8, -1.1, 8.8, 2, 3.4);
  door(k, 0, 0.8, -2.5, 1.8, 3);
  // Court with a fountain.
  lawn(k, 8, 7, 0, 7);
  k.place(0, 0, 7, 0, () => fountain(k, 1.5, 'pawn'));
  for (const s of [-1, 1]) {
    tree(k, s * 3.2, 9.4, 1.1);
    bench(k, s * 2.9, 5.2);
    topiary(k, s * 4.6, 1.5, 1.1);
    lamp(k, s * 4.4, 4.2);
  }
  return [[20.6, 7.6, 10, 0, -6], [6, 8.6, 9, -7.5, 1.6], [6, 8.6, 9, 7.5, 1.6], [9, 3.6, 7, 0, -0.9], [3, 3, 2, 0, 7]];
};

/** Side view of a cooling tower. */
const COOLING: Corner[] = Array.from({ length: 11 }, (_, i) => [2.1 + ((i - 7.4) / 7.4) ** 2 * 1.35, i * 1.15]);

/** Cooling tower on slanted legs. */
function coolingTower(k: Kit, x: number, z: number): void {
  for (const [dx, dz, a] of around(14, 3.5)) {
    k.beam([x + dx, 0, z + dz], [x + Math.sin(a + 0.22) * 3.4, 0.9, z + Math.cos(a + 0.22) * 3.4], 0.1, P.plain, 0.02, 4);
  }
  k.turned([x, 0.8, z], COOLING, P.metal, 1, 28);
  k.ring([x, 12.3, z], 2.28, 0.14, 'y', P.plain, 1, 28);
  k.tube([x, 12, z], 2.1, 2.1, 0.1, P.plain, 0.02, 24);
  k.mark(x, 13, z);
}

/** Turbine hall with the sign of the power plant; the cables leave from the roof. */
function turbineHall(k: Kit): void {
  body(k, 12.5, 4.4, 5, P.metal);
  walls(k, 12.5, 5, (span, reach, side) => {
    for (const x of spread(side % 2 ? 2 : 6, 2)) archWindow(k, x, 2, reach + 0.02, 1, 1.7);
    k.box([0, 4.3, reach], [span + 0.3, 0.3, 0.3]);
  });
  k.box([0, 0, 2.6], [3, 2, 0.16], P.door, 0.02);
  k.sign([0, 4.6, 2.5], 'CASTLE POWER', 5, 0.8);
  for (const x of [-4, -1.6, 0.8]) {
    k.tube([x, 4.4, -0.6], 0.8, 0.9, 1.2, P.metal, 0.9);
    k.ring([x, 5.3, -0.6], 0.9, 0.06, 'y', P.plain, 0.02, 14);
    k.beam([x, 5, -0.6], [x * 1.1, 5, -4], 0.16, P.plain, 1, 8);
  }
}

/** Power plant with two cooling towers, a turbine hall and a pylon. */
const powerPlant: Builder = (k) => {
  for (const x of [-3.6, 3.6]) coolingTower(k, x, -3);
  k.place(0, 0, 4, 0, () => turbineHall(k));
  for (const x of [4.9, 6]) {
    k.tube([x, 4.4, 3.6], 0.34, 0.5, 8, P.brick, 1, 12);
    for (const y of [8, 10.2, 12.1]) k.ring([x, y, 3.6], 0.45, 0.07, 'y', P.plain, 0.02, 12);
    k.mark(x, 12.8, 3.6);
  }
  // Pylon.
  for (const [a, b] of CORNERS) k.beam([a * 0.8, 0, b * 0.8 - 6.6], [a * 0.12, 9, b * 0.12 - 6.6], 0.06, P.plain, 0.02, 4);
  for (const y of [5.6, 7.2]) {
    k.beam([-2, y, -6.6], [2, y, -6.6], 0.06, P.plain, 0.02, 4);
    for (const x of [-1.8, 1.8]) k.tube([x, y - 0.5, -6.6], 0.1, 0.1, 0.5, P.stripes, 1, 6);
  }
  return [[13.5, 13, 10]];
};

/** Corner tower at the back of the mall. */
function mallTower(k: Kit): void {
  k.box([0, 0, 0], [5, 11, 4.4], P.brick);
  walls(k, 5, 4.4, (_span, reach) => {
    archWindow(k, 0, 8, reach + 0.02, 1.4, 2);
    for (const x of [-1.6, 1.6]) archWindow(k, x, 8, reach + 0.02, 0.7, 1.5);
  });
  cornice(k, 11, 5, 4.4, 0.8);
  k.teeth([0, 11.8, 0], 5.6, 5, 0.7);
  k.tube([0, 11.8, 0], 0.05, 2.6, 3, P.shingle, 0.4, 4);
  flag(k, 0, 14.6, 0, 2.6);
}

/** Shopping halls with roof lights. */
const mall: Builder = (k, r) => {
  k.place(0, 0, -1, 0, () => {
    body(k, 21, 7.2, 17, P.windows, 0.6);
    walls(k, 21, 17, (span, reach, side) => {
      const bays = Math.floor(span / 3.3);
      for (const x of spread(bays + 1, 3.2)) k.box([x, 0, reach], [0.4, 7.2, 0.3], P.fluted);
      k.box([0, 2.9, reach], [span + 0.2, 0.3, 0.5]);
      if (side) for (const x of spread(bays, 3.2)) awning(k, x, 2.3, reach, 2.6, 0.8);
    });
    cornice(k, 7.2, 21, 17, 1);
    k.box([0, 8.1, 0], [20.6, 0.1, 16.6], P.cobble);
    for (const x of [-6, 0, 6]) k.place(x, 8.2, -3.5, 0, () => {
      // Roof lights over the halls.
      k.box([0, 0, 0], [4, 0.5, 6]);
      frontGable(k, [0, 0.5, 0], [6, 1.6, 4], P.checker, 1);
    });
    for (const s of [-1, 1]) k.place(s * 7.6, 8.2, 4, 0, () => roofPlant(k, 0, 5, 6, (salt) => r(salt + s)));
  });
  // Entrance hall.
  k.box([0, 0, 7.9], [8.4, 9.2, 3.2], P.ashlar);
  for (const x of [-2.7, 0, 2.7]) {
    k.arch([x, 0.3, 9.5], 2.4, 5.2, 0.2);
    k.arch([x, 0.3, 9.58], 2, 4.9, 0.18, x ? P.goods : P.door, 0.02);
  }
  for (const x of [-4, -1.35, 1.35, 4]) column(k, x, 0.2, 9.9, 6, 0.36);
  k.box([0, 6.2, 9.6], [9, 0.5, 1.2], P.frieze);
  k.sign([0, 6.9, 9.55], 'THE GRAND EXCHANGE', 7.6, 1.1);
  pediment(k, 9.2, 7.9, 9.2, 2.4, 3.8);
  for (const s of [-1, 1]) {
    awning(k, s * 7.2, 2.4, 7.5, 5.6, 1.6);
    k.box([s * 7.2, 0.6, 7.5], [5.2, 2, 0.16], P.goods, 0.02);
    banner(k, s * 7.2, 7, 7.6, 1.7, 3.6, s > 0);
    k.place(s * 8, 0, -7.5, 0, () => mallTower(k));
    cafeTable(k, s * 5.4, 10.2);
    cafeTable(k, s * 8.6, 10.2);
    topiary(k, s * 10.6, 8.2, 1.3);
  }
  chessPiece(k, 'queen', [0, 8, -3], 1.2, false);
  return [[21.2, 20, 8]];
};

/** City hall, whose dome carries the cross of a king. */
const cityHall: Builder = (k) => {
  for (let i = 0; i < 4; i++) k.box([0, i * 0.3, 0.4], [15.4 - i * 0.5, 0.3, 15 - i * 0.5], P.lightMarble);
  for (let i = 0; i < 4; i++) k.box([0, i * 0.3, 7.7 - i * 0.36], [7, 0.3, 0.5]);
  k.place(0, 0, -0.6, 0, () => {
    k.box([0, 1.2, 0], [12.4, 6.2, 9.4], P.ashlar);
    walls(k, 12.4, 9.4, (span, reach, side) => {
      for (const x of spread(side % 2 ? 4 : 6, 2)) {
        archWindow(k, x, 2, reach + 0.02, 1.05, 2);
        win(k, x, 5.1, reach + 0.02, 0.9, 1.2);
      }
      for (const s of [-1, 1]) k.box([s * (span / 2 - 0.2), 1.2, reach], [0.6, 6.2, 0.24], P.fluted);
      k.box([0, 4.5, reach], [span + 0.1, 0.2, 0.24]);
      if (side) balustrade(k, 8.5, reach + 0.1, span);
    });
  });
  columns(k, 6, 10.6, 1.2, 5.4, 5.4, 0.42);
  k.box([0, 6.6, 5], [12.8, 0.9, 2.8], P.frieze);
  k.sign([0, 6.7, 6.44], 'CITY HALL', 4.4, 0.7, false);
  k.place(0, 0, -0.4, 0, () => cornice(k, 7.4, 12.6, 10.4, 1));
  pediment(k, 7.5, 5.1, 12.8, 2.3, 2.6);
  door(k, 0, 1.2, 4.14, 1.9, 2.9);
  // Drum, dome and king's cross.
  k.box([0, 8.4, -0.8], [8.4, 0.8, 8.4], P.ashlar);
  k.tube([0, 9.2, -0.8], 3.3, 3.5, 3.2, P.arcade, 1, 24);
  for (const [x, z] of around(14, 3.75)) {
    k.tube([x, 9.2, z - 0.8], 0.18, 0.22, 3, P.plain, 1, 8);
    k.box([x, 12.1, z - 0.8], [0.5, 0.16, 0.5]);
  }
  k.tube([0, 12.2, -0.8], 4.2, 4.2, 0.6, P.frieze, 1, 28);
  k.tube([0, 12.8, -0.8], 4.4, 4.4, 0.2, P.plain, 1, 28);
  dome(k, 13, -0.8, 3.6);
  cross(k, [0, 19.2, -0.8], [1.2, 2, 0.3], 0.3, 0.8);
  for (const s of [-1, 1]) {
    chessPiece(k, 'knight', [s * 5, 1.2, 7.1], 0.42, s > 0);
    lamp(k, s * 3.4, 7.7, true);
    flag(k, s * 5, 8.5, -4.2, 3.4);
  }
  return [[13.6, 13.4, 12]];
};

/** Museum of captured pieces. */
const museum: Builder = (k) => {
  for (let i = 0; i < 5; i++) k.box([0, i * 0.32, 0], [20.4 - i * 0.8, 0.32, 20.4 - i * 0.8], P.lightMarble);
  k.box([0, 1.6, -0.8], [12, 6.4, 11], P.darkMarble, 0);
  k.place(0, 0, -0.8, 0, () => walls(k, 12, 11, (_span, reach, side) => {
    for (const x of [-4, 4]) {
      k.arch([x, 2.6, reach], 1.6, 3.6, 0.12);
      chessPiece(k, side % 2 ? 'pawn' : 'queen', [x, 2.7, reach + 0.3], 0.42, false);
    }
    k.box([0, 7, reach], [12, 0.7, 0.2], P.frieze);
  }));
  door(k, 0, 1.6, 4.72, 2.6, 4.2);
  for (const z of [7, -7.4]) columns(k, 8, 14.6, 1.6, z, 6.2, 0.42);
  for (const x of [-7.3, 7.3]) for (const z of [-5.1, -3, -1, 1, 3, 5]) column(k, x, 1.6, z, 6.2, 0.42);
  k.box([0, 7.8, 0], [16.6, 0.5, 16.6]);
  cornice(k, 8.3, 16.4, 16.4, 1.1);
  pediment(k, 9.5, 0, 17.2, 3.8, 17.2, P.shingle, 0.5);
  k.sign([0, 8.36, 8.36], 'MUSEUM OF CAPTURED PIECES', 10.5, 0.62, false);
  for (const s of [-1, 1]) {
    chessPiece(k, 'bishop', [s * 8.6, 0.6, 9.2], 0.7, s > 0);
    chessPiece(k, 'rook', [s * 8.8, 0.6, -9], 0.7, s < 0);
    banner(k, s * 2.6, 7.4, 4.8, 1.5, 4.4, s > 0);
    topiary(k, s * 5.2, 9.4, 1.4);
  }
  return [[17.6, 17.6, 9]];
};

/** Open theatre: half rings of seats look down on the stage. */
const amphitheatre: Builder = (k) => {
  // Half rings of seats look down on the stage.
  for (let i = 0; i < 7; i++) {
    const r = 3.6 + i * 0.66;
    const seats = 12 + i * 2;
    const across = (Math.PI * r) / seats;
    for (let j = 0; j < seats; j++) {
      const a = Math.PI * (0.5 + (j + 0.5) / seats) + Math.PI;
      k.reshape((c) => c.box([0, 0, 0], [across * 1.06, 0.45 + i * 0.42, 0.7], j % 6 === 2 ? P.plain : P.planks), (g) => g.rotateY(a).translate(Math.sin(a) * r, 0, Math.cos(a) * r + 1));
    }
  }
  k.box([0, 0, 4.6], [10, 0.9, 3.8], P.planks);
  for (let i = 0; i < 12; i++) k.round([-4.6 + i * 0.84, 0.95, 2.75], 0.16, 0.2, 'z', P.plain, i % 2 ? 1 : 0.02, 8);
  k.box([0, 0.9, 6.4], [10, 4.6, 0.4], P.ashlar);
  k.arch([0, 0.9, 6.15], 5, 4, 0.14, P.stripes);
  for (const s of [-1, 1]) {
    column(k, s * 4.4, 0.9, 3.4, 4.6, 0.34);
    k.box([s * 4.4, 0.9, 5], [0.5, 4.6, 2.8], P.brick);
    banner(k, s * 3.5, 5, 6.2, 1.1, 3, s > 0);
    lamp(k, s * 6.8, 6.2, true);
  }
  k.box([0, 5.5, 5], [10.8, 0.6, 4], P.frieze);
  k.sign([0, 5.55, 3], 'ENDGAME THEATRE', 5, 0.5);
  k.gable([0, 6.1, 5], [11, 1.4, 4.4], P.shingle, 0.45);
  return [[15, 14, 2.6]];
};

/** Water tower: a round wooden tank on a frame. */
const waterTower: Builder = (k) => {
  for (const [x, z] of CORNERS) {
    k.box([x * 1.7, 0, z * 1.7], [0.7, 0.4, 0.7], P.ashlar);
    k.beam([x * 1.7, 0.3, z * 1.7], [x * 1.3, 7, z * 1.3], 0.13, P.plain, 0.02, 6);
  }
  walls(k, 3, 3, (_span, reach) => {
    for (const y of [0.8, 2.9, 5]) {
      // Crossed braces over a bar; the frame gets narrower toward the top.
      const lean = y * 0.05;
      k.beam([-1.6 + lean, y, reach + 0.1 - lean], [1.5 - lean, y + 1.9, reach - lean], 0.04, P.plain, 0.02, 4);
      k.beam([1.6 - lean, y, reach + 0.1 - lean], [-1.5 + lean, y + 1.9, reach - lean], 0.04, P.plain, 0.02, 4);
      k.beam([-1.6 + lean, y, reach + 0.1 - lean], [1.6 - lean, y, reach + 0.1 - lean], 0.06, P.plain, 0.02, 4);
    }
  });
  k.tube([0, 0, 0], 0.22, 0.22, 7, P.metal, 1, 10);
  k.turned([0, 6.4, 0], [[0.4, 0], [1.8, 0.5], [2.5, 1.2]], P.metal, 0.9, 22);
  k.tube([0, 7.5, 0], 2.9, 2.9, 0.12, P.planks, 1, 22);
  for (const [x, z] of around(22, 2.8)) k.box([x, 7.6, z], [0.05, 0.7, 0.05], P.plain, 0.02);
  k.ring([0, 8.3, 0], 2.8, 0.04, 'y', P.plain, 0.02, 22);
  k.tube([0, 7.6, 0], 2.4, 2.4, 2.9, P.planks, 1, 22);
  for (const y of [8, 9, 10]) k.ring([0, y, 0], 2.42, 0.05, 'y', P.plain, 0.02, 22);
  k.tube([0, 10.5, 0], 0.2, 2.75, 1.7, P.shingle, 0.45, 22);
  k.ball([0, 12.4, 0], 0.34, P.plain, 1, 1, 10);
  for (const s of [-0.2, 0.2]) k.beam([1.9 + s, 0, 2], [1.4 + s, 7.6, 2.4], 0.03, P.plain, 0.02, 4);
  return [[3.6, 3.6, 10]];
};

/** Chess club with a chess table at its door. */
const chessClub: Builder = (k) => {
  k.place(0, 0, -0.5, 0, () => {
    body(k, 6.6, 3.6, 5.4, P.siding, 0.4);
    walls(k, 6.6, 5.4, (_span, reach, side) => {
      for (const x of side ? [-1.5, 1.5] : [-2.2, 2.2]) archWindow(k, x, 1, reach + 0.02, 0.9, 1.7);
    });
    k.place(0, 0, 0, 1, () => roof(k, 3.6, 6.3, 7.4, 2.6, 0.4, P.siding, false));
    door(k, 0, 0.3, 2.72, 1.5, 2.3);
    k.sign([0, 3.1, 2.8], 'CHESS CLUB', 3, 0.5);
    clock(k, 4.8, 3, 0.5);
    k.box([0, 6, 1.4], [1.3, 1.3, 1.3], P.siding);
    k.tube([0, 7.3, 1.4], 0.04, 1.15, 1.7, P.shingle, 0.35, 4);
  });
  flag(k, 2.9, 0, 3.2, 5.5);
  chessTable(k, -2.4, 3.2);
  return [[7, 6.2, 6]];
};

/** Builders by their map letter. */
export const CIVIC: Record<string, Builder> = {
  F: fireStation, P: police, S: school, H: hospital, U: university, W: powerPlant, M: mall, C: cityHall, m: museum, O: amphitheatre,
  w: waterTower, c: chessClub,
};
