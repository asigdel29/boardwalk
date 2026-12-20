// The guided tour: the guide who rides ahead of the player from one sign to the next.
// It has no graphics, so a test can drive it.
import { LANE, RAMPS, SIDES, TILE, apart, bend, centre, clamp, crosses, isStreet, toTile, turnTo } from './city.ts';
import type { Point, Way } from './city.ts';
import { Ride } from './ride.ts';
import type { Reins } from './ride.ts';
import { STOPS, runsEast, signFoot } from './stops.ts';
import type { Stop } from './stops.ts';

/** Speed of the guide in m/s, and the braking of both riders in m/s². */
const PACE = 9;
const BRAKES = 3;

/** Metres between the player and a sign, and between the guide and a sign. The guide waits in the middle of the street, where nobody walks or drives. */
const VIEW = 11;
const POST = 7;

/** Metres from the middle of the street to the point where a rider turns right. */
const WIDE = 0.5;

/** Tiles in front of the player in which the tour closes the crossings for cars. */
const CLOSED = 7;

/** Metres that the player keeps behind the guide, and the distance at which the guide waits. */
const GAP = 7;
const LEASH = 17;

/** Metres between the middle of a rider and what he stops for. */
const CLEAR = 3;

/** Seconds at a sign before the tour goes on, and after the player has read the text. */
const STAY = 10;
const READ = 1.5;

/** Seconds without a move after which a ride starts again from the middle of the street. */
const STUCK = 8;

/** Seconds after that in which the riders do not wait for the traffic. */
const BOLD = 4;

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

/** Metres from one point to another one in the direction of a street. */
const along = (from: Point, to: Point, [x, y]: Way): number => (to.x - from.x) * x + (to.z - from.z) * y;

/** Leaves out the points that a ride has passed or will soon pass: the first one is behind it, the second one is its goal. */
function pass(path: Point[], at: Point): void {
  while (path.length > 2 && apart(path[1], at) < TILE / 2) path.shift();
}

/** Reins that bring a ride to a point at a speed. A ride that looks the other way, or that starts, first turns on the spot. */
function toward(ride: Ride, goal: Point, speed: number, dt: number): Reins {
  const way = Math.atan2(goal.x - ride.at.x, goal.z - ride.at.z);
  const off = Math.atan2(Math.sin(way - ride.heading), Math.cos(way - ride.heading));
  const back = Math.abs(off) > (ride.speed < 2 ? 0.3 : 1.9) && speed > 0;
  if (back) ride.heading = turnTo(ride.heading, way, dt * 4);
  const gas = back ? 0 : (speed * Math.max(0.4, Math.cos(off))) / ride.top;
  return { gas, steer: clamp(off * -2.5, -1, 1), hop: false, boost: false };
}

/** Someone who comes along a street: the place, the direction and the speed. */
export type Comer = { at: Point; heading: number; speed: number };

