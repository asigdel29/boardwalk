// Pictures of the horses and the dirt bikes: instanced parts that follow the speed and the slope of each ride.
import { Euler, InstancedMesh, Matrix4, Object3D } from 'three/webgpu';
import type { Mount } from './city';
import { Kit, P } from './kit';
import type { Triple } from './kit';
import { chessPiece } from './props';
import { inkMaterial } from './surface';

/** State of a ride that the picture needs. */
type MountPose = { heading: number; nose: number; lean: number; steer: number; travelled: number; speed: number; air: number };

/** Horse without legs, in the armour and the cloth of a tournament. */
function horseBody(k: Kit): void {
  k.reshape((c) => c.turned([0, 0, 0], [[0, 0], [0.34, 0.06], [0.48, 0.3], [0.44, 0.9], [0.5, 1.5], [0.38, 1.8], [0, 1.9]], P.plain, 1, 18), (g) => g.rotateX(Math.PI / 2).scale(0.86, 1, 1).translate(0, 1.5, -0.95));
  // Neck, head, ears and eyes.
  k.reshape((c) => c.tube([0, 0, 0], 0.17, 0.33, 1.15, P.plain, 1, 14), (g) => g.rotateX(0.62).translate(0, 1.66, 0.62));
  k.reshape((c) => {
    c.turned([0, 0, 0], [[0.2, 0], [0.24, 0.16], [0.17, 0.5], [0.14, 0.72], [0.15, 0.8], [0, 0.86]], P.plain, 1, 12);
    c.box([0, 0.05, 0.15], [0.2, 0.62, 0.1], P.steel, 1);
    c.tube([0, 0.22, 0.19], 0, 0.05, 0.4, P.stripes, 1, 6);
  }, (g) => g.rotateX(2.05).translate(0, 2.62, 1.16));
  for (const s of [-1, 1]) {
    k.reshape((c) => c.tube([0, 0, 0], 0, 0.07, 0.24, P.plain, 1, 6), (g) => g.rotateZ(-s * 0.2).translate(s * 0.11, 2.72, 1.12));
    k.ball([s * 0.19, 2.5, 1.36], 0.045, P.plain, 0.02, 1, undefined, 7);
    k.ball([s * 0.1, 2.3, 1.86], 0.03, P.plain, 0.02, 1, undefined, 6);
    // Reins and cheek straps.
    k.beam([s * 0.16, 2.34, 1.76], [s * 0.26, 2.05, 0.25], 0.018, P.plain, 0.02, 4);
    k.beam([s * 0.17, 2.34, 1.74], [s * 0.2, 2.72, 1.3], 0.018, P.plain, 0.02, 4);
    k.beam([s * 0.46, 1.9, -0.1], [s * 0.5, 1.2, 0.14], 0.02, P.plain, 0.02, 4);
    k.ring([s * 0.5, 1.12, 0.14], 0.09, 0.02, 'x', P.steel, 1, 10);
    // Cloth of checks with a scalloped hem, in front of and behind the rider.
    for (const [z, d] of [[-0.62, 0.95], [0.66, 0.5]]) {
      k.box([s * 0.45, 0.98, z], [0.05, 0.78, d], P.checker, 1);
      k.box([s * 0.46, 0.94, z], [0.06, 0.07, d + 0.03], P.plain, 0.02);
      k.box([s * 0.46, 1.72, z], [0.06, 0.05, d + 0.03], P.plain, 0.02);
    }
  }
  k.reshape((c) => c.tube([0, 0, 0], 0.5, 0.5, 0.95, P.cloth, 1, 16), (g) => g.rotateX(Math.PI / 2).scale(0.92, 0.94, 1).translate(0, 1.5, -1.08));
  k.ring([0, 2.2, 1.0], 0.23, 0.04, 'y', P.steel, 1, 12);
  // Mane and tail.
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    k.ball([0, 2.78 - t * 1, 1.0 - t * 0.78], 0.15 - t * 0.02, P.plain, i % 2 ? 0.02 : 0.1, 1.2, undefined, 8);
  }
  for (let i = 0; i < 5; i++) {
    const s = (i - 2) * 0.05;
    k.beam([s * 0.5, 1.76, -0.95], [s, 1.5, -1.32], 0.07, P.plain, 0.02, 5);
    k.beam([s, 1.5, -1.32], [s * 1.6, 0.75, -1.4 - Math.abs(s)], 0.06, P.plain, i % 2 ? 0.3 : 0.02, 5);
  }
  // Saddle.
  k.box([0, 1.9, -0.08], [0.56, 0.12, 0.7], P.planks, 1);
  k.box([0, 1.94, -0.45], [0.54, 0.34, 0.1], P.steel, 1);
  k.box([0, 1.94, 0.28], [0.4, 0.26, 0.1], P.steel, 1);
}

