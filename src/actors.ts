// Everything that moves without the player: people on the streets, traffic, trains, boats, smoke and birds.
import { InstancedMesh, Matrix4, Mesh, Object3D, Vector3 } from 'three/webgpu';
import type { BufferGeometry } from 'three/webgpu';
import { COLS, DEPTH, FAIR, KERB, centre, isStreet } from './city';
import type { Point } from './city';
import { Kit, P } from './kit';
import type { Corner } from './kit';
import { inkMaterial } from './surface';

/** Follows the streets at a fixed distance to the right of the centre line. */
export class StreetWalker {
  /** Place on the ground plane; y is the ground height. */
  readonly at = new Vector3();
  /** Direction of travel in radians; 0 looks along +z. */
  heading = 0;
  /** Metres walked, for the leg swing. */
  walked = 0;
  private tile: [number, number];
  private way: [number, number];
  private goal: Point;

  constructor(
    tile: [number, number],
    private readonly speed: number,
    private readonly offset: number,
  ) {
    this.tile = tile;
    this.way = this.choose([0, 0]);
    this.goal = this.corner(this.way, this.way);
    this.at.set(this.goal.x, 0, this.goal.z);
    this.heading = Math.atan2(this.way[0], this.way[1]);
  }

  /** Moves for one frame; a blocked walker waits. */
  step(dt: number, blocked: boolean): void {
    if (blocked) return;
    const dx = this.goal.x - this.at.x;
    const dz = this.goal.z - this.at.z;
    const distance = Math.hypot(dx, dz);
    const move = this.speed * dt;
    if (distance <= move) {
      this.tile = [this.tile[0] + this.way[0], this.tile[1] + this.way[1]];
      const next = this.choose(this.way);
      this.goal = this.corner(this.way, next);
      this.way = next;
      return;
    }
    this.at.x += (dx / distance) * move;
    this.at.z += (dz / distance) * move;
    this.at.y = 0;
    this.walked += move;
    this.heading = turnTo(this.heading, Math.atan2(dx, dz), dt * 8);
  }

  /** Picks the next direction: any street except straight back, unless it is a dead end. */
  private choose(from: [number, number]): [number, number] {
    const ways: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const free = ways.filter(([x, y]) => isStreet(this.tile[0] + x, this.tile[1] + y));
    const ahead = free.filter(([x, y]) => x !== -from[0] || y !== -from[1]);
    const options = ahead.length ? ahead : free;
    return options[Math.floor(Math.random() * options.length)];
  }

  /** Point in the current tile where the incoming lane meets the outgoing lane. */
  private corner(a: [number, number], b: [number, number]): Point {
    const c = centre(...this.tile);
    const straight = a[0] === b[0] && a[1] === b[1];
    const side = (d: [number, number]): Point => ({ x: -d[1] * this.offset, z: d[0] * this.offset });
    const one = side(a);
    const two = straight ? { x: 0, z: 0 } : side(b);
    return { x: c.x + one.x + two.x, z: c.z + one.z + two.z };
  }
}

/** Turns an angle toward another one by the shorter way. */
export function turnTo(from: number, to: number, amount: number): number {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * Math.min(1, amount);
}

/** Every street tile on the map. */
export function allStreets(): [number, number][] {
  const all: [number, number][] = [];
  for (let y = 0; y < DEPTH; y++) for (let x = 0; x < COLS; x++) if (isStreet(x, y)) all.push([x, y]);
  return all;
}

/** Street tiles spread over the map, to start walkers on. */
export function streetTiles(count: number, shift: number): [number, number][] {
  const all = allStreets();
  return Array.from({ length: count }, (_, i) => all[(shift + Math.floor((i * all.length) / count)) % all.length]);
}

