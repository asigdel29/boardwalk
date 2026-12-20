// The guided tour: the signs over the streets, and the guide who rides ahead of the player from one sign to the next.
// It has no graphics, so a test can drive it.
import { RAMPS, SIDES, TILE, apart, centre, isStreet, toTile, turnTo } from './city.ts';
import type { Point } from './city.ts';
import { Ride } from './ride.ts';
import type { Reins } from './ride.ts';

/** Signs in the order of the tour: the tile of each, and the name of its section in about.html. */
export const STOPS = [
  // Over the bridge at the start, up the east side, past the chess square, through the middle of the city, and to the garage.
  { id: 'anu-sigdel', x: 38, y: 31 }, { id: 'how-i-lead', x: 44, y: 27 }, { id: 'software-factory', x: 40, y: 25 },
  { id: 'open-source', x: 34, y: 21 }, { id: 'kathmandu', x: 30, y: 17 }, { id: 'tiered-kv-cache', x: 27, y: 17 },
  { id: 'triton-kernel-optimizer', x: 21, y: 17 }, { id: 'homecrew', x: 19, y: 20 }, { id: 'robot-dog', x: 22, y: 25 },
  { id: 'say-hello', x: 29, y: 25 },
] as const;

/** Sign of the tour, and its name. */
export type Stop = (typeof STOPS)[number];
export type SignId = Stop['id'];

/** Letters on a sign. */
export const signText = (id: SignId): string => id.replaceAll('-', ' ').toUpperCase();

/** True if the street under a sign runs from west to east. */
export const runsEast = ({ x, y }: Stop): boolean => isStreet(x + 1, y);

/** Foot of a sign in metres: the edge between its tile and the next one to the east or to the south. */
export function signFoot(stop: Stop): Point {
  const { x, z } = centre(stop.x, stop.y);
  return runsEast(stop) ? { x: x + TILE / 2, z } : { x, z: z + TILE / 2 };
}

/** Half the width of a board in metres, and the heights of its lower edge and of the top of its emblem. */
const BOARD = { half: 3.8, low: 4.5, high: 8.8 };

/** Place or direction in space. */
type Space = Point & { y: number };

/** The nearest sign that a ray meets before a distance. */
export function signOn(from: Space, way: Space, reach: number): SignId | null {
  let found: SignId | null = null;
  for (const stop of STOPS) {
    const foot = signFoot(stop);
    const [across, along] = runsEast(stop) ? (['z', 'x'] as const) : (['x', 'z'] as const);
    const far = (foot[along] - from[along]) / way[along];
    const height = from.y + way.y * far;
    const aside = Math.abs(from[across] + way[across] * far - foot[across]);
    if (!(far > 0 && far < reach && aside < BOARD.half && height > BOARD.low && height < BOARD.high)) continue;
    reach = far;
    found = stop.id;
  }
  return found;
}

/** Speed of the guide in m/s, and the braking of both riders in m/s². */
const PACE = 9;
const BRAKES = 3;

/** Metres between the player and a sign, and between the guide and a sign. */
const VIEW = 11;
const POST = 4;

/** Metres that the player keeps behind the guide, and the distance at which the guide waits. */
const GAP = 7;
const LEASH = 17;

/** Seconds at a sign before the tour goes on, and after the player has read the text. */
const STAY = 10;
const READ = 1.5;

/** Seconds without a move after which a ride starts again from the middle of the street. */
const STUCK = 3;

/** Speed that still lets a rider stop within a distance. */
const brake = (left: number): number => Math.min(PACE, Math.sqrt(2 * BRAKES * Math.max(0, left)));

/**
 * Tiles of the shortest way over the streets to a sign, from the tile nearest to a point. No way goes against a ramp, because
 * its high end is a wall. Some streets thus have no way out; the way then starts on the nearest street that has one.
 */
export function road(from: Point, { x, y }: { x: number; y: number }): [number, number][] {
  // The search goes backwards from the sign, so it knows each tile that has a way, and the tile after it.
  const after = new Map<string, [number, number] | null>([[`${x},${y}`, null]]);
  const tiles: [number, number][] = [[x, y]];
  for (const tile of tiles) {
    const ramp = RAMPS.find((one) => toTile(one.x) === tile[0] && toTile(one.z) === tile[1]);
    SIDES.forEach(([dx, dy], turns) => {
      const before: [number, number] = [tile[0] - dx, tile[1] - dy];
      if (!isStreet(...before) || after.has(before.join()) || (ramp && ramp.turns !== turns)) return;
      after.set(before.join(), tile);
      tiles.push(before);
    });
  }
  const far = (tile: [number, number]): number => apart(centre(...tile), from);
  const way = [tiles.reduce((a, b) => (far(b) < far(a) ? b : a))];
  for (let tile = after.get(way[0].join()); tile; tile = after.get(tile.join())) way.push(tile);
  return way;
}

/** Reins that bring a ride to a point at a speed. A ride that looks the other way first turns on the spot. */
function toward(ride: Ride, goal: Point, speed: number, dt: number): Reins {
  const way = Math.atan2(goal.x - ride.at.x, goal.z - ride.at.z);
  const off = Math.atan2(Math.sin(way - ride.heading), Math.cos(way - ride.heading));
  const back = Math.abs(off) > 1.9 && speed > 0;
  if (back) ride.heading = turnTo(ride.heading, way, dt * 4);
  const gas = back ? 0 : (speed * Math.max(0.4, Math.cos(off))) / ride.top;
  return { gas, steer: Math.max(-1, Math.min(1, off * -2.5)), hop: false, boost: false };
}