/** Upper part of a leg, down from its joint. */
function thigh(k: Kit): void {
  k.tube([0, -0.62, 0], 0.2, 0.1, 0.7, P.plain, 1, 10);
  k.ball([0, -0.62, 0], 0.11, P.steel, 1, 1, undefined, 8);
}

/** Lower part of a leg with a feathered hoof, down from the knee. */
function shin(k: Kit): void {
  k.tube([0, -0.5, 0], 0.09, 0.07, 0.5, P.plain, 1, 8);
  k.tube([0, -0.56, 0], 0.09, 0.15, 0.2, P.ermine, 1, 8);
  k.tube([0, -0.66, 0.02], 0.1, 0.14, 0.13, P.plain, 0.02, 8);
}

/** Knobbly tyre with spokes, around its axle along x. */
function wheel(k: Kit): void {
  k.ring([0, 0, 0], 0.36, 0.085, 'x', P.plain, 0.02, 22);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    for (const s of [-0.05, 0.05]) k.reshape((c) => c.box([0, 0.42, 0], [0.07, 0.05, 0.07], P.plain, 0.02), (g) => g.rotateX(a + s * 2).translate(s, 0, 0));
  }
  k.ring([0, 0, 0], 0.27, 0.025, 'x', P.steel, 1, 18);
  k.round([0, 0, 0], 0.08, 0.2, 'x', P.steel, 1, 10);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    k.beam([0.03, Math.cos(a) * 0.27, Math.sin(a) * 0.27], [-0.03, -Math.cos(a) * 0.27, -Math.sin(a) * 0.27], 0.012, P.plain, 1, 3);
  }
}

