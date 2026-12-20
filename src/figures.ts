// The living chess pieces: five jointed limbs for each role, drawn as instanced meshes.
import { Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three/webgpu';
import type { BufferGeometry, InstancedMesh } from 'three/webgpu';
import type { Mount } from './city';
import { P, solid } from './kit';
import type { Corner, Kit, Triple } from './kit';
import { around, cross, scaled, spread } from './props';
import { instances } from './surface';

/** Kinds of figure; the hero is the white knight that the player moves. */
export type Role = 'hero' | 'pawn' | 'rook' | 'bishop' | 'queen' | 'king';

/** Joint positions of a figure, in metres: body, left leg, right leg, left arm, right arm. */
const JOINTS: Triple[] = [[0, 0, 0], [0.24, 0.95, 0], [-0.24, 0.95, 0], [0.6, 1.72, 0], [-0.6, 1.72, 0]];

/** What a figure does this frame. */
type Pose = { stride: number; swing: number; burst: number; seat?: Mount };

/** Place of a rider on each ride, the lean of the body, and the turn of each leg around the body of the ride. */
const SEATS: Record<Mount, { at: Triple; lean: number; spread: number }> = {
  horse: { at: [0, 1.02, -0.1], lean: 0.12, spread: 0.42 },
  bike: { at: [0, 0.16, -0.42], lean: 0.5, spread: 0.2 },
};

/** Turn of each limb around its joint, as [forward, sideways] in the order of the joints. */
function turns(role: Role, { stride, swing, seat }: Pose): Corner[] {
  const blow = -Math.sin(swing * Math.PI) * 2.3;
  if (seat) {
    const { lean, spread } = SEATS[seat];
    return [[lean, 0], [-0.75, spread], [-0.75, -spread], [-0.95, 0], [-0.95 + blow, 0]];
  }
  // People in robes take small steps.
  const [pace, reach] = ['bishop', 'queen', 'king'].includes(role) ? [0.3, 0.2] : [0.75, 0.5];
  const step = Math.sin(stride) * pace;
  return [[0, 0], [step, 0], [-step, 0], [-step * 0.4, 0], [step * reach + blow, 0]];
}

/** Moves and turns a limb of a figure that breaks: each one flies its own way, bounces once at most and stays on the ground. */
function fling(joint: Vector3, spin: Euler, burst: number, i: number, seed: number): void {
  const away = i * 2.4 + seed;
  joint.x += Math.sin(away) * burst * 2.6;
  joint.z += (Math.cos(away) - 1.2) * burst * 2.6;
  joint.y = Math.max(0.2, joint.y + burst * 5 - burst * burst * 11);
  spin.set(burst * (5 + i), away, burst * (3 + i));
}

/** Draws one limb around its joint; coat is the tone of the side and trim is its opposite. */
type Limb = (k: Kit, coat: number, trim: number) => void;

/** Outline of a heater shield, about 1 m high. */
const SHIELD: Corner[] = [[0, -0.56], [0.24, -0.34], [0.39, -0.04], [0.42, 0.42], [0, 0.47], [-0.42, 0.42], [-0.39, -0.04], [-0.24, -0.34]];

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
  k.ball([0, -0.42, 0.04], 0.175, P.steel, coat, 1, 12);
  for (const x of [0.13, -0.13]) k.round([x, -0.42, 0.03], 0.13, 0.07, 'x', P.steel, coat, 10);
  k.turned([0, -0.88, 0], [[0.13, 0], [0.12, 0.08], [0.18, 0.3], [0.16, 0.42]], P.steel, coat, 12);
  k.box([0, -0.82, 0.15], [0.03, 0.34, 0.04], P.plain, trim);
  for (let i = 0; i < 3; i++) k.box([0, -0.95, 0.02 + i * 0.14], [0.3 - i * 0.06, 0.18 - i * 0.04, 0.2], P.steel, coat);
  k.tube([0, -0.95, 0.4], 0.02, 0.09, 0.1, P.steel, coat, 8);
};

