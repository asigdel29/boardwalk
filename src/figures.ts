// The living chess pieces: five jointed limbs for each role, drawn as instanced meshes.
import { Euler, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import type { BufferGeometry } from 'three/webgpu';
import type { Mount } from './city';
import { Kit, P } from './kit';
import type { Corner, Triple } from './kit';
import { inkMaterial } from './surface';

/** Kinds of figure; the hero is the white knight that the player moves. */
export type Role = 'hero' | 'pawn' | 'rook' | 'bishop' | 'queen' | 'king';

/** Joint positions of a figure, in metres: body, left leg, right leg, left arm, right arm. */
const JOINTS: Triple[] = [[0, 0, 0], [0.24, 0.95, 0], [-0.24, 0.95, 0], [0.6, 1.72, 0], [-0.6, 1.72, 0]];

/** What a figure does this frame. */
type Pose = { stride: number; swing: number; burst: number; seat?: Mount };

/** Draws one limb around its joint; coat is the tone of the side and trim is its opposite. */
type Limb = (k: Kit, coat: number, trim: number) => void;

/** Outline of a heater shield, about 1 m high. */
const SHIELD: Corner[] = [[0, -0.56], [0.24, -0.34], [0.39, -0.04], [0.42, 0.42], [0, 0.47], [-0.42, 0.42], [-0.39, -0.04], [-0.24, -0.34]];

/** The same outline at another size. */
const scaled = (outline: Corner[], s: number): Corner[] => outline.map(([x, y]) => [x * s, y * s]);

/** Turns a tube into cloth with deep folds toward its lower edge. */
function folds(k: Kit, profile: Corner[], pattern: number, tone: number, count: number, depth: number, flatten = 1, z = 0): void {
  const bottom = profile[0][1];
  const height = profile[profile.length - 1][1] - bottom;
  k.reshape((c) => c.turned([0, 0, 0], profile, pattern, tone, count * 4), (g) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const low = 1 - (p.getY(i) - bottom) / height;
      const wave = 1 + Math.cos(Math.atan2(p.getX(i), p.getZ(i)) * count) * depth * low;
      p.setXYZ(i, p.getX(i) * wave, p.getY(i), p.getZ(i) * wave * flatten + z);
    }
    g.computeVertexNormals();
    return g;
  });
}

/** Armoured leg with thigh plate, winged knee, greave and a pointed shoe of three plates. */
const steelLeg: Limb = (k, coat, trim) => {
  k.tube([0, -0.36, 0], 0.22, 0.17, 0.42, P.steel, coat, 12);
  k.ring([0, -0.06, 0], 0.215, 0.022, 'y', P.plain, trim, 14);
  k.ball([0, -0.42, 0.04], 0.175, P.steel, coat, 1, undefined, 12);
  k.round([0.13, -0.42, 0.03], 0.13, 0.07, 'x', P.steel, coat, 10);
  k.round([-0.13, -0.42, 0.03], 0.13, 0.07, 'x', P.steel, coat, 10);
  k.turned([0, -0.88, 0], [[0.13, 0], [0.12, 0.08], [0.18, 0.3], [0.16, 0.42]], P.steel, coat, 12);
  k.box([0, -0.82, 0.15], [0.03, 0.34, 0.04], P.plain, trim);
  for (let i = 0; i < 3; i++) k.box([0, -0.95, 0.02 + i * 0.14], [0.3 - i * 0.06, 0.18 - i * 0.04, 0.2], P.steel, coat);
  k.tube([0, -0.95, 0.4], 0.02, 0.09, 0.1, P.steel, coat, 8);
};

/** Shoulder of three overlapping plates, mail sleeve, elbow cup, forearm plate and gauntlet. */
const steelArm: Limb = (k, coat, trim) => {
  for (let i = 0; i < 3; i++) k.ball([0, 0.07 - i * 0.1, 0], 0.27 - i * 0.025, P.steel, coat, 0.72, undefined, 14);
  k.ball([0, 0.2, 0], 0.05, P.plain, trim, 1, undefined, 8);
  k.tube([0, -0.36, 0.02], 0.15, 0.13, 0.28, P.mail, coat, 10);
  k.ball([0, -0.36, 0.02], 0.15, P.steel, coat, 1, undefined, 10);
  k.ball([0, -0.36, -0.1], 0.07, P.steel, coat, 1, undefined, 8);
  k.beam([0, -0.38, 0.04], [0, -0.58, 0.26], 0.12, P.steel, coat, 10);
  k.beam([0, -0.52, 0.2], [0, -0.58, 0.27], 0.17, P.steel, coat, 10);
  k.ball([0, -0.6, 0.31], 0.12, P.steel, coat, 1, undefined, 9);
};