/** The guide, and the place of the player on the tour. */
export class Tour {
  /** Horse of the guide. */
  readonly guide = new Ride({ kind: 'horse', x: 0, z: 0, heading: 0 });
  /** True while the guide leads the player. */
  on = false;
  /** Number of the sign that comes next, and true while the player stands before it. */
  number = 0;
  here = false;
  /** Hears that the player has seen all signs. */
  onEnd: () => void = () => {};
  /** Points that the guide still passes, the foot of the next sign, and the way along the street there. */
  private path: Point[] = [];
  private foot: Point = { x: 0, z: 0 };
  private way: Point = { x: 0, z: 1 };
  /** Seconds that the player still stands at the sign, and seconds without a move on the way. */
  private left = 0;
  private still = 0;

  /** The sign that comes next. */
  get stop(): Stop {
    return STOPS[this.number];
  }

  /** Leads a ride to the next sign. The tour begins again after the last one. */
  lead(ride: Ride): void {
    const tiles = road(ride.at, this.stop);
    const [first, second = first] = tiles.map(([x, y]) => centre(x, y));
    if (tiles[0].join() !== [toTile(ride.at.x), toTile(ride.at.z)].join()) Object.assign(ride.at, first, { y: 0 });
    // The guide who is already near goes on from his place.
    const { guide } = this;
    if (!this.on || apart(guide.at, ride.at) > LEASH) {
      Object.assign(guide.at, second, { y: 0 });
      guide.heading = Math.atan2(second.x - ride.at.x, second.z - ride.at.z);
    }
    const foot = signFoot(this.stop);
    const before = tiles.length > 1 ? centre(...tiles.at(-2)!) : ride.at;
    const way = runsEast(this.stop) ? { x: Math.sign(foot.x - before.x), z: 0 } : { x: 0, z: Math.sign(foot.z - before.z) };
    Object.assign(this, { foot, way });
    // The guide waits at the right side of the street, so that the player sees the sign.
    const post = { x: foot.x - way.x * POST - way.z * 2.4, z: foot.z - way.z * POST + way.x * 2.4 };
    this.path = [...tiles.slice(2, -1).map(([x, y]) => centre(x, y)), post];
    this.on = true;
    this.here = false;
    this.left = 0;
    this.still = 0;
  }

  /** Goes on to the sign after this one, or ends the tour after the last one. */
  next(ride: Ride): void {
    this.number = (this.number + 1) % STOPS.length;
    if (this.number) this.lead(ride);
    else {
      this.on = false;
      this.onEnd();
    }
  }

  /** Gives the reins back to the player. The tour later goes on with the next sign that the player has not seen. */
  pause(): void {
    if (this.on && this.here) this.number = (this.number + 1) % STOPS.length;
    this.on = false;
    this.here = false;
  }

  /** Moves the guide along his path. At the sign, he turns to the player. */
  private ahead(ride: Ride, dt: number, reads: boolean): void {
    const { guide, path } = this;
    while (path.length > 1 && apart(path[0], guide.at) < TILE / 2) path.shift();
    if (path.length === 1 && apart(path[0], guide.at) < 0.5) path.pop();
    if (!path.length) {
      guide.speed = 0;
      guide.heading = turnTo(guide.heading, Math.atan2(ride.at.x - guide.at.x, ride.at.z - guide.at.z), dt * 4);
      return;
    }
    const waits = reads || apart(guide.at, ride.at) > LEASH;
    const pace = path.length > 1 ? PACE : brake(apart(path[0], guide.at)) + 0.3;
    guide.step(toward(guide, path[0], waits ? 0 : pace, dt), dt, () => false);
  }

  /** Moves the guide, and gives the reins for the ride of the player. Both wait while the player reads. */
  step(ride: Ride, dt: number, reads: boolean): Reins {
    this.ahead(ride, dt, reads);
    if (this.here) {
      this.rest(ride, dt, reads);
      return toward(ride, this.foot, 0, dt);
    }
    // On the last straight, the player rides to the middle of the street and not to the side where the guide waits.
    const { foot, way, path, guide } = this;
    const aside = Math.abs((ride.at.x - foot.x) * way.z - (ride.at.z - foot.z) * way.x);
    const straight = path.length < 2 && aside < 3;
    const left = straight ? apart(foot, ride.at) - VIEW : Infinity;
    this.here = left < 0.5;
    this.rescue(ride, reads ? 0 : dt);
    const speed = Math.min((apart(guide.at, ride.at) - GAP) * 2.5 + (straight ? PACE : 0), brake(left) + 0.3);
    return toward(ride, straight ? foot : guide.at, reads ? 0 : Math.max(0, speed), dt);
  }

  /** Counts the time at a sign. After the player has read the text, the tour goes on soon. */
  private rest(ride: Ride, dt: number, reads: boolean): void {
    this.left = reads ? READ : (this.left || STAY) - dt;
    if (this.left > 0) return;
    this.left = 0;
    this.next(ride);
  }

  /** Puts a ride that does not get on back in the middle of the street. */
  private rescue(ride: Ride, dt: number): void {
    this.still = Math.abs(ride.speed) < 0.5 ? this.still + dt : 0;
    if (this.still < STUCK) return;
    const [[x, y]] = road(ride.at, this.stop);
    Object.assign(ride.at, centre(x, y), { y: 0 });
    this.lead(ride);
  }
}