/** What the tour asks about the streets: the free metres in front of a rider, and whether somebody is too near to a place to start there. */
type Road = { room: (rider: Comer) => number; taken: (place: Point) => boolean };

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
  /** The point behind the guide and those that he still passes, the same for the player, and the tiles from the player to the sign. */
  private path: Point[] = [];
  private lane: Point[] = [];
  private tiles: Way[] = [];
  /** Seconds that the player still stands at the sign, and seconds without a move on the way. */
  private left = 0;
  private still = 0;
  /** Seconds in which the riders do not wait for the traffic, after a rider and a car waited for each other. */
  private bold = 0;
  private readonly streets: Road;

  constructor(streets: Road) {
    this.streets = streets;
  }

  /** The sign that comes next. */
  get stop(): Stop {
    return STOPS[this.number];
  }

  /** Leads a ride to the next sign, in the lane on the right side. The tour begins again after the last one. */
  lead(ride: Ride): void {
    const tiles = road(ride.at, this.stop);
    if (tiles[0].join() !== [toTile(ride.at.x), toTile(ride.at.z)].join()) Object.assign(ride.at, centre(...tiles[0]), { y: 0 });
    const ways = tiles.slice(1).map(([x, y], i): Way => [x - tiles[i][0], y - tiles[i][1]]);
    const last = ways.at(-1) ?? (runsEast(this.stop) ? [1, 0] : [0, 1]);
    // A wide right turn does not touch the walkway at the corner.
    const right = ([ax, ay]: Way, [bx, by]: Way): boolean => ax * by > ay * bx;
    const lane = tiles.slice(1, -1).map((tile, i) => bend(tile, ways[i], ways[i + 1], right(ways[i], ways[i + 1]) ? WIDE : LANE));
    const foot = signFoot(this.stop);
    // Point before the sign, and at the right side of the middle of the street.
    const before = (far: number, aside: number): Point => ({ x: foot.x - last[0] * far - last[1] * aside, z: foot.z - last[1] * far + last[0] * aside });
    const view = before(VIEW, LANE);
    const beyond = (p: Point): boolean => along(view, p, last) > 0;
    // A ride that is already too near to the sign starts at the place before it.
    if (beyond(ride.at) && ways.every((way) => way.join() === last.join())) {
      Object.assign(ride.at, view, { y: 0 });
      ride.speed = 0;
    }
    // The guide leaves the lane early enough to stop in the middle of the street without a swing.
    this.path = this.follow(ride, tiles, ways, [...lane.slice(0, -1), before(POST, 0)]);
    this.lane = [{ ...ride.at }, ...lane.slice(0, lane.findLastIndex((p) => !beyond(p)) + 1), view];
    this.tiles = tiles;
    this.on = true;
    this.here = false;
    this.left = 0;
    this.still = 0;
  }

  /** The points that the guide must still pass, after the place where he is. He goes on from there if he is on the way in front of the player; else he starts at the first free point. */
  private follow(ride: Ride, tiles: Way[], ways: Way[], points: Point[]): Point[] {
    const { guide } = this;
    const tile = [toTile(guide.at.x), toTile(guide.at.z)].join();
    const at = tiles.findIndex((one) => one.join() === tile);
    const leads = this.on && apart(guide.at, ride.at) < LEASH && (at > 0 || (at === 0 && along(ride.at, guide.at, ways[0]) > 0));
    if (leads) {
      const left = points.slice(Math.min(Math.max(0, at - 1), points.length - 1));
      const passed = left.length > 1 && along(left[0], guide.at, ways[Math.max(0, at - 1)]) > 0;
      return [{ ...guide.at }, ...left.slice(passed ? 1 : 0)];
    }
    const first = Math.max(0, points.findIndex((p) => !this.streets.taken(p)));
    Object.assign(guide.at, points[first], { y: 0 });
    guide.speed = 0;
    guide.heading = Math.atan2(guide.at.x - ride.at.x, guide.at.z - ride.at.z);
    return [{ ...guide.at }, ...points.slice(first)];
  }

  /** True if a car that comes from one tile must wait before the next one: a crossing that the tour soon passes. A car that drives in front of the guide goes on. */
  closes(from: Way, to: Way): boolean {
    if (!this.on || !crosses(to[0], to[1])) return false;
    const at = this.tiles.slice(0, CLOSED).findIndex((tile) => tile.join() === to.join());
    return at >= 0 && this.tiles[at - 1]?.join() !== from.join();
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

  /** Those for whom the people wait: both riders, each on the line that he is on, and on the line after the next corner. */
  comers(ride: Comer): Comer[] {
    const lines = [{ path: this.lane, speed: ride.speed }, { path: this.path, speed: this.guide.speed }];
    return lines.flatMap(({ path, speed }) => path.slice(1, 3).map((to, i) => ({ at: path[i], heading: Math.atan2(to.x - path[i].x, to.z - path[i].z), speed })));
  }

  /** Moves the guide along his path. At the sign, he turns to the player. */
  private ahead(ride: Ride, dt: number, reads: boolean): void {
    const { guide, path } = this;
    pass(path, guide.at);
    if (path.length === 2 && apart(path[1], guide.at) < 0.5) path.pop();
    if (path.length < 2) {
      guide.speed = 0;
      guide.heading = turnTo(guide.heading, Math.atan2(ride.at.x - guide.at.x, ride.at.z - guide.at.z), dt * 4);
      return;
    }
    const waits = reads || apart(guide.at, ride.at) > LEASH;
    const pace = Math.min(path.length > 2 ? PACE : brake(apart(path[1], guide.at)) + 0.3, this.free(guide));
    guide.step(toward(guide, path[1], waits ? 0 : pace, dt), dt, () => false);
  }

  /** Moves the guide, and gives the reins for the ride of the player. Both wait while the player reads. */
  step(ride: Ride, dt: number, reads: boolean): Reins {
    this.ahead(ride, dt, reads);
    const { path, lane, guide, tiles } = this;
    pass(lane, ride.at);
    const [x, y] = [toTile(ride.at.x), toTile(ride.at.z)];
    tiles.splice(0, tiles.findIndex((tile) => tile[0] === x && tile[1] === y));
    if (this.here) {
      // The horse turns to the sign, so that the whole sign is in a narrow picture.
      const foot = signFoot(this.stop);
      ride.heading = turnTo(ride.heading, Math.atan2(foot.x - ride.at.x, foot.z - ride.at.z), dt * 2);
      this.rest(ride, dt, reads);
      return { gas: 0, steer: 0, hop: false, boost: false };
    }
    const left = lane.length > 2 ? Infinity : apart(lane[1], ride.at);
    // A horse that jumps from a ramp over the place comes back to it.
    this.here = left < 0.5 && ride.air === 0;
    this.rescue(ride, reads ? 0 : dt);
    // The player comes nearer when the guide stands at the sign.
    const gap = path.length < 2 ? Infinity : (apart(guide.at, ride.at) - GAP) * 2.5 + (lane.length > 2 ? 0 : PACE);
    const speed = Math.min(gap, brake(left) + 0.3, this.free(ride));
    return toward(ride, lane[1], reads ? 0 : Math.max(0, speed), dt);
  }

  /** Speed that lets a rider stop before the next car or person. */
  private free(ride: Ride): number {
    return this.bold > 0 ? PACE : brake(this.streets.room(ride) - CLEAR);
  }

  /** Counts the time at a sign. After the player has read the text, the tour goes on soon. */
  private rest(ride: Ride, dt: number, reads: boolean): void {
    this.left = reads ? READ : (this.left || STAY) - dt;
    if (this.left > 0) return;
    this.left = 0;
    this.next(ride);
  }

  /** Puts a ride that does not get on back in the middle of the street. From there, it goes on in any case. */
  private rescue(ride: Ride, dt: number): void {
    this.bold -= dt;
    this.still = Math.abs(ride.speed) < 0.5 ? this.still + dt : 0;
    if (this.still < STUCK) return;
    const [[x, y]] = road(ride.at, this.stop);
    Object.assign(ride.at, centre(x, y), { y: 0 });
    this.lead(ride);
    this.bold = BOLD;
  }
}
