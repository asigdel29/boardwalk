// Geometry kit: builds merged meshes from simple solids that carry ink data for the shared material.
import {
  Box3, BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  LatheGeometry, Matrix4, PlaneGeometry, Quaternion, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { signArea } from './signs';

/** Procedural surface patterns; the numbers are the pattern ids that the ink material reads. */
export const P = {
  plain: 0, brick: 1, windows: 2, shingle: 3, stripes: 4, darkMarble: 5, lightMarble: 6, cobble: 7, water: 8, planks: 9,
  grass: 10, siding: 11, leaves: 12, checker: 13, ashlar: 14, arcade: 15, frieze: 16, mail: 17, cloth: 18, goods: 19,
  sign: 20, door: 21, metal: 22, fluted: 23, foam: 24, rock: 25, steel: 26, pane: 27, ermine: 28, dirt: 29, lantern: 30,
} as const;

/** Position or size as [x, y, z] in metres. */
export type Triple = [number, number, number];

/** Outline corner as [x, y] in metres. */
export type Corner = [number, number];

/** Axis name for round solids. */
export type Axis = 'x' | 'y' | 'z';

/**
 * Upper size limits of the detail levels, in metres. A solid belongs to the first level with a higher limit than its own,
 * and it is invisible where a pixel covers more metres than that.
 */
export const LEVELS = [0.055, 0.13, 0.3, Infinity] as const;

/** Side of a wall-sized box, in metres; such a box hides what is inside it. */
const WALL = 1.2;

/**
 * Solids in the form that the GPU reads, 36 bytes for each vertex. "ink" holds the pattern divided by 64, the tone,
 * the id for outlines and the size limit. "part" holds the middle of the solid, or of its loose prop, and the radius of the prop.
 */
type Packed = { position: Float32Array; normal: Int8Array; uv: Float16Array; ink: Int16Array; part: Float16Array; index: Uint16Array | Uint32Array };

/** Piece of one chunk of the city: one detail level and its bounding sphere as [x, y, z, radius]. */
export type Piece = { level: number; solids: Packed; sphere: [number, number, number, number] };

/** Number of sides that a round solid needs: thin bars stay coarse. */
const facets = (sides: number, radius: number): number => Math.min(sides, 5 + Math.ceil(radius * 24));

/** Lamp on the map: place in metres, and the reach of its light. */
export type Lamp = [x: number, z: number, reach: number];

/** Collects solids and merges them into one geometry with the attributes position, normal, uv and ink. */
export class Kit {
  /** Places that the builders marked, such as the tops of chimneys, in world coordinates. */
  readonly marks: Vector3[] = [];
  /** Lamps that light the ground around them, as the place and the reach of the light in metres. */
  readonly lights: Lamp[] = [];
  private readonly parts: BufferGeometry[] = [];
  private readonly base = new Matrix4();
  private nextId = 1;
  /** Bounds of the prop under construction, or null for solids that always stay. */
  private loose: Box3 | null = null;

  /** Builds one prop that disappears as a whole when it stands between the camera and the hero. */
  loosely(build: () => void): void {
    const before = this.loose;
    this.loose = new Box3();
    build();
    this.loose = before;
  }

  /** Runs a builder with its origin moved and turned, in quarter turns around the vertical axis. */
  place(x: number, y: number, z: number, quarterTurns: number, build: () => void): void {
    const before = this.base.clone();
    this.base.multiply(new Matrix4().makeRotationY((quarterTurns * Math.PI) / 2).setPosition(x, y, z));
    build();
    this.base.copy(before);
  }

  /** Stores a point of the current builder in world coordinates. */
  mark(x: number, y: number, z: number): void {
    this.marks.push(new Vector3(x, y, z).applyMatrix4(this.base));
  }

  /** Adds the light of a lamp at a place of the current builder. */
  light(x: number, z: number, reach: number): void {
    const at = new Vector3(x, 0, z).applyMatrix4(this.base);
    this.lights.push([at.x, at.z, reach]);
  }

  /** Box that stands on its position; tone 0 is ink black and 1 is paper white. */
  box(at: Triple, size: Triple, pattern: number = P.plain, tone = 1, id?: number): void {
    const [w, h, d] = size;
    const geometry = new BoxGeometry(w, h, d);
    // Faces come in the order +x, -x, +y, -y, +z, -z with four vertices each.
    const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = faces[Math.floor(i / 4)];
      uv.setXY(i, (uv.getX(i) - 0.5) * u, uv.getY(i) * v);
    }
    geometry.userData.wall = Math.min(w, h, d) >= WALL;
    this.add(geometry.translate(at[0], at[1] + h / 2, at[2]), pattern, tone, id);
  }

  /** Ground with bumps: a w by d sheet around the position that follows a height function of x and z. */
  ground(at: Triple, w: number, d: number, steps: number, height: (x: number, z: number) => number, pattern: number): void {
    const geometry = new PlaneGeometry(w, d, Math.round(w / steps), Math.round(d / steps)).rotateX(-Math.PI / 2);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [(uv.getX(i) - 0.5) * w, (0.5 - uv.getY(i)) * d];
      position.setY(i, height(x, z));
      uv.setXY(i, x, z);
    }
    geometry.computeVertexNormals();
    this.add(geometry.translate(...at), pattern, 1);
  }

  /** Cylinder, cone (top radius 0) or pyramid (4 sides) that stands on its position. */
  tube(at: Triple, top: number, bottom: number, height: number, pattern: number = P.plain, tone = 1, sides = 14): void {
    const geometry = new CylinderGeometry(top, bottom, height, facets(sides, Math.max(top, bottom)));
    if (sides === 4) geometry.rotateY(Math.PI / 4);
    this.scaleUv(geometry, 2 * Math.PI * Math.max(top, bottom), height);
    this.add(geometry.translate(at[0], at[1] + height / 2, at[2]), pattern, tone);
  }

  /** Cylinder with its middle on the position and its length along an axis: wheels, clocks and pipes. */
  round(at: Triple, radius: number, length: number, axis: Axis, pattern: number = P.plain, tone = 1, sides = 14): void {
    const geometry = new CylinderGeometry(radius, radius, length, facets(sides, radius));
    this.scaleUv(geometry, 2 * Math.PI * radius, length);
    if (axis === 'x') geometry.rotateZ(Math.PI / 2);
    if (axis === 'z') geometry.rotateX(Math.PI / 2);
    this.add(geometry.translate(...at), pattern, tone);
  }

  /** Straight bar between two points. */
  beam(from: Triple, to: Triple, radius: number, pattern: number = P.plain, tone = 1, sides = 5): void {
    const a = new Vector3(...from);
    const way = new Vector3(...to).sub(a);
    const length = way.length();
    const geometry = new CylinderGeometry(radius, radius, length, facets(sides, radius));
    this.scaleUv(geometry, 2 * Math.PI * radius, length);
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.clone().normalize());
    geometry.applyQuaternion(turn).translate(a.x + way.x / 2, a.y + way.y / 2, a.z + way.z / 2);
    this.add(geometry, pattern, tone);
  }

  /** Hoop around an axis. */
  ring(at: Triple, radius: number, thickness: number, axis: Axis = 'y', pattern: number = P.plain, tone = 1, sides = 16): void {
    const geometry = new TorusGeometry(radius, thickness, thickness < 0.06 ? 4 : 5, facets(sides, radius));
    if (axis === 'y') geometry.rotateX(Math.PI / 2);
    if (axis === 'x') geometry.rotateY(Math.PI / 2);
    this.add(geometry.translate(...at), pattern, tone);
  }

  /** Ball around its position; stretch changes its height. */
  ball(at: Triple, radius: number, pattern: number = P.plain, tone = 1, stretch = 1, sides = 14, id?: number): void {
    const around = facets(sides, radius);
    const geometry = new SphereGeometry(radius, around, Math.ceil(around * 0.7)).scale(1, stretch, 1);
    this.scaleUv(geometry, 2 * Math.PI * radius, Math.PI * radius);
    this.add(geometry.translate(...at), pattern, tone, id);
  }

  /** Turned solid, such as a chess piece, from [radius, height] pairs listed from the bottom up. */
  turned(at: Triple, profile: Corner[], pattern: number = P.plain, tone = 1, sides = 20): void {
    const widest = Math.max(...profile.map(([r]) => r));
    const geometry = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), facets(sides, widest));
    this.scaleUv(geometry, 2 * Math.PI * widest, profile[profile.length - 1][1]);
    this.add(geometry.translate(...at), pattern, tone);
  }

  /** Plate with a free outline in x and y, and its thickness along z around the position. */
  plate(at: Triple, outline: Corner[], depth: number, pattern: number = P.plain, tone = 1, bevel = 0): void {
    const geometry = new ExtrudeGeometry(shapeOf(outline), {
      depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, steps: 1,
    });
    this.add(geometry.translate(at[0], at[1], at[2] - depth / 2 + bevel), pattern, tone);
  }

  /** Plate with a round head, for doors, windows and niches; it stands on its position. */
  arch(at: Triple, w: number, h: number, depth: number, pattern: number = P.plain, tone = 1): void {
    this.plate(at, archOutline(w, h), depth, pattern, tone);
  }

  /** Window glass: a single face to +z that stands on its position, with a round head or a flat one. */
  glass(at: Triple, w: number, h: number, round: boolean): void {
    const r = w / 2;
    const outline: Corner[] = round ? archOutline(w, h) : [[-r, 0], [r, 0], [r, h], [-r, h]];
    this.add(new ShapeGeometry(shapeOf(outline)).translate(...at), P.pane, 0.02);
  }

  /** Board with a line of text that faces +z, as large as the given width and height allow. */
  sign(at: Triple, text: string, width: number, height: number, black = true): void {
    const tone = black ? 0.02 : 1;
    // Board and letters share an id, so that no ink line runs around the letters.
    const id = this.nextId++;
    this.box(at, [width, height, 0.12], P.plain, tone, id);
    const area = signArea(text);
    const h = Math.min(height * 0.96, (width * 0.94) / area.aspect);
    // Letters may be up to half as wide again to fill a long board.
    const x = Math.min(h * area.aspect * 1.5, width * 0.94) / 2;
    const y = (height - h) / 2;
    const corners = [-x, y, 0.075, x, y, 0.075, x, y + h, 0.075, -x, y + h, 0.075];
    const uvs = [area.left, area.bottom, area.right, area.bottom, area.right, area.top, area.left, area.top];
    this.add(polygon(corners, uvs).translate(...at), P.sign, tone, id);
  }

  /** Gable roof with its ridge along x; the gable walls take their own pattern. */
  gable(at: Triple, size: Triple, pattern: number = P.shingle, tone = 0.35, wall: number = P.plain, wallTone = 1): void {
    const [w, h, d] = size;
    const slope = Math.hypot(d / 2, h);
    const x = w / 2;
    const z = d / 2;
    const roof = [[-x, 0, z, x, 0, z, x, h, 0, -x, h, 0], [x, 0, -z, -x, 0, -z, -x, h, 0, x, h, 0]];
    for (const side of roof) {
      this.add(polygon(side, [0, 0, w, 0, w, slope, 0, slope]).translate(...at), pattern, tone);
    }
    const inset = x - 0.25;
    for (const s of [1, -1]) {
      const end = [s * inset, 0, s * z, s * inset, 0, -s * z, s * inset, h, 0];
      this.add(polygon(end, [0, 0, d, 0, z, h]).translate(...at), wall, wallTone);
    }
  }

  /** Battlement: a ring of teeth on the rim of a w by d roof. */
  teeth(at: Triple, w: number, d: number, size: number, pattern: number = P.plain, tone = 1): void {
    const ring = (length: number, put: (offset: number) => void): void => {
      const count = Math.max(2, Math.round(length / (size * 2)) + 1);
      for (let i = 0; i < count; i++) put(-length / 2 + (i * length) / (count - 1));
    };
    const cube: Triple = [size, size * 1.1, size];
    const rimX = w - size;
    const rimZ = d - size;
    ring(rimX, (o) => [1, -1].forEach((s) => this.box([at[0] + o, at[1], at[2] + (s * rimZ) / 2], cube, pattern, tone)));
    ring(rimZ, (o) => {
      if (Math.abs(o) < rimZ / 2 - 0.01) {
        [1, -1].forEach((s) => this.box([at[0] + (s * rimX) / 2, at[1], at[2] + o], cube, pattern, tone));
      }
    });
  }

  /** Draws solids in a kit of their own, changes each one (turn, squash, bend) and adds it. */
  reshape(draw: (k: Kit) => void, change: (geometry: BufferGeometry) => BufferGeometry): void {
    const inner = new Kit();
    inner.nextId = this.nextId;
    inner.loose = this.loose;
    draw(inner);
    this.nextId = inner.nextId;
    for (const part of inner.parts) {
      part.userData.wall = false;
      this.parts.push(change(part).applyMatrix4(this.base));
    }
  }

  /** One geometry with everything that was added. */
  merge(): BufferGeometry {
    for (const part of this.parts) measure(part);
    return unpack(pack(this.parts, []));
  }

  /**
   * One piece for each detail level that has solids. Triangles inside a wall-sized box are left out.
   * The renderer skips pieces that are out of view or too far away.
   */
  pieces(): Piece[] {
    for (const part of this.parts) {
      part.computeBoundingBox();
      (part.userData.loose as Box3 | null)?.union(part.boundingBox!);
    }
    const walls = this.parts.filter((part) => part.userData.wall && !part.userData.loose).map((part) => part.boundingBox!);
    const levels: BufferGeometry[][] = LEVELS.map(() => []);
    for (const part of this.parts) {
      const size = measure(part);
      levels[LEVELS.findIndex((limit) => size < limit)].push(part);
    }
    return levels.flatMap((parts, level) => {
      if (!parts.length) return [];
      const bounds = new Box3();
      for (const part of parts) bounds.union(part.boundingBox!);
      const middle = bounds.getCenter(new Vector3());
      return [{ level, solids: pack(parts, walls), sphere: [middle.x, middle.y, middle.z, bounds.max.distanceTo(middle)] }];
    });
  }

  /** Stores the ink data on a geometry that has position, normal and uv. */
  private add(geometry: BufferGeometry, pattern: number, tone: number, id = this.nextId++): void {
    // Golden-ratio steps keep the ids of neighbouring solids far apart; dark solids get a negative id.
    const code = (0.05 + ((id * 0.618034) % 1) * 0.94) * (tone < 0.12 ? -1 : 1);
    geometry.userData.ink = [pattern / 64, tone, code];
    geometry.userData.loose = this.loose;
    // The makers of plates and cylinders repeat corners that can be shared.
    const { userData } = geometry;
    const lean = geometry.type === 'ExtrudeGeometry' || geometry.type === 'CylinderGeometry' ? mergeVertices(geometry) : geometry;
    lean.userData = userData;
    this.parts.push(lean.applyMatrix4(this.base));
  }

  /** Changes unit texture coordinates to metres. */
  private scaleUv(geometry: BufferGeometry, u: number, v: number): void {
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  }
}