/** Shoulder of three overlapping plates, mail sleeve, elbow cup, forearm plate and gauntlet. */
const steelArm: Limb = (k, coat, trim) => {
  for (let i = 0; i < 3; i++) k.ball([0, 0.07 - i * 0.1, 0], 0.27 - i * 0.025, P.steel, coat, 0.72, 14);
  k.ball([0, 0.2, 0], 0.05, P.plain, trim, 1, 8);
  k.tube([0, -0.36, 0.02], 0.15, 0.13, 0.28, P.mail, coat, 10);
  k.ball([0, -0.36, 0.02], 0.15, P.steel, coat, 1, 10);
  k.ball([0, -0.36, -0.1], 0.07, P.steel, coat, 1, 8);
  k.beam([0, -0.38, 0.04], [0, -0.58, 0.26], 0.12, P.steel, coat, 10);
  k.beam([0, -0.52, 0.2], [0, -0.58, 0.27], 0.17, P.steel, coat, 10);
  k.ball([0, -0.6, 0.31], 0.12, P.steel, coat, 1, 9);
};

/** Cuirass, mail skirt, hip plates, belt and neck guard. */
const steelTrunk: Limb = (k, coat, trim) => {
  folds(k, [[0.5, 0.62], [0.42, 0.9], [0.36, 1.12]], P.mail, coat, 9, 0.06);
  for (let i = 0; i < 7; i++) {
    k.reshape((c) => {
      c.plate([0, 0, 0], [[-0.15, 0], [0, -0.07], [0.15, 0], [0.17, 0.34], [-0.17, 0.34]], 0.05, P.steel, coat);
      c.ball([0, 0.05, 0.03], 0.025, P.plain, trim, 1, 6);
    }, (g) => g.rotateX(0.16).translate(0, 0.82, 0.44).rotateY((i * Math.PI * 2) / 7 + 0.45));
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
  for (const s of [-1, 1]) k.round([s * 0.32, 2.26, 0.02], 0.07, 0.05, 'x', P.plain, trim, 10);
};

/** Shield on the left forearm with a border, a cross and rivets. */
const shield: Limb = (k, coat, trim) => {
  const [x, y, z]: Triple = [0.12, -0.5, 0.42];
  k.plate([x, y, z], SHIELD, 0.07, P.plain, trim);
  k.plate([x, y, z + 0.03], scaled(SHIELD, 0.88), 0.06, P.plain, coat);
  cross(k, [x, y - 0.44, z + 0.07], [0.7, 0.84, 0.04], 0.1, 0.5, trim);
  k.ball([x, y + 0.11, z + 0.09], 0.09, P.steel, coat, 1, 10);
  for (const [dx, dy] of [[-0.35, 0.36], [0.35, 0.36], [-0.33, 0], [0.33, 0], [0, -0.46]]) k.ball([x + dx, y + dy, z + 0.05], 0.025, P.plain, coat, 1, 6);
};

/** Spear with a leaf blade, a collar and a small pennon. */
const spear: Limb = (k, coat, trim) => {
  k.tube([-0.02, -1.65, 0.32], 0.03, 0.035, 3.1, P.plain, trim, 7);
  k.plate([-0.02, 1.44, 0.32], [[-0.04, 0], [0.04, 0], [0.12, 0.16], [0, 0.52], [-0.12, 0.16]], 0.05, P.steel, coat);
  k.ring([-0.02, 1.42, 0.32], 0.05, 0.025, 'y', P.plain, coat, 8);
  k.plate([-0.06, 1.02, 0.32], [[0, 0.02], [0, 0.34], [-0.62, 0.18]], 0.03, P.checker);
};

/** Long sword with a fuller, a curved guard and a round pommel. */
const sword: Limb = (k, coat, trim) => {
  k.plate([0, -0.5, 0.36], [[-0.075, 0], [0.075, 0], [0.055, 1.5], [0, 1.72], [-0.055, 1.5]], 0.045, P.steel, coat);
  k.box([0, -0.46, 0.36], [0.02, 1.4, 0.06], P.plain, trim);
  k.beam([-0.3, -0.48, 0.36], [0.3, -0.48, 0.36], 0.04, P.plain, trim, 7);
  for (const s of [-1, 1]) k.ball([s * 0.3, -0.46, 0.36], 0.06, P.plain, trim, 1, 8);
  k.tube([0, -0.76, 0.36], 0.035, 0.035, 0.28, P.stripes, 1, 8);
  k.ball([0, -0.8, 0.36], 0.07, P.steel, coat, 1, 10);
};

/** Head with a face that looks to +z. */
function face(k: Kit, y: number, beard: boolean): void {
  k.ball([0, y, 0], 0.27, P.plain, 1, 1.12, 16);
  k.ball([0, y - 0.02, 0.27], 0.055, P.plain, 1, 1.3, 8);
  for (const s of [-1, 1]) {
    k.ball([s * 0.1, y + 0.05, 0.235], 0.035, P.plain, 0.02, 1.2, 8);
    k.beam([s * 0.04, y + 0.13, 0.26], [s * 0.17, y + 0.15, 0.21], 0.018, P.plain, 0.02, 4);
    k.ball([s * 0.27, y, 0], 0.06, P.plain, 1, 1.3, 8);
  }
  if (!beard) return k.beam([-0.06, y - 0.13, 0.25], [0.06, y - 0.13, 0.25], 0.016, P.plain, 0.02, 4);
  for (const [i, a] of spread(7, 0.36).entries()) {
    k.beam([Math.sin(a) * 0.25, y - 0.08, Math.cos(a) * 0.2], [Math.sin(a) * 0.14, y - 0.5 + Math.abs(i - 3) * 0.05, 0.26], 0.06, P.ermine, 1, 6);
  }
  for (const s of [-1, 1]) k.beam([0, y - 0.07, 0.29], [s * 0.16, y - 0.12, 0.25], 0.035, P.plain, 1, 6);
}

/** Cloth arm with a wide cuff and a hand. */
const sleeve = (pattern: number): Limb => (k, tone, trim) => {
  k.ball([0, 0.02, 0], 0.2, pattern, tone, 1, 12);
  k.beam([0, 0, 0], [0, -0.4, 0.06], 0.14, pattern, tone, 10);
  k.beam([0, -0.36, 0.04], [0, -0.58, 0.28], 0.15, pattern, tone, 10);
  k.beam([0, -0.54, 0.24], [0, -0.6, 0.31], 0.2, P.ermine, 1, 12);
  k.ball([0, -0.62, 0.36], 0.09, P.plain, trim > 0.5 ? 1 : 0.95, 1, 9);
};

/** Shoe that shows under a robe. */
const shoe: Limb = (k, _coat, trim) => {
  k.box([0, -0.95, 0.08], [0.2, 0.12, 0.36], P.plain, trim);
  k.ball([0, -0.9, 0.26], 0.1, P.plain, trim, 0.7, 8);
};

/** Crown with points, balls and a jewelled band; arches close the crown of the king. */
function crown(k: Kit, arches: boolean): void {
  const y = 2.34;
  k.tube([0, y, 0], 0.3, 0.27, 0.14, P.frieze, 1, 18);
  k.ring([0, y, 0], 0.275, 0.025, 'y', P.plain, 0.02, 18);
  k.ring([0, y + 0.14, 0], 0.305, 0.02, 'y', P.plain, 1, 18);
  for (const [i, [sin, cos, a]] of around(8, 1).entries()) {
    const at = (r: number, h: number): Triple => [sin * r, y + h, cos * r];
    k.reshape((c) => c.plate([0, 0, 0], [[-0.08, 0], [0.08, 0], [0, 0.24]], 0.03), (g) => g.rotateX(0.12).translate(0, y + 0.14, 0.3).rotateY(a));
    k.ball(at(0.335, 0.4), 0.04, P.plain, 1, 1, 8);
    if (arches && i % 2 === 0) {
      k.beam(at(0.3, 0.16), at(0.24, 0.42), 0.03);
      k.beam(at(0.24, 0.42), [0, y + 0.52, 0], 0.03);
    }
  }
  if (!arches) return;
  k.ball([0, y + 0.2, 0], 0.26, P.cloth, 0.02, 0.9, 12);
  k.ball([0, y + 0.56, 0], 0.07, P.plain, 1, 1, 8);
  cross(k, [0, y + 0.6, 0], [0.17, 0.22, 0.05], 0.05, 0.08);
}

/** Plume of the hero: three rows of feathers that arch over the back. */
const plume: Limb = (k) => {
  for (const s of [-1, 0, 1]) {
    for (let i = 0; i < 8; i++) {
      const bend = i * 0.31 - 0.25;
      const r = 0.17 - Math.abs(i - 3) * 0.012;
      const out = 0.46 + (s ? -0.03 : 0.05);
      k.ball([s * (0.07 + i * 0.008), 2.3 + Math.cos(bend) * out, -Math.sin(bend) * (out + i * 0.035)], r, P.leaves, s ? 0.75 : 1, 1, 9);
    }
  }
};

/** Cape of the hero with a fur collar, a border and a clasp. */
const cape: Limb = (k, _coat, trim) => {
  folds(k, [[0.82, 0.3], [0.7, 0.75], [0.54, 1.3], [0.42, 1.72]], P.checker, 1, 9, 0.1, 0.34, -0.36);
  folds(k, [[0.85, 0.24], [0.835, 0.42]], P.plain, 0.02, 9, 0.1, 0.35, -0.36);
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * 0.42 + Math.PI;
    k.ball([Math.sin(a) * 0.42, 1.76 - Math.abs(Math.sin(a)) * 0.04, Math.cos(a) * 0.36], 0.13, P.ermine, 1, 0.85, 9);
  }
  for (const s of [-1, 1]) k.round([s * 0.34, 1.7, 0.3], 0.07, 0.06, 'z', P.plain, trim, 10);
  k.beam([-0.34, 1.7, 0.33], [0.34, 1.7, 0.33], 0.02, P.plain, trim, 4);
};