/** Adds the parts that break up the flat panels of a car: bonnet, roof, boot, plates and the load of a van. */
function bodywork(k: Kit, van: boolean, coat: number, trim: number): void {
  const [start, high, end, low] = van ? [1.4, 1.28, 2.05, 1.18] : [1.15, 1.26, 2.05, 1.13];
  const bonnet = (z: number): number => high + ((low - high) * (z - start)) / (end - start);
  // Bonnet: centre ridge, seams, louvres and a pawn as the mascot.
  k.beam([0, high + 0.01, start], [0, low + 0.01, end], 0.03, P.steel, trim, 6);
  for (const s of [-1, 1]) {
    k.beam([s * 0.6, high, start], [s * 0.5, low, end], 0.014, P.plain, trim, 4);
    for (let i = 0; i < 4; i++) {
      const z = start + 0.2 + i * 0.12;
      k.box([s * 0.32, bonnet(z) - 0.01, z], [0.26, 0.03, 0.045], P.plain, trim);
    }
    k.ring([s * 0.59, 0.95, 2.24], 0.16, 0.025, 'z', P.steel, trim, 14);
    k.beam([s * 0.78, 1.2, start - 0.1], [s * 0.98, 1.34, start], 0.015, P.plain, trim, 4);
    k.round([s * 0.98, 1.38, start], 0.1, 0.04, 'z', P.steel, 1, 10);
  }
  k.tube([0, low, 1.98], 0.03, 0.07, 0.14, P.steel, trim, 8);
  k.ball([0, low + 0.18, 1.98], 0.055, P.steel, trim, 1, undefined, 8);
  for (const z of [2.36, -2.32]) k.box([0, 0.42, z], [0.52, 0.16, 0.02], P.plain, 1);
  // Spare wheel on the tail.
  k.round([0, 0.86, -2.28], 0.36, 0.16, 'z', P.plain, 0.02, 18);
  k.round([0, 0.86, -2.38], 0.22, 0.06, 'z', P.plain, 1, 14);
  k.round([0, 0.86, -2.42], 0.06, 0.04, 'z', P.plain, 0.02, 8);
  if (!van) {
    for (const x of [-0.5, -0.25, 0.25, 0.5]) k.box([x, 1.97, -0.35], [0.035, 0.03, 0.95], P.plain, trim);
    k.box([0, 1.965, -0.35], [1.3, 0.025, 0.06], P.plain, trim);
    return;
  }
  // Roof rack with crates, a trunk, a barrel and a rolled carpet.
  for (const s of [-1, 1]) {
    k.beam([s * 0.66, 2.52, -1.9], [s * 0.66, 2.52, 0.35], 0.025, P.steel, trim, 5);
    k.box([s * 0.38, 1.36, -2.2], [0.5, 0.56, 0.06], P.plain, 0.02);
    for (let i = 0; i < 4; i++) k.beam([s * 0.66, 2.2, -1.85 + i * 0.72], [s * 0.66, 2.52, -1.85 + i * 0.72], 0.02, P.steel, trim, 4);
  }
  for (let i = 0; i < 6; i++) k.box([0, 2.32, -1.85 + i * 0.43], [1.36, 0.05, 0.07], P.planks, 1);
  k.box([-0.28, 2.36, -1.45], [0.66, 0.42, 0.62], P.planks, 1);
  k.box([0.36, 2.36, -1.5], [0.5, 0.3, 0.72], P.steel, coat);
  for (const z of [-1.7, -1.3]) k.box([0.36, 2.35, z], [0.53, 0.33, 0.05], P.plain, trim);
  k.round([0.3, 2.59, -0.62], 0.22, 0.6, 'x', P.planks, 1, 14);
  for (const x of [0.08, 0.52]) k.round([x, 2.59, -0.62], 0.235, 0.04, 'x', P.plain, 0.02, 14);
  k.round([-0.42, 2.49, -0.45], 0.12, 1.2, 'z', P.ermine, 1, 12);
}