/** Finds the middle, the prop radius and the size limit of a solid, stores them for packing and returns the limit. */
function measure(geometry: BufferGeometry): number {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const prop = geometry.userData.loose as Box3 | null;
  const middle = (prop ?? box).getCenter(new Vector3());
  const [, medium, large] = box.getSize(new Vector3()).toArray().sort((a, b) => a - b);
  const limit = Math.min(large / 7, medium / 1.4);
  geometry.userData.limit = Math.min(limit, 1);
  geometry.userData.part = [middle.x, middle.y, middle.z, prop ? prop.getSize(new Vector3()).length() / 2 : 0];
  return limit;
}

/** Half floats, or whole ones in browsers from before 2025. */
const Half = globalThis.Float16Array ?? (Float32Array as unknown as typeof Float16Array);

/** Writes measured solids into one set of arrays, without the triangles that lie inside one of the walls. */
function pack(parts: BufferGeometry[], walls: Box3[]): Packed {
  const room = parts.reduce((sum, part) => sum + part.attributes.position.count, 0);
  const corners = parts.reduce((sum, part) => sum + part.index!.count, 0);
  const out = {
    position: new Float32Array(room * 3), normal: new Int8Array(room * 4), uv: new Half(room * 2),
    ink: new Int16Array(room * 4), part: new Half(room * 4), index: new Uint32Array(corners),
  };
  const slack = 0.003;
  let vertices = 0;
  let indices = 0;
  for (const part of parts) {
    const position = part.attributes.position.array;
    const normal = part.attributes.normal.array;
    const uv = part.attributes.uv.array;
    const index = part.index!.array;
    const box = part.boundingBox!;
    const near = walls.filter((wall) => wall !== box && wall.intersectsBox(box));
    const inside = (wall: Box3, v: number): boolean => {
      const [x, y, z] = [position[v * 3], position[v * 3 + 1], position[v * 3 + 2]];
      return x >= wall.min.x - slack && x <= wall.max.x + slack && y >= wall.min.y - slack && y <= wall.max.y + slack
        && z >= wall.min.z - slack && z <= wall.max.z + slack;
    };
    const ink = (part.userData.ink as number[]).map((n) => Math.round(Math.max(-1, Math.min(1, n)) * 32767));
    const limit = Math.round(part.userData.limit * 32767);
    const middle = part.userData.part as number[];
    const place = new Int32Array(part.attributes.position.count).fill(-1);
    for (let i = 0; i < index.length; i += 3) {
      if (near.some((wall) => inside(wall, index[i]) && inside(wall, index[i + 1]) && inside(wall, index[i + 2]))) continue;
      for (let j = i; j < i + 3; j++) {
        const v = index[j];
        if (place[v] < 0) {
          place[v] = vertices++;
          const to = place[v];
          for (let c = 0; c < 3; c++) {
            out.position[to * 3 + c] = position[v * 3 + c];
            out.normal[to * 4 + c] = Math.round(normal[v * 3 + c] * 127);
            out.ink[to * 4 + c] = ink[c];
          }
          out.ink[to * 4 + 3] = limit;
          out.uv[to * 2] = uv[v * 2];
          out.uv[to * 2 + 1] = uv[v * 2 + 1];
          out.part.set(middle, to * 4);
        }
        out.index[indices++] = place[v];
      }
    }
  }
  return {
    position: out.position.slice(0, vertices * 3), normal: out.normal.slice(0, vertices * 4), uv: out.uv.slice(0, vertices * 2),
    ink: out.ink.slice(0, vertices * 4), part: out.part.slice(0, vertices * 4),
    index: vertices < 65536 ? new Uint16Array(out.index.subarray(0, indices)) : out.index.slice(0, indices),
  };
}