/** Scabbard on the left hip. */
const scabbard: Limb = (k, coat, trim) => {
  k.beam([0.42, 1.12, 0.1], [0.62, 0.3, -0.62], 0.05, P.plain, trim, 6);
  k.ball([0.62, 0.28, -0.64], 0.07, P.steel, coat, 1, 8);
};

/** Short feather crest of a pawn. */
const crest: Limb = (k, coat) => {
  for (let i = 0; i < 5; i++) k.ball([0, 2.68 - i * i * 0.022, -0.02 - i * 0.085], 0.1 - i * 0.008, P.leaves, coat < 0.5 ? 1 : 0.8, 1.1, 8);
};

/** Walking castle tower: blocks, arrow slits, a stone face and a crown of teeth. */
const castle: Limb = (k, coat) => {
  k.tube([0, 0.62, 0], 0.56, 0.66, 1.2, P.ashlar, coat, 12);
  k.tube([0, 1.78, 0], 0.76, 0.6, 0.2, P.plain, coat, 12);
  k.tube([0, 1.98, 0], 0.74, 0.74, 0.5, P.ashlar, coat, 12);
  for (const [x, z] of around(8, 0.62)) k.box([x, 2.48, z], [0.3, 0.26, 0.3], P.plain, coat);
  k.box([0, 2.28, 0.7], [0.62, 0.1, 0.16], P.plain, coat);
  for (const s of [-1, 1]) k.box([s * 0.17, 2.14, 0.7], [0.16, 0.12, 0.1], P.plain, 0.02);
  k.box([0, 2, 0.74], [0.12, 0.22, 0.14], P.plain, coat);
  k.arch([0, 0.8, 0.6], 0.34, 0.7, 0.12, P.door, 0.02);
  for (const s of [-1, 1]) k.box([s * 0.34, 1.3, 0.5], [0.08, 0.3, 0.1], P.plain, 0.02);
  for (let i = 0; i < 5; i++) k.ball([Math.sin(i * 2) * 0.6, 0.9 + i * 0.2, Math.cos(i * 2) * 0.58], 0.11, P.leaves, 1, 1, 7);
};

