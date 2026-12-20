// The walls of the city: the boxes that stop a walker, the camera and a tap. It has no graphics, so a test can drive it.
import { COLS, DEPTH, TILE, apart, clamp, closeBox, toTile } from './city.ts';
import type { Box, Place, Point } from './city.ts';

/** Box on the ground with its height in metres. A height below 0 is water, which stops only what is on the ground. */
export type Blocker = Box & { height: number };

/** The walls, filed by tile, so that a ray or a walker asks only the boxes near it. */
export class Walls {
  /** The boxes that touch each tile, by the number of the tile. */
  private readonly grid = new Map<number, Blocker[]>();

  /** Files a box under every tile that it touches. */
  add(blocker: Blocker): void {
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

  /** Boxes that touch a square of tiles around a point. */
  private near(p: Point): Set<Blocker> {
    const found = new Set<Blocker>();
    for (let y = toTile(p.z) - 1; y <= toTile(p.z) + 1; y++) {
      for (let x = toTile(p.x) - 1; x <= toTile(p.x) + 1; x++) {
        for (const blocker of this.grid.get(y * COLS + x) ?? []) found.add(blocker);
      }
    }
    return found;
  }

  /** Distance along a ray to the nearest box, or the limit if nothing is in the way. */
  castRay(from: Place, way: Place, limit: number): number {
    const flat = Math.hypot(way.x, way.z);
    const seen = new Set<Blocker>();
    // The ray visits the tiles under it in steps of half a tile.
    for (let t = 0; t <= limit; t += TILE / 2 / Math.max(flat, 0.05)) {
      const p = { x: from.x + way.x * t, z: from.z + way.z * t };
      if (toTile(p.x) < -1 || toTile(p.z) < -1 || toTile(p.x) > COLS || toTile(p.z) > DEPTH) {
        if (seen.size) break;
        continue;
      }
      for (const blocker of this.near(p)) {
        if (seen.has(blocker)) continue;
        seen.add(blocker);
        limit = meet(from, way, blocker, limit);
      }
    }
    return limit;
  }

  /** Pushes a point out of the boxes and back onto the map; true if something was in the way. */
  push(p: Place, radius: number, grounded: boolean): boolean {
    let touched = false;
    for (const blocker of this.near(p)) {
      const stops = blocker.height < 0 ? grounded : p.y < blocker.height - 0.3;
      if (stops && leave(p, radius, blocker)) touched = true;
    }
    p.x = clamp(p.x, radius, COLS * TILE - radius);
    p.z = clamp(p.z, radius, DEPTH * TILE - radius);
    return touched;
  }
}

/** Moves a point away from a box, to a distance of one radius; false if it is far enough already. */
function leave(p: Point, radius: number, { x0, x1, z0, z1 }: Blocker): boolean {
  const edge = { x: clamp(p.x, x0, x1), z: clamp(p.z, z0, z1) };
  const distance = apart(edge, p);
  if (distance >= radius) return false;
  if (distance > 0) {
    p.x = edge.x + ((p.x - edge.x) / distance) * radius;
    p.z = edge.z + ((p.z - edge.z) / distance) * radius;
    return true;
  }
  // The centre is inside: leave by the nearest side.
  const exits: Point[] = [{ x: x0 - radius, z: p.z }, { x: x1 + radius, z: p.z }, { x: p.x, z: z0 - radius }, { x: p.x, z: z1 + radius }];
  Object.assign(p, exits.reduce((a, b) => (apart(b, p) < apart(a, p) ? b : a)));
  return true;
}

/** Distance along a ray to one box, or the limit. */
function meet(from: Place, way: Place, b: Blocker, limit: number): number {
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

/** How near a ray comes to a body: the metres along the ray to the nearest point, and the metres between. */
export function passes(from: Place, way: Place, body: Place): { along: number; miss: number } {
  const [dx, dy, dz] = [body.x - from.x, body.y - from.y, body.z - from.z];
  const along = dx * way.x + dy * way.y + dz * way.z;
  return { along, miss: Math.hypot(dx - along * way.x, dy - along * way.y, dz - along * way.z) };
}