/** Cuirass, mail skirt, hip plates, belt and neck guard. */
const steelTrunk: Limb = (k, coat, trim) => {
  folds(k, [[0.5, 0.62], [0.42, 0.9], [0.36, 1.12]], P.mail, coat, 9, 0.06);
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7 + 0.45;
    k.reshape((c) => {
      c.plate([0, 0, 0], [[-0.15, 0], [0, -0.07], [0.15, 0], [0.17, 0.34], [-0.17, 0.34]], 0.05, P.steel, coat);
      c.ball([0, 0.05, 0.03], 0.025, P.plain, trim, 1, undefined, 6);
    }, (g) => g.rotateX(0.16).translate(0, 0.82, 0.44).rotateY(a));
  }
  k.tube([0, 1.1, 0], 0.39, 0.4, 0.11, P.plain, trim, 18);
  k.box([0, 1.08, 0.39], [0.18, 0.15, 0.06], P.plain, coat);
  k.box([0, 1.12, 0.42], [0.09, 0.07, 0.04], P.plain, trim);
  k.turned([0, 1.18, 0], [[0.36, 0], [0.42, 0.14], [0.5, 0.36], [0.5, 0.48], [0.36, 0.62], [0.24, 0.66]], P.steel, coat, 20);
  // Engraved cross on the breast, and edge lines at the waist and the neck.
  const ridge: [number, number][] = [[1.2, 0.385], [1.32, 0.44], [1.54, 0.515], [1.66, 0.515], [1.78, 0.4]];
  for (let i = 1; i < ridge.length; i++) k.beam([0, ...ridge[i - 1]], [0, ...ridge[i]], 0.03, P.plain, trim, 6);
  for (let i = -3; i < 3; i++) {
    const at = (j: number): Triple => [Math.sin(j * 0.17) * 0.515, 1.58, Math.cos(j * 0.17) * 0.515];
    k.beam(at(i), at(i + 1), 0.03, P.plain, trim, 6);
  }
  k.ring([0, 1.8, 0], 0.36, 0.02, 'y', P.plain, trim, 18);
  k.ring([0, 1.22, 0], 0.385, 0.02, 'y', P.plain, trim, 18);
  for (let i = 0; i < 3; i++) k.tube([0, 1.78 + i * 0.06, 0], 0.25 - i * 0.015, 0.29 - i * 0.015, 0.08, P.steel, coat, 16);
};

/** Closed helmet with a hinged visor, eye slit and breathing holes. */
const helmet: Limb = (k, coat, trim) => {
  k.turned([0, 1.92, 0], [[0.27, 0], [0.31, 0.06], [0.33, 0.3], [0.3, 0.5], [0.19, 0.64], [0, 0.7]], P.steel, coat, 18);
  k.beam([0, 2.5, 0.24], [0, 2.62, -0.02], 0.035, P.steel, coat);
  k.beam([0, 2.62, -0.02], [0, 2.36, -0.33], 0.035, P.steel, coat);
  // Visor with a keel and a row of slots on each side.
  k.plate([0, 1.94, 0.12], [[-0.29, 0.28], [-0.27, 0.08], [-0.16, 0], [0.16, 0], [0.27, 0.08], [0.29, 0.28]], 0.3, P.steel, coat, 0.03);
  k.beam([0, 1.94, 0.3], [0, 2.24, 0.32], 0.045, P.steel, coat, 6);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box([s * (0.09 + i * 0.065), 2.01 + i * 0.01, 0.29], [0.026, 0.15, 0.04], P.plain, trim);
  k.box([0, 2.27, 0.24], [0.48, 0.06, 0.18], P.plain, trim > 0.5 ? 1 : 0.02);
  k.box([0, 2.34, 0.25], [0.5, 0.05, 0.2], P.steel, coat);
  for (const s of [-1, 1]) {
    k.round([s * 0.32, 2.26, 0.02], 0.07, 0.05, 'x', P.plain, trim, 10);
  }
};