/** Leg of two stone blocks. */
const stoneLeg: Limb = (k, coat) => {
  k.box([0, -0.62, 0], [0.4, 0.5, 0.42], P.ashlar, coat);
  k.box([0, -0.95, 0.06], [0.48, 0.34, 0.62], P.ashlar, coat);
};

/** Arm of two stone blocks, on the left (1) or the right (-1). */
const stoneArm = (side: number): Limb => (k, coat) => {
  k.ball([side * 0.2, 0, 0], 0.26, P.plain, coat, 1, 8);
  k.box([side * 0.24, -0.5, 0.02], [0.34, 0.5, 0.36], P.ashlar, coat);
  k.box([side * 0.24, -0.94, 0.06], [0.48, 0.46, 0.5], P.ashlar, coat);
};

/** Robes, stole, head and mitre of the bishop. */
const vestments: Limb = (k, coat, trim) => {
  folds(k, [[0.66, 0.06], [0.52, 0.6], [0.4, 1.2], [0.46, 1.6], [0.24, 1.86]], P.plain, coat, 11, 0.07);
  folds(k, [[0.73, 0.62], [0.62, 1], [0.5, 1.5], [0.26, 1.88]], P.cloth, trim, 9, 0.06, 0.92);
  // Stole with crosses, and a rope belt.
  for (const s of [-1, 1]) {
    k.reshape((c) => {
      c.box([0, 0, 0], [0.17, 1.3, 0.04]);
      for (const y of [0.1, 0.5, 0.9]) cross(c, [0, y, 0.03], [0.12, 0.16, 0.03], 0.04, 0.07);
    }, (g) => g.rotateX(-0.2).translate(s * 0.16, 0.5, 0.68));
  }
  face(k, 2.1, false);
  k.ring([0, 1.88, 0], 0.24, 0.06, 'y', P.plain, 1, 14);
  // Mitre: two leaves with a gap between them.
  const leaf: Corner[] = [[-0.27, 0], [0.27, 0], [0.34, 0.34], [0.2, 0.62], [0, 0.84], [-0.2, 0.62], [-0.34, 0.34]];
  for (const s of [-1, 1]) {
    k.plate([0, 2.28, s * 0.13], leaf, 0.1, P.plain, coat, 0.02);
    cross(k, [0, 2.32, s * 0.2], [0.44, 0.7, 0.04], 0.08, 0.24, trim);
    k.box([s * 0.1, 1.72, -0.3], [0.1, 0.6, 0.04], P.cloth);
  }
  k.tube([0, 2.24, 0], 0.29, 0.28, 0.12, P.frieze, 1, 16);
};