/** Dirt bike without the wheels and the fork. */
function chassis(k: Kit): void {
  const bar = (a: Triple, b: Triple, r = 0.035, tone = 1): void => k.beam(a, b, r, P.plain, tone, 6);
  for (const s of [-1, 1]) {
    bar([s * 0.06, 0.98, 0.42], [s * 0.15, 0.4, 0.22]);
    bar([s * 0.15, 0.4, 0.22], [s * 0.15, 0.38, -0.22]);
    bar([s * 0.15, 0.38, -0.22], [s * 0.1, 0.86, -0.3]);
    bar([s * 0.15, 0.42, -0.2], [s * 0.13, 0.42, -0.72], 0.045, 0.02);
    bar([s * 0.1, 0.84, -0.3], [s * 0.08, 0.98, -0.86]);
    bar([s * 0.12, 0.38, -0.05], [s * 0.34, 0.36, -0.05], 0.03, 0.02);
    // Number plates with a chess pattern.
    k.reshape((c) => c.plate([0, 0, 0], [[-0.2, -0.13], [0.2, -0.13], [0.24, 0.15], [-0.16, 0.15]], 0.03, P.checker, 1), (g) => g.rotateY(s * Math.PI / 2).translate(s * 0.17, 0.82, -0.6));
  }
  bar([0.02, 0.46, -0.5], [0.02, 0.86, -0.34], 0.06, 0.02);
  // Engine with cooling ribs, a carburettor and a kick starter.
  k.box([0, 0.34, 0], [0.26, 0.26, 0.4], P.metal, 1);
  for (let i = 0; i < 6; i++) k.box([0, 0.6 + i * 0.045, 0.06], [0.27 - i * 0.01, 0.024, 0.27 - i * 0.01], P.steel, i % 2 ? 0.02 : 1);
  k.round([0.15, 0.46, -0.06], 0.12, 0.06, 'x', P.steel, 1, 14);
  k.round([-0.15, 0.46, -0.06], 0.09, 0.06, 'x', P.plain, 0.02, 12);
  bar([0.2, 0.46, -0.1], [0.24, 0.62, -0.24], 0.02, 0.02);
  // Exhaust that climbs along the right side.
  for (const [a, b] of [[[-0.02, 0.66, 0.2], [-0.16, 0.52, 0.32]], [[-0.16, 0.52, 0.32], [-0.2, 0.5, -0.1]], [[-0.2, 0.5, -0.1], [-0.2, 0.76, -0.5]]] as [Triple, Triple][]) bar(a, b, 0.04);
  k.beam([-0.2, 0.76, -0.45], [-0.2, 0.9, -0.95], 0.075, P.metal, 1, 10);
  // Tank, seat, rear mudguard and lamp.
  k.reshape((c) => c.ball([0, 0, 0], 0.22, P.steel, 1, 0.8, undefined, 14), (g) => g.scale(0.8, 1, 1.5).translate(0, 0.98, 0.16));
  k.round([0, 1.16, 0.2], 0.05, 0.05, 'y', P.plain, 0.02, 10);
  k.box([0, 0.94, -0.42], [0.24, 0.12, 0.85], P.cloth, 0.02);
  k.reshape((c) => c.box([0, 0, 0], [0.22, 0.03, 0.7], P.stripes, 1), (g) => g.rotateX(0.22).translate(0, 1.02, -1.08));
  k.box([0, 0.92, -1.36], [0.12, 0.08, 0.05], P.plain, 0.02);
}

/** Fork with the handlebar, the front mudguard and a small knight; its origin is the steering head. */
function fork(k: Kit): void {
  for (const s of [-1, 1]) {
    k.beam([s * 0.11, 0.08, -0.02], [s * 0.11, -0.64, 0.3], 0.035, P.steel, 1, 7);
    k.beam([s * 0.11, -0.3, 0.14], [s * 0.11, -0.64, 0.3], 0.05, P.plain, 0.02, 7);
    k.beam([0, 0.1, 0], [s * 0.2, 0.24, -0.06], 0.025, P.plain, 0.02, 5);
    k.beam([s * 0.2, 0.24, -0.06], [s * 0.44, 0.24, -0.16], 0.025, P.plain, 0.02, 5);
    k.beam([s * 0.32, 0.24, -0.11], [s * 0.46, 0.235, -0.17], 0.04, P.plain, 1, 6);
  }
  k.reshape((c) => c.box([0, 0, 0], [0.2, 0.03, 0.8], P.stripes, 1), (g) => g.rotateX(-0.16).translate(0, -0.16, 0.5));
  k.reshape((c) => c.box([0, 0, 0], [0.28, 0.3, 0.04], P.checker, 1), (g) => g.rotateX(-0.35).translate(0, -0.02, 0.16));
  k.round([0, 0.02, 0.26], 0.09, 0.06, 'z', P.plain, 1, 12);
  k.reshape((c) => chessPiece(c, 'knight', [0, 0, 0], 0.045, true), (g) => g.rotateY(-Math.PI / 2).translate(0, -0.1, 0.72));
}