/** Shield on the left forearm with a border, a cross and rivets. */
const shield: Limb = (k, coat, trim) => {
  const at: Triple = [0.12, -0.5, 0.42];
  k.plate(at, SHIELD, 0.07, P.plain, trim);
  k.plate([at[0], at[1], at[2] + 0.03], scaled(SHIELD, 0.88), 0.06, P.plain, coat);
  k.box([at[0], at[1] - 0.44, at[2] + 0.07], [0.1, 0.84, 0.04], P.plain, trim);
  k.box([at[0], at[1] + 0.06, at[2] + 0.07], [0.7, 0.1, 0.04], P.plain, trim);
  k.ball([at[0], at[1] + 0.11, at[2] + 0.09], 0.09, P.steel, coat, 1, undefined, 10);
  for (const [x, y] of [[-0.35, 0.36], [0.35, 0.36], [-0.33, 0], [0.33, 0], [0, -0.46]]) k.ball([at[0] + x, at[1] + y, at[2] + 0.05], 0.025, P.plain, coat, 1, undefined, 6);
};

/** Spear with a leaf blade, a collar and a small pennon. */
const spear: Limb = (k, coat, trim) => {
  k.tube([-0.02, -1.65, 0.32], 0.03, 0.035, 3.1, P.plain, trim, 7);
  k.plate([-0.02, 1.44, 0.32], [[-0.04, 0], [0.04, 0], [0.12, 0.16], [0, 0.52], [-0.12, 0.16]], 0.05, P.steel, coat);
  k.ring([-0.02, 1.42, 0.32], 0.05, 0.025, 'y', P.plain, coat, 8);
  k.plate([-0.06, 1.02, 0.32], [[0, 0.02], [0, 0.34], [-0.62, 0.18]], 0.03, P.checker, 1);
};

/** Long sword with a fuller, a curved guard and a round pommel. */
const sword: Limb = (k, coat, trim) => {
  k.plate([0, -0.5, 0.36], [[-0.075, 0], [0.075, 0], [0.055, 1.5], [0, 1.72], [-0.055, 1.5]], 0.045, P.steel, coat);
  k.box([0, -0.46, 0.36], [0.02, 1.4, 0.06], P.plain, trim);
  k.beam([-0.3, -0.48, 0.36], [0.3, -0.48, 0.36], 0.04, P.plain, trim, 7);
  for (const s of [-1, 1]) k.ball([s * 0.3, -0.46, 0.36], 0.06, P.plain, trim, 1, undefined, 8);
  k.tube([0, -0.76, 0.36], 0.035, 0.035, 0.28, P.stripes, 1, 8);
  k.ball([0, -0.8, 0.36], 0.07, P.steel, coat, 1, undefined, 10);
};

/** Head with a face that looks to +z. */
function face(k: Kit, y: number, beard: boolean): void {
  k.ball([0, y, 0], 0.27, P.plain, 1, 1.12, undefined, 16);
  k.ball([0, y - 0.02, 0.27], 0.055, P.plain, 1, 1.3, undefined, 8);
  for (const s of [-1, 1]) {
    k.ball([s * 0.1, y + 0.05, 0.235], 0.035, P.plain, 0.02, 1.2, undefined, 8);
    k.beam([s * 0.04, y + 0.13, 0.26], [s * 0.17, y + 0.15, 0.21], 0.018, P.plain, 0.02, 4);
    k.ball([s * 0.27, y, 0], 0.06, P.plain, 1, 1.3, undefined, 8);
  }
  if (!beard) return k.beam([-0.06, y - 0.13, 0.25], [0.06, y - 0.13, 0.25], 0.016, P.plain, 0.02, 4);
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.36;
    k.beam([Math.sin(a) * 0.25, y - 0.08, Math.cos(a) * 0.2], [Math.sin(a) * 0.14, y - 0.5 + Math.abs(i - 3) * 0.05, 0.26], 0.06, P.ermine, 1, 6);
  }
  for (const s of [-1, 1]) k.beam([0, y - 0.07, 0.29], [s * 0.16, y - 0.12, 0.25], 0.035, P.plain, 1, 6);
  return undefined;
}