/** Car body of the 1940s; black cars are the taxis of the other side, and every third car is a van. */
function carGeometry(black: boolean, van: boolean): BufferGeometry {
  const coat = black ? 0.03 : 1;
  const trim = black ? 1 : 0.03;
  const k = new Kit();
  // The side view is drawn along x and then turned, so that the car looks to +z.
  const side: Corner[] = van
    ? [[-2.1, 0.45], [2.1, 0.45], [2.15, 0.8], [2, 1.1], [1.2, 1.22], [0.75, 2], [0.5, 2.2], [-2, 2.25], [-2.15, 2]]
    : [[-2.1, 0.45], [2.1, 0.45], [2.18, 0.75], [2, 1.05], [0.95, 1.2], [0.45, 1.78], [0.15, 1.9], [-0.85, 1.9], [-1.25, 1.72], [-1.75, 1.2], [-2.15, 1]];
  const pane: Corner[] = van ? [[0.35, 1.28], [1, 1.28], [0.68, 1.9], [0.35, 1.95]] : [[-1.25, 1.24], [0.78, 1.24], [0.36, 1.72], [0.1, 1.78], [-0.8, 1.78], [-1.05, 1.66]];
  k.reshape((c) => {
    c.plate([0, 0, 0], side, 1.55, P.steel, coat, 0.08);
    c.plate([0, 0, 0], pane, 1.6, P.plain, 0.02);
    for (const s of [-1, 1]) {
      const z = s * 0.79;
      if (!van) c.box([-0.25, 1.2, z], [0.08, 0.6, 0.06], P.steel, coat);
      c.box([0, 0.96, z], [3.9, 0.16, 0.06], P.checker, 1);
      c.beam([-0.3, 0.5, z], [-0.3, 1.2, z], 0.015, P.plain, trim, 4);
      c.beam([0.75, 0.5, z], [0.75, 1.2, z], 0.015, P.plain, trim, 4);
      c.box([-0.12, 1.12, z], [0.2, 0.05, 0.1], P.plain, trim);
      c.box([0, 0.38, s * 0.86], [2.2, 0.08, 0.3], P.plain, trim);
      if (van) c.reshape((b) => b.sign([s * -0.9, 1.35, 0.81], 'MATE IN 2', 1.9, 0.5), (g) => g.rotateY(s > 0 ? 0 : Math.PI));
    }
  }, (g) => g.rotateY(-Math.PI / 2));
  for (const x of [-0.82, 0.82]) {
    for (const z of [-1.32, 1.36]) {
      // Round mudguard over a wheel with a white hub.
      k.reshape((c) => c.tube([0, -0.17, 0], 0.52, 0.52, 0.34, P.steel, coat, 18), (g) => g.rotateZ(Math.PI / 2).translate(x * 0.96, 0.5, z));
      k.round([x * 1.1, 0.4, z], 0.4, 0.2, 'x', P.plain, 0.02, 18);
      k.round([x * 1.2, 0.4, z], 0.22, 0.08, 'x', P.plain, 1, 14);
      k.round([x * 1.24, 0.4, z], 0.07, 0.06, 'x', P.plain, 0.02, 8);
    }
    k.ball([x * 0.72, 0.95, 2.02], 0.2, P.steel, coat, 1, undefined, 12);
    k.round([x * 0.72, 0.95, 2.2], 0.15, 0.06, 'z', P.plain, 1, 14);
    k.round([x * 0.8, 0.72, -2.16], 0.09, 0.06, 'z', P.plain, trim, 8);
  }
  // Radiator, bumpers, windscreens, number plate and roof sign. The rounded edge makes the body 0.08 larger.
  const glass = van ? 0.72 : 0.6;
  for (let i = 0; i < 6; i++) k.box([-0.3 + i * 0.12, 0.56, 2.25], [0.05, 0.5, 0.06], P.plain, trim);
  for (const z of [2.28, -2.24]) k.box([0, 0.42, z], [1.8, 0.13, 0.12], P.steel, 1);
  k.reshape((c) => {
    c.box([0, 0, 0], [1.3, glass, 0.06], P.plain, 0.02);
    c.box([0, 0, 0.02], [0.05, glass, 0.06], P.steel, coat);
    for (const x of [-0.5, -0.4, 0.2]) c.beam([x, 0.08, 0.035], [x + 0.18, 0.42, 0.035], 0.014, P.plain, 1, 4);
    for (const x of [-0.1, 0.5]) c.beam([x, 0, 0.06], [x - 0.36, 0.16, 0.06], 0.012, P.plain, 1, 4);
  }, (g) => g.rotateX(van ? -0.52 : -0.71).translate(0, van ? 1.33 : 1.32, van ? 1.24 : 0.97));
  if (!van) k.reshape((c) => c.box([0, 0, 0], [1.1, 0.48, 0.06], P.plain, 0.02), (g) => g.rotateX(0.77).translate(0, 1.33, -1.75));
  if (!van) for (const turn of [0, Math.PI]) k.reshape((c) => c.sign([0, 2, 0.04], 'TAXI', 0.8, 0.3, !black), (g) => g.rotateY(turn).translate(0, 0, -0.35));
  bodywork(k, van, coat, trim);
  return k.merge();
}

