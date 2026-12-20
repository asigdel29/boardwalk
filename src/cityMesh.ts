// The city on the page: orders chunks from the workers, keeps the near ones in full detail and answers collision queries.
import { Group, Mesh, Sphere, Vector3 } from 'three/webgpu';
import type { BufferAttribute } from 'three/webgpu';
import type { Blocker, Built } from './buildings';
import type { Order } from './builder.worker';
import { CHUNK, COLS, DEPTH, TILE, apart, closeBox, toTile } from './city';
import type { Point } from './city';
import { LEVELS, unpack } from './kit';
import type { Lamp } from './kit';
import { report } from './report';
import { view } from './shade';
import { cityMaterial } from './surface';

/** First level that stays in memory for the whole city; lower levels exist only near the player. */
const COARSE = 2;

/** Extra metres before a near chunk loses its details again. */
const SLACK = 60;

/** One chunk: its place, its meshes, and the state of its details. */
type Tile = { x: number; y: number; middle: Point; coarse: Mesh[]; fine: Mesh[]; details: 'none' | 'ordered' | 'here' };

/** Job for a worker with the function that takes the result, and the number of tries that failed. */
type Job = { order: Order; take: (built: Built) => void; failed?: number };

/** Tries for one job before the city goes on without it. */
const TRIES = 3;

/** Starts a thread that builds chunks. */
const hire = (): Worker => new Worker(new URL('./builder.worker.ts', import.meta.url), { type: 'module' });

export class City {
  /** Scene node that holds every chunk. */
  readonly node = new Group();
  /** Tops of chimneys, where smoke rises. */
  readonly chimneys: Vector3[] = [];
  /** Every lamp that burns at night. */
  readonly lamps: Lamp[] = [];
  /** Part of the city that is ready, from 0 to 1. */
  ready = 0;
  private readonly tiles: Tile[] = [];
  private readonly grid = new Map<number, Blocker[]>();
  private readonly idle: Worker[] = [];
  private jobs: Job[] = [];
  private done = 0;

  /** Orders the whole city, the chunks around the start first. */
  constructor(start: Point) {
    const count = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    for (let i = 0; i < count; i++) this.idle.push(hire());
    for (let y = 0; y * CHUNK < DEPTH; y++) {
      for (let x = 0; x * CHUNK < COLS; x++) {
        const middle = { x: (x + 0.5) * CHUNK * TILE, z: (y + 0.5) * CHUNK * TILE };
        this.tiles.push({ x, y, middle, coarse: [], fine: [], details: 'none' });
      }
    }
    const far = (t: Tile): number => apart(t.middle, start);
    this.tiles.sort((a, b) => far(a) - far(b));
    const total = this.tiles.length + 1;
    const tick = (): void => { this.ready = ++this.done / total; };
    this.jobs.push({ order: { chunk: null, from: 0, to: LEVELS.length }, take: (built) => { this.show(built, false); tick(); } });
    for (const tile of this.tiles) {
      // The first chunks come with their details in the same order.
      const full = far(tile) < 110;
      if (full) tile.details = 'ordered';
      this.jobs.push({
        order: { chunk: [tile.x, tile.y], from: full ? 0 : COARSE, to: LEVELS.length },
        take: (built) => { this.settle(tile, built); tick(); },
      });
    }
    this.work();
  }

  /** Chooses what to draw from the camera position, and orders or drops the details of chunks. */
  update(eye: Vector3): void {
    const pixel = view.pixel.value * view.thrift.value;
    const reach = LEVELS[COARSE - 1] / pixel + CHUNK * TILE * 0.71;
    for (const tile of this.tiles) {
      const far = Math.hypot(tile.middle.x - eye.x, eye.y, tile.middle.z - eye.z);
      if (tile.details === 'none' && far < reach && this.ready === 1) this.refine(tile);
      if (tile.details === 'here' && far > reach + SLACK) {
        for (const mesh of tile.fine) {
          this.node.remove(mesh);
          mesh.geometry.dispose();
        }
        tile.fine = [];
        tile.details = 'none';
      }
      for (const mesh of tile.coarse) this.choose(mesh, eye, pixel);
      for (const mesh of tile.fine) this.choose(mesh, eye, pixel);
    }
  }

  /** Boxes that touch a square of tiles around a point. */
  near(p: Point): Blocker[] {
    const found = new Set<Blocker>();
    for (let y = toTile(p.z) - 1; y <= toTile(p.z) + 1; y++) {
      for (let x = toTile(p.x) - 1; x <= toTile(p.x) + 1; x++) {
        for (const blocker of this.grid.get(y * COLS + x) ?? []) found.add(blocker);
      }
    }
    return [...found];
  }

  /** Distance along a ray to the nearest box, or the limit if nothing is in the way. */
  castRay(from: Vector3, way: Vector3, limit: number): number {
    const flat = Math.hypot(way.x, way.z);
    const seen = new Set<Blocker>();
    // The ray visits the tiles under it in steps of half a tile.
    for (let t = 0; t <= limit; t += TILE / 2 / Math.max(flat, 0.05)) {
      const x = toTile(from.x + way.x * t);
      const y = toTile(from.z + way.z * t);
      if (x < -1 || y < -1 || x > COLS || y > DEPTH) {
        if (seen.size) break;
        continue;
      }
      for (const b of this.near({ x: from.x + way.x * t, z: from.z + way.z * t })) {
        if (seen.has(b)) continue;
        seen.add(b);
        limit = Math.min(limit, meet(from, way, b, limit));
      }
    }
    return limit;
  }