/** Cloth arm with a wide cuff and a hand. */
function sleeve(k: Kit, pattern: number, tone: number, trim: number): void {
  k.ball([0, 0.02, 0], 0.2, pattern, tone, 1, undefined, 12);
  k.beam([0, 0, 0], [0, -0.4, 0.06], 0.14, pattern, tone, 10);
  k.beam([0, -0.36, 0.04], [0, -0.58, 0.28], 0.15, pattern, tone, 10);
  k.beam([0, -0.54, 0.24], [0, -0.6, 0.31], 0.2, P.ermine, 1, 12);
  k.ball([0, -0.62, 0.36], 0.09, P.plain, trim > 0.5 ? 1 : 0.95, 1, undefined, 9);
}

/** Shoe that shows under a robe. */
const shoe: Limb = (k, _coat, trim) => {
  k.box([0, -0.95, 0.08], [0.2, 0.12, 0.36], P.plain, trim);
  k.ball([0, -0.9, 0.26], 0.1, P.plain, trim, 0.7, undefined, 8);
};

/** Crown with points, balls and a jewelled band; arches close the crown of the king. */
function crown(k: Kit, y: number, points: number, arches: boolean): void {
  k.tube([0, y, 0], 0.3, 0.27, 0.14, P.frieze, 1, 18);
  k.ring([0, y, 0], 0.275, 0.025, 'y', P.plain, 0.02, 18);
  k.ring([0, y + 0.14, 0], 0.305, 0.02, 'y', P.plain, 1, 18);
  for (let i = 0; i < points; i++) {
    const a = (i * Math.PI * 2) / points;
    const at = (r: number, h: number): Triple => [Math.sin(a) * r, y + h, Math.cos(a) * r];
    k.reshape((c) => c.plate([0, 0, 0], [[-0.08, 0], [0.08, 0], [0, 0.24]], 0.03, P.plain, 1), (g) => g.rotateX(0.12).translate(0, y + 0.14, 0.3).rotateY(a));
    k.ball(at(0.335, 0.4), 0.04, P.plain, 1, 1, undefined, 8);
    if (arches && i % 2 === 0) {
      k.beam(at(0.3, 0.16), at(0.24, 0.42), 0.03, P.plain, 1);
      k.beam(at(0.24, 0.42), [0, y + 0.52, 0], 0.03, P.plain, 1);
    }
  }
  if (!arches) return;
  k.ball([0, y + 0.2, 0], 0.26, P.cloth, 0.02, 0.9, undefined, 12);
  k.ball([0, y + 0.56, 0], 0.07, P.plain, 1, 1, undefined, 8);
  k.box([0, y + 0.6, 0], [0.05, 0.22, 0.05], P.plain, 0.02);
  k.box([0, y + 0.68, 0], [0.17, 0.05, 0.05], P.plain, 0.02);
}