/** Book in the hand of the bishop. */
const book: Limb = (k) => {
  k.box([0, -0.66, 0.44], [0.3, 0.36, 0.1], P.plain, 0.02);
  k.box([0, -0.64, 0.5], [0.24, 0.32, 0.04], P.frieze);
};

/** Staff of the bishop with a spiral head. */
const crook: Limb = (k, _coat, trim) => {
  k.tube([0, -1.7, 0.36], 0.035, 0.04, 2.9, P.stripes, 1, 8);
  for (let i = 0; i < 12; i++) {
    const p = (t: number): Triple => [Math.sin(t * 0.62) * (0.27 - t * 0.016) + 0.02, 1.42 - Math.cos(t * 0.62) * (0.27 - t * 0.016), 0.36];
    k.beam(p(i - 3), p(i - 2), 0.035, P.plain, trim, 6);
  }
  k.ball([0, 1.16, 0.36], 0.07, P.plain, trim, 1, 8);
};

/** Gown, hair, head and crown of the queen. */
const gown: Limb = (k, coat, trim) => {
  folds(k, [[0.92, 0.04], [0.82, 0.3], [0.5, 0.85], [0.3, 1.16]], P.cloth, coat, 13, 0.08);
  folds(k, [[0.95, 0.02], [0.93, 0.16]], P.ermine, 1, 13, 0.08);
  k.plate([0, 0.2, 0.62], [[-0.28, 0], [0.28, 0], [0.1, 0.94], [-0.1, 0.94]], 0.06, P.frieze);
  k.turned([0, 1.12, 0], [[0.3, 0], [0.27, 0.08], [0.36, 0.4], [0.36, 0.5], [0.2, 0.62], [0.12, 0.72]], P.cloth, trim, 16);
  for (const s of [-1, 1]) k.ball([s * 0.14, 1.5, 0.24], 0.15, P.cloth, trim, 0.95, 12);
  for (let i = 0; i < 4; i++) k.beam([-0.08, 1.2 + i * 0.07, 0.32], [0.08, 1.26 + i * 0.07, 0.33], 0.014, P.plain, coat, 4);
  // Necklace, standing collar, long hair.
  for (const a of spread(9, 0.3)) k.ball([Math.sin(a) * 0.22, 1.72 - Math.cos(a) * 0.07, 0.12 + Math.cos(a) * 0.12], 0.03, P.plain, 1, 1, 7);
  for (const a of spread(9, 0.28)) {
    k.reshape((c) => c.plate([0, 0, 0], [[-0.06, 0], [0.06, 0], [0.11, 0.5], [0, 0.58], [-0.11, 0.5]], 0.03), (g) => g.rotateX(0.3).translate(0, 1.7, 0.2).rotateY(Math.PI + a));
  }
  k.tube([0, 1.76, 0], 0.1, 0.11, 0.16, P.plain, 1, 10);
  face(k, 2.1, false);
  for (let i = 0; i < 11; i++) {
    const a = Math.PI + (i - 5) * 0.3;
    k.beam([Math.sin(a) * 0.23, 2.3, Math.cos(a) * 0.23], [Math.sin(a) * 0.3, 1.66 + Math.abs(i - 5) * 0.03, Math.cos(a) * 0.32], 0.065, P.stripes, 0.5, 6);
  }
  crown(k, false);
};