/** Joints of the four legs and the phase of each in the gait. */
const LEGS: { at: Triple; phase: number }[] = [
  { at: [0.24, 1.34, 0.55], phase: 0 }, { at: [-0.24, 1.34, 0.55], phase: 0.6 },
  { at: [0.25, 1.36, -0.68], phase: 2.9 }, { at: [-0.25, 1.36, -0.68], phase: 3.5 },
];

/** Draws any number of horses and bikes. */
export class Stable {
  /** Scene node that holds the parts. */
  readonly node = new Object3D();
  private readonly parts: Record<'horse' | 'thigh' | 'shin' | 'chassis' | 'fork' | 'wheel', InstancedMesh>;
  private readonly root = new Matrix4();
  private readonly local = new Matrix4();

  constructor(room: number) {
    const part = (draw: (k: Kit) => void, count: number): InstancedMesh => {
      const k = new Kit();
      draw(k);
      const mesh = new InstancedMesh(k.merge(), inkMaterial, count);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      this.node.add(mesh);
      return mesh;
    };
    this.parts = {
      horse: part(horseBody, room), thigh: part(thigh, room * 4), shin: part(shin, room * 4),
      chassis: part(chassis, room), fork: part(fork, room), wheel: part(wheel, room * 2),
    };
  }

  /** Starts a frame without rides. */
  clear(): void {
    for (const mesh of Object.values(this.parts)) mesh.count = 0;
  }

  /** Adds one ride and returns its matrix, on which a rider can sit; the next call changes the matrix. */
  put(kind: Mount, at: { x: number; y: number; z: number }, pose: MountPose): Matrix4 {
    const { root, local, parts } = this;
    const pace = Math.min(1, Math.abs(pose.speed) / 9);
    const beat = pose.travelled * (kind === 'horse' ? 1.5 - pace * 0.45 : 0);
    const bob = kind === 'horse' && !pose.air ? Math.sin(beat * 2) * 0.07 * pace : 0;
    root.makeTranslation(at.x, at.y + bob, at.z).multiply(local.makeRotationFromEuler(new Euler(-pose.nose, pose.heading, pose.lean, 'YXZ')));
    if (kind === 'bike') {
      // The bike turns around its rear wheel and not around its middle.
      root.multiply(local.makeTranslation(0, Math.max(0, Math.sin(pose.nose)) * 0.72, 0));
      const spin = pose.travelled / 0.45;
      this.add(parts.chassis, root);
      const steering = new Matrix4().copy(root).multiply(local.makeTranslation(0, 1.02, 0.46)).multiply(new Matrix4().makeRotationY(-pose.steer * 0.35));
      this.add(parts.fork, steering);
      this.add(parts.wheel, new Matrix4().copy(steering).multiply(local.makeTranslation(0, -0.6, 0.3)).multiply(new Matrix4().makeRotationX(spin)));
      this.add(parts.wheel, new Matrix4().copy(root).multiply(local.makeTranslation(0, 0.42, -0.72)).multiply(new Matrix4().makeRotationX(spin)));
      return root;
    }
    this.add(parts.horse, root);
    for (const { at: joint, phase } of LEGS) {
      // Legs stretch out in a jump and fold while they swing forward.
      const swing = pose.air ? (joint[2] > 0 ? -0.9 : 0.8) : Math.sin(beat + phase) * 0.75 * pace;
      const fold = pose.air ? (joint[2] > 0 ? 1.5 : 0.3) : Math.max(0, Math.cos(beat + phase + 2.6)) * 1.3 * pace;
      const hip = new Matrix4().copy(root).multiply(local.makeTranslation(...joint)).multiply(new Matrix4().makeRotationX(swing));
      this.add(parts.thigh, hip);
      this.add(parts.shin, hip.multiply(local.makeTranslation(0, -0.64, 0)).multiply(new Matrix4().makeRotationX(fold)));
    }
    return root;
  }

  /** Adds one instance of a part. */
  private add(mesh: InstancedMesh, matrix: Matrix4): void {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(mesh.count++, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }
}