/** Limbs of each role, in the order of the joints. */
const ROLES: Record<Role, Limb[]> = {
  hero: [
    (k, coat, trim) => {
      steelTrunk(k, coat, trim);
      helmet(k, coat, trim);
      // Plume: three rows of feathers that arch over the back.
      for (const s of [-1, 0, 1]) {
        for (let i = 0; i < 8; i++) {
          const bend = i * 0.31 - 0.25;
          const r = 0.17 - Math.abs(i - 3) * 0.012;
          const out = 0.46 + (s ? -0.03 : 0.05);
          k.ball([s * (0.07 + i * 0.008), 2.3 + Math.cos(bend) * out, -Math.sin(bend) * (out + i * 0.035)], r, P.leaves, s ? 0.75 : 1, 1, undefined, 9);
        }
      }
      // Cape with a fur collar, a border and a clasp.
      folds(k, [[0.82, 0.3], [0.7, 0.75], [0.54, 1.3], [0.42, 1.72]], P.checker, 1, 9, 0.1, 0.34, -0.36);
      folds(k, [[0.85, 0.24], [0.835, 0.42]], P.plain, 0.02, 9, 0.1, 0.35, -0.36);
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * 0.42 + Math.PI;
        k.ball([Math.sin(a) * 0.42, 1.76 - Math.abs(Math.sin(a)) * 0.04, Math.cos(a) * 0.36], 0.13, P.ermine, 1, 0.85, undefined, 9);
      }
      for (const s of [-1, 1]) k.round([s * 0.34, 1.7, 0.3], 0.07, 0.06, 'z', P.plain, trim, 10);
      k.beam([-0.34, 1.7, 0.33], [0.34, 1.7, 0.33], 0.02, P.plain, trim, 4);
      // Scabbard on the left hip.
      k.beam([0.42, 1.12, 0.1], [0.62, 0.3, -0.62], 0.05, P.plain, trim, 6);
      k.ball([0.62, 0.28, -0.64], 0.07, P.steel, coat, 1, undefined, 8);
    },
    steelLeg, steelLeg,
    (k, coat, trim) => { steelArm(k, coat, trim); shield(k, coat, trim); },
    (k, coat, trim) => { steelArm(k, coat, trim); sword(k, coat, trim); },
  ],
  pawn: [
    (k, coat, trim) => {
      steelTrunk(k, coat, trim);
      helmet(k, coat, trim);
      // A short feather crest.
      for (let i = 0; i < 5; i++) k.ball([0, 2.68 - i * i * 0.022, -0.02 - i * 0.085], 0.1 - i * 0.008, P.leaves, coat < 0.5 ? 1 : 0.8, 1.1, undefined, 8);
    },
    steelLeg, steelLeg,
    (k, coat, trim) => { steelArm(k, coat, trim); shield(k, coat, trim); },
    (k, coat, trim) => { steelArm(k, coat, trim); spear(k, coat, trim); },
  ],
  rook: [
    (k, coat) => {
      // Walking castle tower: blocks, arrow slits, a stone face and a crown of teeth.
      k.tube([0, 0.62, 0], 0.56, 0.66, 1.2, P.ashlar, coat, 12);
      k.tube([0, 1.78, 0], 0.76, 0.6, 0.2, P.plain, coat, 12);
      k.tube([0, 1.98, 0], 0.74, 0.74, 0.5, P.ashlar, coat, 12);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        k.box([Math.sin(a) * 0.62, 2.48, Math.cos(a) * 0.62], [0.3, 0.26, 0.3], P.plain, coat);
      }
      k.box([0, 2.28, 0.7], [0.62, 0.1, 0.16], P.plain, coat);
      for (const s of [-1, 1]) k.box([s * 0.17, 2.14, 0.7], [0.16, 0.12, 0.1], P.plain, 0.02);
      k.box([0, 2, 0.74], [0.12, 0.22, 0.14], P.plain, coat);
      k.arch([0, 0.8, 0.6], 0.34, 0.7, 0.12, P.door, 0.02);
      for (const s of [-1, 1]) k.box([s * 0.34, 1.3, 0.5], [0.08, 0.3, 0.1], P.plain, 0.02);
      for (let i = 0; i < 5; i++) k.ball([Math.sin(i * 2) * 0.6, 0.9 + i * 0.2, Math.cos(i * 2) * 0.58], 0.11, P.leaves, 1, 1, undefined, 7);
    },
    (k, coat) => { k.box([0, -0.62, 0], [0.4, 0.5, 0.42], P.ashlar, coat); k.box([0, -0.95, 0.06], [0.48, 0.34, 0.62], P.ashlar, coat); },
    (k, coat) => { k.box([0, -0.62, 0], [0.4, 0.5, 0.42], P.ashlar, coat); k.box([0, -0.95, 0.06], [0.48, 0.34, 0.62], P.ashlar, coat); },
    (k, coat) => { k.ball([0.2, 0, 0], 0.26, P.plain, coat, 1, undefined, 8); k.box([0.24, -0.5, 0.02], [0.34, 0.5, 0.36], P.ashlar, coat); k.box([0.24, -0.94, 0.06], [0.48, 0.46, 0.5], P.ashlar, coat); },
    (k, coat) => { k.ball([-0.2, 0, 0], 0.26, P.plain, coat, 1, undefined, 8); k.box([-0.24, -0.5, 0.02], [0.34, 0.5, 0.36], P.ashlar, coat); k.box([-0.24, -0.94, 0.06], [0.48, 0.46, 0.5], P.ashlar, coat); },
  ],
  bishop: [
    (k, coat, trim) => {
      folds(k, [[0.66, 0.06], [0.52, 0.6], [0.4, 1.2], [0.46, 1.6], [0.24, 1.86]], P.plain, coat, 11, 0.07);
      folds(k, [[0.73, 0.62], [0.62, 1], [0.5, 1.5], [0.26, 1.88]], P.cloth, trim, 9, 0.06, 0.92);
      // Stole with crosses, and a rope belt.
      for (const s of [-1, 1]) {
        k.reshape((c) => {
          c.box([0, 0, 0], [0.17, 1.3, 0.04], P.plain, 1);
          for (const y of [0.1, 0.5, 0.9]) {
            c.box([0, y, 0.03], [0.04, 0.16, 0.03], P.plain, 0.02);
            c.box([0, y + 0.07, 0.03], [0.12, 0.04, 0.03], P.plain, 0.02);
          }
        }, (g) => g.rotateX(-0.2).translate(s * 0.16, 0.5, 0.68));
      }
      face(k, 2.1, false);
      k.ring([0, 1.88, 0], 0.24, 0.06, 'y', P.plain, 1, 14);
      // Mitre: two leaves with a gap between them.
      const leaf: Corner[] = [[-0.27, 0], [0.27, 0], [0.34, 0.34], [0.2, 0.62], [0, 0.84], [-0.2, 0.62], [-0.34, 0.34]];
      for (const s of [-1, 1]) {
        k.plate([0, 2.28, s * 0.13], leaf, 0.1, P.plain, coat, 0.02);
        k.box([0, 2.32, s * 0.2], [0.08, 0.7, 0.04], P.plain, trim);
        k.box([0, 2.56, s * 0.2], [0.44, 0.08, 0.04], P.plain, trim);
        k.box([s * 0.1, 1.72, -0.3], [0.1, 0.6, 0.04], P.cloth, 1);
      }
      k.tube([0, 2.24, 0], 0.29, 0.28, 0.12, P.frieze, 1, 16);
    },
    shoe, shoe,
    (k, coat, trim) => {
      sleeve(k, P.plain, coat, trim);
      k.box([0, -0.66, 0.44], [0.3, 0.36, 0.1], P.plain, 0.02);
      k.box([0, -0.64, 0.5], [0.24, 0.32, 0.04], P.frieze, 1);
    },
    (k, coat, trim) => {
      sleeve(k, P.plain, coat, trim);
      k.tube([0, -1.7, 0.36], 0.035, 0.04, 2.9, P.stripes, 1, 8);
      for (let i = 0; i < 12; i++) {
        // Spiral head of the staff.
        const p = (t: number): Triple => [Math.sin(t * 0.62) * (0.27 - t * 0.016) + 0.02, 1.42 - Math.cos(t * 0.62) * (0.27 - t * 0.016), 0.36];
        k.beam(p(i - 3), p(i - 2), 0.035, P.plain, trim, 6);
      }
      k.ball([0, 1.16, 0.36], 0.07, P.plain, trim, 1, undefined, 8);
    },
  ],
  queen: [
    (k, coat, trim) => {
      folds(k, [[0.92, 0.04], [0.82, 0.3], [0.5, 0.85], [0.3, 1.16]], P.cloth, coat, 13, 0.08);
      folds(k, [[0.95, 0.02], [0.93, 0.16]], P.ermine, 1, 13, 0.08);
      k.plate([0, 0.2, 0.62], [[-0.28, 0], [0.28, 0], [0.1, 0.94], [-0.1, 0.94]], 0.06, P.frieze, 1);
      k.turned([0, 1.12, 0], [[0.3, 0], [0.27, 0.08], [0.36, 0.4], [0.36, 0.5], [0.2, 0.62], [0.12, 0.72]], P.cloth, trim, 16);
      for (const s of [-1, 1]) k.ball([s * 0.14, 1.5, 0.24], 0.15, P.cloth, trim, 0.95, undefined, 12);
      for (let i = 0; i < 4; i++) k.beam([-0.08, 1.2 + i * 0.07, 0.32], [0.08, 1.26 + i * 0.07, 0.33], 0.014, P.plain, coat, 4);
      // Necklace, standing collar, long hair.
      for (let i = 0; i < 9; i++) k.ball([Math.sin((i - 4) * 0.3) * 0.22, 1.72 - Math.cos((i - 4) * 0.3) * 0.07, 0.12 + Math.cos((i - 4) * 0.3) * 0.12], 0.03, P.plain, 1, 1, undefined, 7);
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + (i - 4) * 0.28;
        k.reshape((c) => c.plate([0, 0, 0], [[-0.06, 0], [0.06, 0], [0.11, 0.5], [0, 0.58], [-0.11, 0.5]], 0.03, P.plain, 1), (g) => g.rotateX(0.3).translate(0, 1.7, 0.2).rotateY(a));
      }
      k.tube([0, 1.76, 0], 0.1, 0.11, 0.16, P.plain, 1, 10);
      face(k, 2.1, false);
      for (let i = 0; i < 11; i++) {
        const a = Math.PI + (i - 5) * 0.3;
        k.beam([Math.sin(a) * 0.23, 2.3, Math.cos(a) * 0.23], [Math.sin(a) * 0.3, 1.66 + Math.abs(i - 5) * 0.03, Math.cos(a) * 0.32], 0.065, P.stripes, 0.5, 6);
      }
      crown(k, 2.34, 8, false);
    },
    shoe, shoe,
    (k, coat, trim) => {
      k.ball([0, -0.02, 0], 0.25, P.stripes, 1, 0.9, undefined, 14);
      sleeve(k, P.cloth, coat, trim);
      // Open fan.
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) * 0.3;
        k.plate([0.02, -0.6, 0.46], [[0, 0], [Math.sin(a - 0.14) * 0.46, Math.cos(a - 0.14) * 0.46], [Math.sin(a) * 0.5, Math.cos(a) * 0.5], [Math.sin(a + 0.14) * 0.46, Math.cos(a + 0.14) * 0.46]].reverse() as Corner[], 0.03, P.plain, i % 2 ? 1 : 0.02);
      }
    },
    (k, coat, trim) => {
      k.ball([0, -0.02, 0], 0.25, P.stripes, 1, 0.9, undefined, 14);
      sleeve(k, P.cloth, coat, trim);
      k.tube([0, -0.95, 0.4], 0.03, 0.03, 1.1, P.plain, trim, 7);
      k.ball([0, 0.22, 0.4], 0.1, P.steel, coat, 1, undefined, 10);
      for (let i = 0; i < 5; i++) k.ball([Math.sin(i * 1.26) * 0.09, 0.3, 0.4 + Math.cos(i * 1.26) * 0.09], 0.03, P.plain, trim, 1, undefined, 6);
    },
  ],
  king: [
    (k, coat, trim) => {
      folds(k, [[0.74, 0.04], [0.64, 0.5], [0.5, 1.1], [0.5, 1.5], [0.3, 1.8]], P.cloth, coat, 9, 0.06);
      folds(k, [[0.78, 0.02], [0.76, 0.2]], P.ermine, 1, 9, 0.06);
      folds(k, [[0.98, 0.04], [0.84, 0.6], [0.62, 1.3], [0.46, 1.74]], P.cloth, trim, 11, 0.08, 0.5, -0.34);
      folds(k, [[1.01, 0.02], [0.98, 0.2]], P.ermine, 1, 11, 0.08, 0.5, -0.34);
      k.box([0, 0.12, 0.62], [0.26, 1.1, 0.06], P.ermine, 1);
      k.tube([0, 1.08, 0], 0.53, 0.54, 0.13, P.plain, trim, 18);
      k.round([0, 1.14, 0.54], 0.12, 0.08, 'z', P.plain, 1, 14);
      // Ermine shoulder cape and a chain of office.
      k.turned([0, 1.44, 0], [[0.66, 0], [0.64, 0.14], [0.5, 0.34], [0.26, 0.44]], P.ermine, 1, 20);
      for (let i = 0; i < 11; i++) {
        const a = (i - 5) * 0.22;
        k.ball([Math.sin(a) * 0.5, 1.62 - Math.cos(a) * 0.14, 0.2 + Math.cos(a) * 0.36], 0.04, P.plain, i % 2 ? 1 : 0.02, 1, undefined, 7);
      }
      face(k, 2.12, true);
      crown(k, 2.34, 8, true);
    },
    shoe, shoe,
    (k, coat, trim) => {
      sleeve(k, P.cloth, coat, trim);
      k.ball([0, -0.46, 0.42], 0.15, P.steel, 1, 1, undefined, 12);
      k.ring([0, -0.46, 0.42], 0.155, 0.02, 'y', P.plain, 0.02, 14);
      k.box([0, -0.32, 0.42], [0.04, 0.2, 0.04], P.plain, trim);
      k.box([0, -0.24, 0.42], [0.14, 0.04, 0.04], P.plain, trim);
    },
    (k, coat, trim) => {
      sleeve(k, P.cloth, coat, trim);
      k.tube([0, -1.6, 0.38], 0.035, 0.04, 2.5, P.stripes, 1, 8);
      chessHead(k, 0.96);
    },
  ],
};