/** Puffed top of a sleeve of the queen. */
const puff: Limb = (k) => k.ball([0, -0.02, 0], 0.25, P.stripes, 1, 0.9, 14);

/** Open fan of the queen. */
const fan: Limb = (k) => {
  for (const [i, a] of spread(7, 0.3).entries()) {
    k.plate([0.02, -0.6, 0.46], [[0, 0], [Math.sin(a - 0.14) * 0.46, Math.cos(a - 0.14) * 0.46], [Math.sin(a) * 0.5, Math.cos(a) * 0.5], [Math.sin(a + 0.14) * 0.46, Math.cos(a + 0.14) * 0.46]].reverse() as Corner[], 0.03, P.plain, i % 2 ? 1 : 0.02);
  }
};

/** Sceptre of the queen. */
const wand: Limb = (k, coat, trim) => {
  k.tube([0, -0.95, 0.4], 0.03, 0.03, 1.1, P.plain, trim, 7);
  k.ball([0, 0.22, 0.4], 0.1, P.steel, coat, 1, 10);
  for (let i = 0; i < 5; i++) k.ball([Math.sin(i * 1.26) * 0.09, 0.3, 0.4 + Math.cos(i * 1.26) * 0.09], 0.03, P.plain, trim, 1, 6);
};

/** Robes, chain, head and crown of the king. */
const regalia: Limb = (k, coat, trim) => {
  folds(k, [[0.74, 0.04], [0.64, 0.5], [0.5, 1.1], [0.5, 1.5], [0.3, 1.8]], P.cloth, coat, 9, 0.06);
  folds(k, [[0.78, 0.02], [0.76, 0.2]], P.ermine, 1, 9, 0.06);
  folds(k, [[0.98, 0.04], [0.84, 0.6], [0.62, 1.3], [0.46, 1.74]], P.cloth, trim, 11, 0.08, 0.5, -0.34);
  folds(k, [[1.01, 0.02], [0.98, 0.2]], P.ermine, 1, 11, 0.08, 0.5, -0.34);
  k.box([0, 0.12, 0.62], [0.26, 1.1, 0.06], P.ermine);
  k.tube([0, 1.08, 0], 0.53, 0.54, 0.13, P.plain, trim, 18);
  k.round([0, 1.14, 0.54], 0.12, 0.08, 'z', P.plain, 1, 14);
  // Ermine shoulder cape and a chain of office.
  k.turned([0, 1.44, 0], [[0.66, 0], [0.64, 0.14], [0.5, 0.34], [0.26, 0.44]], P.ermine, 1, 20);
  for (const [i, a] of spread(11, 0.22).entries()) {
    k.ball([Math.sin(a) * 0.5, 1.62 - Math.cos(a) * 0.14, 0.2 + Math.cos(a) * 0.36], 0.04, P.plain, i % 2 ? 1 : 0.02, 1, 7);
  }
  face(k, 2.12, true);
  crown(k, true);
};

/** Orb with a cross in the hand of the king. */
const orb: Limb = (k, _coat, trim) => {
  k.ball([0, -0.46, 0.42], 0.15, P.steel, 1, 1, 12);
  k.ring([0, -0.46, 0.42], 0.155, 0.02, 'y', P.plain, 0.02, 14);
  cross(k, [0, -0.32, 0.42], [0.14, 0.2, 0.04], 0.04, 0.08, trim);
};

/** Sceptre of the king with the head of a chess king on top. */
const sceptre: Limb = (k) => {
  k.tube([0, -1.6, 0.38], 0.035, 0.04, 2.5, P.stripes, 1, 8);
  k.turned([0, 0.96, 0.38], [[0.1, 0], [0.05, 0.05], [0.13, 0.22], [0.1, 0.26], [0, 0.28]], P.plain, 1, 10);
  cross(k, [0, 1.22, 0.38], [0.14, 0.2, 0.04], 0.04, 0.08);
};