  /** Takes a chunk when it comes for the first time: its boxes, its chimneys, its lamps and its meshes. */
  private settle(tile: Tile, built: Built): void {
    for (const blocker of built.blockers) this.addBlocker(blocker);
    this.chimneys.push(...built.chimneys.map((top) => new Vector3(...top)));
    this.lamps.push(...built.lamps);
    const meshes = this.show(built, true);
    tile.coarse = meshes.filter((m) => m.userData.level >= COARSE);
    tile.fine = meshes.filter((m) => m.userData.level < COARSE);
    if (tile.details === 'ordered') tile.details = 'here';
  }

  /** Orders the small solids of a chunk. */
  private refine(tile: Tile): void {
    tile.details = 'ordered';
    this.jobs.push({
      order: { chunk: [tile.x, tile.y], from: 0, to: COARSE },
      take: (built) => {
        tile.fine = this.show(built, true);
        tile.details = 'here';
      },
    });
    this.work();
  }

  /** Gives the next jobs to the idle workers; one worker stays when the whole city is there. */
  private work(): void {
    if (this.ready === 1) this.idle.splice(1).forEach((worker) => worker.terminate());
    while (this.idle.length && this.jobs.length) {
      const worker = this.idle.pop()!;
      const job = this.jobs.shift()!;
      worker.onmessage = ({ data }: MessageEvent<Built>) => {
        this.idle.push(worker);
        job.take(data);
        this.work();
      };
      worker.onerror = (e) => {
        report(new Error(`A city chunk failed: ${e.message}`));
        // A worker without its script never answers, so a new one takes its place after a moment.
        worker.terminate();
        job.failed = (job.failed ?? 0) + 1;
        if (job.failed < TRIES) this.jobs.push(job);
        else job.take({ pieces: [], blockers: [], chimneys: [], lamps: [] });
        setTimeout(() => {
          this.idle.push(hire());
          this.work();
        }, 1000);
      };
      worker.postMessage(job.order);
    }
  }

  /** Adds the pieces of a chunk to the scene. */
  private show(built: Built, shadows: boolean): Mesh[] {
    return built.pieces.map(({ level, solids, sphere }) => {
      const geometry = unpack(solids);
      const mesh = new Mesh(geometry, cityMaterial);
      geometry.boundingSphere = new Sphere(new Vector3(sphere[0], sphere[1], sphere[2]), sphere[3]);
      mesh.userData = { level, shadows };
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      // The shadow pass does not need the patterns, so only the picture has sent all of the geometry to the GPU.
      mesh.onAfterRender = (_renderer, _scene, _camera, _geometry, material) => { if (material === cityMaterial) release(mesh); };
      this.node.add(mesh);
      return mesh;
    });
  }

  /** Hides a piece where all its solids are smaller than a few pixels; small things throw shadows only near the camera. */
  private choose(mesh: Mesh, eye: Vector3, pixel: number): void {
    const { center, radius } = mesh.geometry.boundingSphere!;
    const size = (center.distanceTo(eye) - radius) * pixel;
    const level = mesh.userData.level as number;
    mesh.visible = size < LEVELS[level];
    mesh.castShadow = mesh.userData.shadows && level > 0 && (level === LEVELS.length - 1 || size < LEVELS[level - 1]);
  }

  /** Files a box under every tile that it touches. */
  private addBlocker(blocker: Blocker): void {
    // Water is closed on the map already.
    if (blocker.height > 0) closeBox(blocker);
    for (let y = toTile(blocker.z0); y <= toTile(blocker.z1 - 0.001); y++) {
      for (let x = toTile(blocker.x0); x <= toTile(blocker.x1 - 0.001); x++) {
        const key = y * COLS + x;
        const list = this.grid.get(key);
        if (list) list.push(blocker);
        else this.grid.set(key, [blocker]);
      }
    }
  }
}

/** Drops the copy of the solids in main memory after the first draw, when the GPU has its own. */
function release(mesh: Mesh): void {
  mesh.onAfterRender = () => {};
  const { index, attributes } = mesh.geometry;
  for (const attribute of [index!, ...Object.values(attributes)]) {
    // The empty array keeps its type, which the renderer still asks for.
    (attribute as BufferAttribute).array = attribute.array.slice(0, 0);
  }
}

/** Distance along a ray to one box, or the limit. */
function meet(from: Vector3, way: Vector3, b: Blocker, limit: number): number {
  let enter = 0;
  let leave = limit;
  const slab = (o: number, d: number, lo: number, hi: number): void => {
    const a = (lo - o) / (d || 1e-9);
    const c = (hi - o) / (d || 1e-9);
    enter = Math.max(enter, Math.min(a, c));
    leave = Math.min(leave, Math.max(a, c));
  };
  slab(from.x, way.x, b.x0, b.x1);
  slab(from.z, way.z, b.z0, b.z1);
  slab(from.y, way.y, -5, b.height);
  return enter < leave && enter > 0 ? enter : limit;
}