/** Small king's head for the top of the sceptre. */
function chessHead(k: Kit, y: number): void {
  k.turned([0, y, 0.38], [[0.1, 0], [0.05, 0.05], [0.13, 0.22], [0.1, 0.26], [0, 0.28]], P.plain, 1, 10);
  k.box([0, y + 0.26, 0.38], [0.04, 0.2, 0.04], P.plain, 0.02);
  k.box([0, y + 0.34, 0.38], [0.14, 0.04, 0.04], P.plain, 0.02);
}

/** Geometry of one limb. */
function limbGeometry(draw: Limb, black: boolean): BufferGeometry {
  const k = new Kit();
  draw(k, black ? 0.03 : 1, black ? 1 : 0.03);
  return k.merge();
}

/** A group of identical figures, drawn as five instanced limbs. */
export class Troop {
  /** Scene node that holds the limbs. */
  readonly node = new Object3D();
  private readonly limbs: InstancedMesh[];
  private readonly root = new Matrix4();
  private readonly local = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly one = new Vector3(1, 1, 1);
  private used = 0;

  constructor(private readonly room: number, private readonly role: Role, black: boolean) {
    this.limbs = ROLES[role].map((draw) => {
      const mesh = new InstancedMesh(limbGeometry(draw, black), inkMaterial, room);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      // Figures stay bright in the shade, so that they stand out like pieces on a board.
      mesh.receiveShadow = false;
      this.node.add(mesh);
      return mesh;
    });
  }