/** Joins parts that move as one limb. */
const joined = (...parts: Limb[]): Limb => (k, coat, trim) => parts.forEach((draw) => draw(k, coat, trim));

/** Sleeves of the bishop, and of the queen and the king. */
const plainSleeve = sleeve(P.plain);
const clothSleeve = sleeve(P.cloth);

/** Limbs of each role, in the order of the joints. */
const ROLES: Record<Role, Limb[]> = {
  hero: [joined(steelTrunk, helmet, plume, cape, scabbard), steelLeg, steelLeg, joined(steelArm, shield), joined(steelArm, sword)],
  pawn: [joined(steelTrunk, helmet, crest), steelLeg, steelLeg, joined(steelArm, shield), joined(steelArm, spear)],
  rook: [castle, stoneLeg, stoneLeg, stoneArm(1), stoneArm(-1)],
  bishop: [vestments, shoe, shoe, joined(plainSleeve, book), joined(plainSleeve, crook)],
  queen: [gown, shoe, shoe, joined(puff, clothSleeve, fan), joined(puff, clothSleeve, wand)],
  king: [regalia, shoe, shoe, joined(clothSleeve, orb), joined(clothSleeve, sceptre)],
};

/** Limbs that are ready, in white and in black; the troops share them. */
const made = [new Map<Limb, BufferGeometry>(), new Map<Limb, BufferGeometry>()];

/** Geometry of one limb. */
function limbGeometry(draw: Limb, black: boolean): BufferGeometry {
  const ready = made[Number(black)];
  const form = ready.get(draw) ?? solid((k) => draw(k, black ? 0.03 : 1, black ? 1 : 0.03));
  ready.set(draw, form);
  return form;
}

/** A group of identical figures, drawn as five instanced limbs. */
export class Troop {
  /** Scene node that holds the limbs. */
  readonly node = new Object3D();
  /** One mesh for each limb, and the place of a figure and of its limb while they are drawn. */
  private readonly limbs: InstancedMesh[];
  private readonly root = new Matrix4();
  private readonly local = new Matrix4();

  constructor(private readonly room: number, private readonly role: Role, black: boolean) {
    this.limbs = ROLES[role].map((draw) => instances(limbGeometry(draw, black), room));
    this.node.add(...this.limbs);
  }

  /** Starts a frame without figures; every visible figure then needs one call of put or seat. */
  clear(): void {
    for (const limb of this.limbs) limb.count = 0;
    this.node.visible = false;
  }

  /** Adds one figure on its feet. The seed makes its fall differ from the falls of the others. */
  put(at: Vector3, heading: number, pose: Pose, seed = 0): void {
    const bob = Math.abs(Math.cos(pose.stride)) * (pose.stride ? 0.07 : 0);
    this.root.makeRotationY(heading).setPosition(at.x, at.y + bob, at.z);
    this.draw(pose, seed);
  }

  /** Adds one figure on a ride; the matrix is the place and the slope of the ride. */
  seat(ride: Matrix4, pose: Required<Pose>): void {
    this.root.copy(ride).multiply(this.local.makeTranslation(...SEATS[pose.seat].at));
    this.draw(pose, 0);
  }

  /** Sets the limbs of the next figure from the root matrix. */
  private draw(pose: Pose, seed: number): void {
    const used = this.limbs[0].count;
    if (used >= this.room) return;
    this.node.visible = true;
    const scale = pose.burst > 1.5 ? 0.0001 : 1;
    const angles = turns(this.role, pose);
    this.limbs.forEach((limb, i) => {
      const joint = new Vector3(...JOINTS[i]);
      const [forward, sideways] = angles[i];
      const spin = new Euler(forward, 0, sideways);
      if (pose.burst > 0) fling(joint, spin, pose.burst, i, seed);
      this.local.compose(joint, new Quaternion().setFromEuler(spin), new Vector3(scale, scale, scale));
      limb.setMatrixAt(used, this.local.premultiply(this.root));
      limb.count = used + 1;
      limb.instanceMatrix.needsUpdate = true;
    });
  }
}