/** Makes a geometry from packed solids. */
export function unpack(solids: Packed): BufferGeometry {
  const geometry = new BufferGeometry();
  // The renderer reads native half floats, but its type list does not have them yet.
  const halves = (array: Float16Array, size: number): BufferAttribute => new BufferAttribute(array as unknown as Float32Array, size);
  geometry.setAttribute('position', new BufferAttribute(solids.position, 3));
  geometry.setAttribute('normal', new BufferAttribute(solids.normal, 4, true));
  geometry.setAttribute('uv', halves(solids.uv, 2));
  geometry.setAttribute('ink', new BufferAttribute(solids.ink, 4, true));
  geometry.setAttribute('part', halves(solids.part, 4));
  geometry.setIndex(new BufferAttribute(solids.index, 1));
  return geometry;
}

/** Outline of an opening with a round head, from its lower left corner. */
function archOutline(w: number, h: number): Corner[] {
  const r = w / 2;
  const outline: Corner[] = [[-r, 0], [r, 0]];
  for (let i = 0; i <= 8; i++) outline.push([Math.cos((i * Math.PI) / 8) * r, h - r + Math.sin((i * Math.PI) / 8) * r]);
  return outline;
}

/** Closed shape with the given corners. */
const shapeOf = (outline: Corner[]): Shape => new Shape(outline.map(([x, y]) => new Vector2(x, y)));

/** Flat convex polygon from corner coordinates in counter-clockwise order. */
function polygon(corners: number[], uvs: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  const index: number[] = [];
  for (let i = 1; i < corners.length / 3 - 1; i++) index.push(0, i, i + 1);
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** One merged solid from a drawing. */
export function solid(draw: (k: Kit) => void): BufferGeometry {
  const k = new Kit();
  draw(k);
  return k.merge();
}