  /** Starts a frame without figures; every visible figure then needs one call of put or seat. */
  clear(): void {
    this.used = 0;
    for (const limb of this.limbs) limb.count = 0;
  }

  /** Adds one figure on its feet. The seed makes its fall differ from the falls of the others. */
  put(at: Vector3, heading: number, pose: Pose, seed = 0): void {
    const bob = Math.abs(Math.cos(pose.stride)) * (pose.stride ? 0.07 : 0);
    this.turn.setFromEuler(new Euler(0, heading, 0));
    this.root.compose(new Vector3(at.x, at.y + bob, at.z), this.turn, this.one);
    this.draw(pose, seed);
  }

  /** Adds one figure on a ride; the matrix is the place and the slope of the ride. */
  seat(ride: Matrix4, pose: Pose, seed = 0): void {
    const horse = pose.seat === 'horse';
    this.root.copy(ride).multiply(this.local.makeTranslation(0, horse ? 1.02 : 0.16, horse ? -0.1 : -0.42));
    this.draw(pose, seed);
  }

  /** Sets the limbs of the next figure from the root matrix. */
  private draw(pose: Pose, seed: number): void {
    if (this.used >= this.room) return;
    const { stride, swing, burst, seat } = pose;
    // People in robes take small steps.
    const robe = this.role === 'bishop' || this.role === 'queen' || this.role === 'king';
    const step = Math.sin(stride) * (robe ? 0.3 : 0.75);
    const scale = burst > 1.5 ? 0.0001 : 1;
    const blow = -Math.sin(swing * Math.PI) * 2.3;
    const angles = seat
      ? [seat === 'bike' ? 0.5 : 0.12, -0.75, -0.75, -0.95, -0.95 + blow]
      : [0, step, -step, -step * 0.4, step * (robe ? 0.2 : 0.5) + blow];
    this.limbs.forEach((limb, i) => {
      const joint = new Vector3(...JOINTS[i]);
      // Riders spread their legs around the body of the ride.
      const spin = new Euler(angles[i], 0, seat && (i === 1 || i === 2) ? (i === 1 ? 1 : -1) * (seat === 'horse' ? 0.42 : 0.2) : 0);
      if (burst > 0) {
        // Each limb flies its own way, bounces once at most and stays on the ground.
        const away = i * 2.4 + seed;
        joint.x += Math.sin(away) * burst * 2.6;
        joint.z += (Math.cos(away) - 1.2) * burst * 2.6;
        joint.y = Math.max(0.2, joint.y + burst * 5 - burst * burst * 11);
        spin.set(burst * (5 + i), away, burst * (3 + i));
      }
      this.local.compose(joint, new Quaternion().setFromEuler(spin), new Vector3(scale, scale, scale));
      limb.setMatrixAt(this.used, this.local.premultiply(this.root));
      limb.count = this.used + 1;
      limb.instanceMatrix.needsUpdate = true;
    });
    this.used++;
  }
}