/** Cars that follow the streets and stop for anything in front of them. */
export class Traffic {
  /** Scene node that holds the car groups. */
  readonly node = new Object3D();
  private readonly cars = streetTiles(40, 5).map((tile) => new StreetWalker(tile, 7, 1.7));
  /** Four models: white taxi, black taxi, white van, black van. */
  private readonly meshes = [0, 1, 2, 3].map((i) => new InstancedMesh(carGeometry(i % 2 === 1, i > 1), inkMaterial, 10));
  private readonly matrix = new Matrix4();

  constructor() {
    for (const mesh of this.meshes) {
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      this.node.add(mesh);
    }
  }

  /**
   * Moves every car; the hero has the right of way. Only cars that `sees` accepts are drawn,
   * and never a car that touches the eye, because it would fill the picture.
   */
  step(dt: number, hero: Vector3, eye: Vector3, sees: (p: Vector3, radius: number) => boolean): void {
    for (const mesh of this.meshes) mesh.count = 0;
    this.cars.forEach((car, i) => {
      const ahead = (p: Vector3, reach: number): boolean => {
        const dx = p.x - car.at.x;
        const dz = p.z - car.at.z;
        const front = dx * Math.sin(car.heading) + dz * Math.cos(car.heading);
        const side = Math.abs(dx * Math.cos(car.heading) - dz * Math.sin(car.heading));
        return front > 0 && front < reach && side < 1.8;
      };
      const queue = this.cars.some((o) => o !== car && Math.cos(o.heading - car.heading) > 0.7 && ahead(o.at, 6));
      car.step(dt, queue || ahead(hero, 6));
      if ((eye.y < 8 && Math.hypot(car.at.x - eye.x, car.at.z - eye.z) < 4.5) || !sees(car.at, 3)) return;
      const mesh = this.meshes[i % 4];
      mesh.setMatrixAt(mesh.count++, this.matrix.makeRotationY(car.heading).setPosition(car.at));
    });
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Mesh with the shared material and shadows on. */
function prop(draw: (k: Kit) => void): Mesh {
  const k = new Kit();
  draw(k);
  const mesh = new Mesh(k.merge(), inkMaterial);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Number of smoke puffs over each chimney, and of gulls over the harbour. */
const PUFFS = 5;
const GULLS = 24;

/** Number of chimneys that can smoke at the same time, and of cabins on the big wheel. */
const MOUTHS = 60;
const CABINS = 12;

/** Middle of the water where each boat sails, and the reach of its course in metres. */
const HARBOURS = [{ x: 284, z: 264, reach: 22 }, { x: 170, z: 290, reach: 30 }, { x: 200, z: 372, reach: 44 }, { x: 120, z: 24, reach: 40 }, { x: 160, z: 250, reach: 12 }];

/** The train, the aeroplane, the boats, the balloon, gulls and smoke, which move on fixed tracks. */
export class Scenery {
  /** Scene node that holds every prop. */
  readonly node = new Object3D();
  private readonly train = prop((k) => {
    // Locomotive.
    k.box([6, 0.9, 0], [6.4, 0.4, 2.2], P.metal, 0.03);
    k.round([5.6, 2.3, 0], 0.95, 4.2, 'x', P.metal, 1, 20);
    for (const x of [3.9, 5, 6.2, 7.4]) k.ring([x, 2.3, 0], 0.97, 0.05, 'x', P.plain, 0.02, 20);
    k.round([7.75, 2.3, 0], 0.8, 0.12, 'x', P.plain, 0.03, 18);
    k.round([7.84, 2.3, 0], 0.5, 0.1, 'x', P.checker, 1, 14);
    k.turned([7, 3.1, 0], [[0.26, 0], [0.24, 0.6], [0.5, 1], [0.5, 1.12], [0.36, 1.12]], P.plain, 0.03, 14);
    k.turned([5.6, 3.15, 0], [[0.36, 0], [0.36, 0.24], [0.2, 0.46], [0, 0.5]], P.steel, 1, 12);
    k.turned([4.6, 3.15, 0], [[0.12, 0], [0.12, 0.3], [0.24, 0.34], [0, 0.6]], P.steel, 1, 10);
    k.round([7.9, 3.2, 0], 0.22, 0.3, 'x', P.plain, 1, 12);
    k.box([3.1, 1.3, 0], [2.2, 2.5, 2.4], P.planks, 1);
    for (const s of [-1, 1]) {
      k.arch([3.1, 2.3, s * 1.2], 1.1, 1.2, 0.1, P.plain, 0.02);
      k.beam([4, 1.9, s * 1.02], [7.6, 1.9, s * 0.98], 0.04, P.plain, 0.02);
      for (const x of [4, 5.4, 6.8]) {
        k.ring([x, 0.8, s * 1.05], 0.56, 0.07, 'z', P.plain, 1, 18);
        for (let i = 0; i < 4; i++) k.beam([x - Math.cos(i * 0.785) * 0.54, 0.8 - Math.sin(i * 0.785) * 0.54, s * 1.05], [x + Math.cos(i * 0.785) * 0.54, 0.8 + Math.sin(i * 0.785) * 0.54, s * 1.05], 0.025, P.plain, 1, 4);
      }
      k.box([5.4, 0.72, s * 1.16], [3.2, 0.12, 0.06], P.steel, 1);
    }
    k.box([3.1, 3.8, 0], [2.9, 0.2, 2.8], P.plain, 0.03);
    for (let i = 0; i < 6; i++) k.beam([8.2, 0.9, -0.9 + i * 0.36], [8.9, 0.3, -1 + i * 0.4], 0.05, P.plain, 1, 4);
    for (const x of [-1.4, -8]) {
      // Passenger cars with a clerestory roof.
      k.box([x, 0.9, 0], [6, 0.4, 2.2], P.plain, 0.03);
      k.box([x, 1.3, 0], [5.7, 2.4, 2.3], P.planks, 1);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
        k.box([x - 2.1 + i * 1.05, 1.95, s * 1.16], [0.78, 1.1, 0.08], P.plain, 1);
        k.box([x - 2.1 + i * 1.05, 2.02, s * 1.19], [0.64, 0.96, 0.08], P.pane, 0.02);
      }
      k.box([x, 1.46, 0], [5.8, 0.2, 2.4], P.checker, 1);
      k.box([x, 3.7, 0], [6.2, 0.16, 2.7], P.plain, 0.03);
      k.box([x, 3.86, 0], [5.4, 0.34, 1.3], P.stripes, 1);
      k.box([x, 4.2, 0], [5.6, 0.1, 1.5], P.plain, 1);
      for (const i of [-2, 2]) for (const s of [-1, 1]) for (const d of [-0.5, 0.5]) k.round([x + i + d, 0.65, s * 1], 0.4, 0.14, 'z', P.plain, d > 0 ? 0.5 : 1, 14);
      k.box([x + 3.3, 1, 0], [0.8, 0.14, 0.2], P.plain, 0.03);
    }
  });
  private readonly plane = prop((k) => {
    // Biplane with a banner in tow.
    k.reshape((c) => c.turned([0, 0, 0], [[0.1, 0], [0.4, 1], [0.8, 4.6], [0.85, 6.6], [0.7, 7.6], [0, 7.8]], P.metal, 1, 14), (g) => g.rotateX(Math.PI / 2).translate(0, 0.6, -3.8));
    for (const [y, w] of [[1.9, 14], [-0.1, 12]]) {
      k.box([0, y, 1.2], [w, 0.14, 1.9], P.stripes, 1);
      for (const s of [-1, 1]) k.round([s * w * 0.4, y + 0.08, 1.2], 0.6, 0.18, 'y', P.plain, 0.02, 14);
    }
    for (const x of [-5, -2.6, 2.6, 5]) for (const z of [0.6, 1.9]) k.beam([x, 0, z], [x, 1.95, z], 0.05, P.plain, 0.02, 4);
    for (const s of [-1, 1]) for (const e of [-1, 1]) k.beam([s * 2.6, e > 0 ? 0 : 1.95, 1.2], [s * 5, e > 0 ? 1.95 : 0, 1.2], 0.025, P.plain, 0.02, 4);
    k.box([0, 0.55, -3.5], [4.6, 0.12, 1.2], P.stripes, 1);
    k.plate([0, 0, 0], [[-0.08, 0.6], [0.08, 0.6], [0.08, 2], [-0.08, 2]], 0.1, P.plain, 1);
    k.box([0, 0.7, -3.5], [0.12, 1.5, 1.1], P.checker, 1);
    k.ball([0, 1.5, -0.2], 0.34, P.plain, 1, 1, undefined, 12);
    k.box([0, 1.5, 0.1], [0.5, 0.16, 0.2], P.plain, 0.02);
    k.round([0, 0.6, 4.1], 0.22, 0.4, 'z', P.plain, 0.02, 10);
    k.box([0, -0.9, 4.25], [0.22, 3, 0.06], P.plain, 1);
    for (const s of [-1, 1]) {
      k.beam([s * 0.4, 0, 2.4], [s * 0.9, -1, 2.6], 0.06, P.plain, 0.02, 4);
      k.round([s * 0.95, -1.1, 2.6], 0.38, 0.16, 'x', P.plain, 0.02, 14);
    }
    k.beam([0, 0.7, -4], [0, 0.6, -7], 0.02, P.plain, 0.02, 4);
    for (const s of [-1, 1]) k.place(s * 0.04, -0.7, -17, s, () => k.sign([0, 0, 0], 'YOUR MOVE', 20, 2.8, false));
  });
  private readonly boats = HARBOURS.map((_home, n) => prop((k) => {
    k.reshape((c) => {
      c.plate([0, 0, 0], [[-0.85, -2.4], [0.85, -2.4], [1.05, 0], [0.6, 1.9], [0, 3], [-0.6, 1.9], [-1.05, 0]], 1, P.planks, 1, 0.1);
      c.plate([0, 0, -0.5], [[-0.78, -2.3], [0.78, -2.3], [0.95, 0], [0.5, 1.8], [0, 2.7], [-0.5, 1.8], [-0.95, 0]], 0.1, P.planks, 1);
    }, (g) => g.rotateX(Math.PI / 2).translate(0, 0.3, 0));
    k.box([0, 0.8, -0.9], [1.1, 0.6, 1.5], P.siding, 1);
    k.box([0, 1.4, -0.9], [1.3, 0.1, 1.7], P.plain, 0.02);
    for (const s of [-1, 1]) for (const z of [-1.2, -0.6]) k.round([s * 0.56, 1.14, z], 0.13, 0.06, 'x', P.plain, 0.02, 10);
    k.tube([0, 0.8, 0.5], 0.05, 0.09, 6.6, P.plain, 0.03, 7);
    k.beam([0, 1.5, 0.5], [0, 1.6, -2.3], 0.05, P.plain, 0.03, 6);
    // Two full sails, a pennon and stays.
    k.place(0, 0, 0, 1, () => {
      k.plate([0, 0, 0], [[-0.4, 1.7], [2.2, 1.75], [1.6, 3.2], [-0.35, 6.9]], 0.05, n % 2 ? P.stripes : P.planks, 1);
      k.plate([0, 0, 0], [[-0.7, 6.4], [-2.8, 0.9], [-0.8, 1.4]], 0.05, n % 2 ? P.checker : P.plain, 1);
      k.plate([0, 0, 0], [[-0.5, 7], [-0.5, 7.4], [0.5, 7.2]], 0.04, P.plain, 0.02);
    });
    k.beam([0, 7.2, 0.5], [0, 0.8, 2.9], 0.02, P.plain, 0.02, 4);
    k.beam([0, 7.2, 0.5], [0, 0.8, -2.3], 0.02, P.plain, 0.02, 4);
  }));
  private readonly balloon = prop((k) => {
    k.turned([0, 0, 0], [[0.9, 0], [2.6, 3], [4.3, 6.4], [4.7, 8.6], [3.9, 11], [2.2, 12.5], [0, 13]], P.checker, 1, 24);
    k.ring([0, 7.6, 0], 4.62, 0.14, 'y', P.plain, 0.02, 24);
    for (let i = 0; i < 8; i++) k.beam([Math.sin(i * 0.785) * 0.9, 0, Math.cos(i * 0.785) * 0.9], [Math.sin(i * 0.785) * 0.7, -2.4, Math.cos(i * 0.785) * 0.7], 0.03, P.plain, 0.02, 4);
    k.box([0, -3.5, 0], [1.5, 1.1, 1.5], P.planks, 1);
    k.box([0, -2.5, 0], [1.7, 0.16, 1.7], P.plain, 0.02);
  });
  private readonly gulls = new InstancedMesh(gullGeometry(), inkMaterial, GULLS);
  private readonly smoke: InstancedMesh;
  private readonly matrix = new Matrix4();

  /** Wheel of the fun fair with its cabins, which hang from the rim. */
  private readonly wheel = prop((k) => {
    for (const z of [-0.8, 0.8]) {
      k.ring([0, 0, z], 7.4, 0.14, 'z', P.plain, 0.02, 40);
      k.ring([0, 0, z], 5.6, 0.08, 'z', P.plain, 0.02, 32);
      for (let i = 0; i < CABINS; i++) {
        const a = (i / CABINS) * Math.PI * 2;
        k.beam([0, 0, z], [Math.sin(a) * 7.4, Math.cos(a) * 7.4, z], 0.07, P.plain, 1, 5);
        k.ball([Math.sin(a + 0.2) * 7.4, Math.cos(a + 0.2) * 7.4, z], 0.2, P.plain, 1, 1, undefined, 8);
      }
    }
    k.round([0, 0, 0], 0.7, 3.4, 'z', P.checker, 1, 18);
  });
  private readonly cabins: InstancedMesh;
  private readonly hub: Vector3;

  constructor(private readonly chimneys: Vector3[]) {
    const cabin = new Kit();
    cabin.turned([0, -2, 0], [[0.5, 0], [0.85, 0.3], [0.85, 0.8], [0.8, 0.8], [0.6, 0.3]], P.checker, 1, 14);
    cabin.tube([0, -0.5, 0], 0.1, 1, 0.5, P.stripes, 1, 14);
    cabin.tube([0, -1.3, 0], 0.04, 0.04, 1.3, P.plain, 0.02, 5);
    this.cabins = new InstancedMesh(cabin.merge(), inkMaterial, CABINS);
    this.cabins.frustumCulled = false;
    this.cabins.castShadow = true;
    // The lot turns as a whole, so the hub turns with it.
    const [x, y, z] = FAIR.hub;
    const turn = new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), (FAIR.turns * Math.PI) / 2);
    this.hub = new Vector3(FAIR.x + turn.x, turn.y + KERB, FAIR.z + turn.z);
    this.wheel.position.copy(this.hub);
    this.node.add(this.wheel, this.cabins);
    const k = new Kit();
    for (const [x, y, z, r] of [[0, 0, 0, 0.5], [0.42, 0.12, 0.1, 0.36], [-0.38, 0.1, -0.1, 0.34], [0.05, 0.36, 0.05, 0.36]]) k.ball([x, y, z], r, P.plain, 1, 0.9, 1, 10);
    this.smoke = new InstancedMesh(k.merge(), inkMaterial, MOUTHS * PUFFS);
    this.smoke.frustumCulled = false;
    this.gulls.frustumCulled = false;
    this.node.add(this.train, this.plane, this.balloon, this.smoke, this.gulls, ...this.boats);
  }

  /** Moves the props to their places at a time in seconds. */
  step(time: number, eye: Vector3): void {
    // The train runs to and fro on the long track of column 5.
    const swing = Math.sin(time * 0.06);
    const track = centre(5, 32);
    this.train.position.set(track.x, 0.2, track.z + swing * 108);
    this.train.rotation.y = -Math.PI / 2;
    const turn = time * 0.07;
    this.plane.position.set(210 + Math.sin(turn) * 130, 52, 190 + Math.cos(turn) * 120);
    this.plane.rotation.set(0, turn + Math.PI / 2, -0.22);
    this.balloon.position.set(205 + Math.sin(time * 0.02) * 60, 40 + Math.sin(time * 0.3), 215 + Math.cos(time * 0.02) * 50);
    this.boats.forEach((boat, i) => {
      const angle = time * 0.07 + i * 2.1;
      const home = HARBOURS[i];
      boat.position.set(home.x + Math.sin(angle) * home.reach, -1.1 + Math.sin(time * 1.3 + i) * 0.12, home.z + Math.cos(angle) * home.reach * 0.45);
      boat.rotation.set(0, angle + Math.PI / 2, Math.sin(time + i) * 0.06);
    });
    const spin = time * 0.12;
    this.wheel.rotation.set(0, (FAIR.turns * Math.PI) / 2, spin);
    const [sin, cos] = [Math.sin((FAIR.turns * Math.PI) / 2), Math.cos((FAIR.turns * Math.PI) / 2)];
    for (let i = 0; i < CABINS; i++) {
      const a = (i / CABINS) * Math.PI * 2 - spin;
      const out = Math.sin(a) * 7.4;
      this.cabins.setMatrixAt(i, this.matrix.makeTranslation(this.hub.x + out * cos, this.hub.y + Math.cos(a) * 7.4, this.hub.z - out * sin));
    }
    this.cabins.instanceMatrix.needsUpdate = true;
    // Smoke and wings move in steps, like the limbs of the figures.
    const beat = Math.floor(time * 10) / 10;
    this.smoke.count = 0;
    this.chimneys.forEach((top, i) => {
      if (this.smoke.count >= MOUTHS * PUFFS || top.distanceTo(eye) > 190) return;
      for (let j = 0; j < PUFFS; j++) {
        const age = (beat * 0.22 + j / PUFFS + i * 0.37) % 1;
        const size = (0.35 + age * 1.1) * (age > 0.86 ? (1 - age) * 7 : 1);
        this.matrix.makeRotationY(j * 2 + i).scale(new Vector3(size, size, size)).setPosition(top.x + age * age * 2.6, top.y + age * 5, top.z - age * 0.8);
        this.smoke.setMatrixAt(this.smoke.count++, this.matrix);
      }
    });
    this.smoke.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < GULLS; i++) {
      const a = time * (0.16 + (i % 5) * 0.02) + i * 1.9;
      const reach = 12 + (i % 6) * 5;
      const flap = 0.55 + Math.sin(beat * 9 + i * 2) * 0.6;
      this.matrix.makeRotationY(a + Math.PI / 2).scale(new Vector3(1, flap, 1)).setPosition(i % 2 ? 282 + Math.sin(a) * reach : 180 + Math.sin(a) * reach, 13 + (i % 7) * 2.4, 268 + Math.cos(a) * reach);
      this.gulls.setMatrixAt(i, this.matrix);
    }
    this.gulls.instanceMatrix.needsUpdate = true;
  }
}

/** Gull with raised wings; a change of its height makes the wings beat. */
function gullGeometry(): BufferGeometry {
  const k = new Kit();
  k.reshape((c) => c.ball([0, 0, 0], 0.16, P.plain, 1, 1, undefined, 8), (g) => g.scale(1, 1, 2.2));
  k.tube([0, -0.03, 0.42], 0.01, 0.05, 0.14, P.plain, 0.02, 5);
  for (const s of [-1, 1]) {
    k.beam([s * 0.1, 0.05, 0.05], [s * 0.55, 0.4, 0.08], 0.07, P.plain, 1, 5);
    k.beam([s * 0.55, 0.4, 0.08], [s * 1.15, 0.28, -0.12], 0.05, P.plain, 0.5, 5);
  }
  return k.merge();
}
