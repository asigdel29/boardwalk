// The people and the cars on the streets, and who waits for whom. It draws nothing, so a test can ride through the traffic.
import { Vector3 } from 'three/webgpu';
import { LANE, LOTS, SIDES, START, apart, bend, centre, isStreet, turnTo } from './city.ts';
import type { Point, Way } from './city.ts';
import type { Comer, Tour } from './tour.ts';

/** Number of black pawns to capture. */
export const PAWNS = 8;

/** Person or car that follows the streets at a fixed distance to the right of the centre line. */
export class StreetWalker {
  /** Place on the ground plane; y is the ground height. */
  readonly at = new Vector3();
  /** Direction of travel in radians; 0 looks along +z. */
  heading = 0;
  /** Metres walked, for the leg swing. */
  walked = 0;
  /** Metres per second, and metres to the right of the middle of the street. */
  private readonly speed: number;
  private readonly offset: number;
  /** Tile under the walker, the direction to the next one, and the point where this tile ends. */
  private tile: [number, number];
  private way: [number, number];
  private goal: Point;

  constructor(tile: [number, number], speed: number, offset: number) {
    this.tile = tile;
    this.speed = speed;
    this.offset = offset;
    this.way = this.choose([0, 0]);
    this.goal = bend(tile, this.way, this.way, offset);
    this.at.set(this.goal.x, 0, this.goal.z);
    this.heading = Math.atan2(this.way[0], this.way[1]);
  }

  /** Moves for one frame; a blocked walker waits. One who comes to a closed tile waits before it. */
  step(dt: number, blocked: boolean, closed?: (from: Way, to: Way) => boolean): void {
    if (blocked) return;
    const dx = this.goal.x - this.at.x;
    const dz = this.goal.z - this.at.z;
    const distance = Math.hypot(dx, dz);
    const move = this.speed * dt;
    if (distance <= move) {
      const to: [number, number] = [this.tile[0] + this.way[0], this.tile[1] + this.way[1]];
      if (closed?.(this.tile, to)) return;
      this.tile = to;
      const next = this.choose(this.way);
      this.goal = bend(to, this.way, next, this.offset);
      this.way = next;
      return;
    }
    this.at.x += (dx / distance) * move;
    this.at.z += (dz / distance) * move;
    this.walked += move;
    this.heading = turnTo(this.heading, Math.atan2(dx, dz), dt * 8);
  }

  /** Picks the next direction: any street except straight back, unless it is a dead end. */
  private choose(from: [number, number]): [number, number] {
    const free = SIDES.filter(([x, y]) => isStreet(this.tile[0] + x, this.tile[1] + y));
    const ahead = free.filter(([x, y]) => x !== -from[0] || y !== -from[1]);
    const options = ahead.length ? ahead : free;
    return options[Math.floor(Math.random() * options.length)];
  }
}

/** A black pawn on the streets. */
export class Pawn extends StreetWalker {
  /** Seconds since its capture; 0 while it stands. */
  burst = 0;
  /** True while a hero who hunts is near. The pawn then stands still, shakes and looks at the hero. */
  scared = false;

  /** Moves for dt seconds. The hero is null while he leaves the pawns in peace. */
  meet(dt: number, hero: Vector3 | null, held: boolean): void {
    this.scared = hero !== null && this.at.distanceTo(hero) < 6;
    this.step(dt, this.scared || this.burst > 0 || held);
    if (this.burst) this.burst += dt;
    else if (hero && this.scared) this.heading = turnTo(this.heading, Math.atan2(hero.x - this.at.x, hero.z - this.at.z), dt * 6);
  }
}

/** Every street tile on the map. */
const TILES = LOTS.filter(({ x, y }) => isStreet(x, y)).map(({ x, y }): [number, number] => [x, y]);

/** Street tiles spread over the map, to start walkers on. */
const spread = (count: number, shift: number): [number, number][] => Array.from({ length: count }, (_, i) => TILES[(shift + Math.floor((i * TILES.length) / count)) % TILES.length]);

/** The black pawns at the start of the hunt, within a short ride of the hero. */
function hunted(): Pawn[] {
  const home = centre(START.x, START.y);
  const tiles = TILES.filter(([x, y]) => {
    const far = apart(centre(x, y), home);
    return far > 24 && far < 150;
  });
  return Array.from({ length: PAWNS }, (_, i) => new Pawn(tiles[Math.floor(((i + 0.5) / PAWNS) * tiles.length)], 1.5, 2.8));
}

/** Someone on the street: the place and the direction. */
type Mover = Omit<Comer, 'speed'>;

/** Metres from someone to a point: forward, and to the left side. */
function seen({ at, heading }: Mover, p: Point): [front: number, side: number] {
  const dx = p.x - at.x;
  const dz = p.z - at.z;
  return [dx * Math.sin(heading) + dz * Math.cos(heading), dx * Math.cos(heading) - dz * Math.sin(heading)];
}

/** True if a point is in the way of a car, at most some metres beside its middle. */
function blocks(p: Point, car: Mover, wide = 1.8): boolean {
  const [front, side] = seen(car, p);
  return front > 0 && front < 6 && Math.abs(side) < wide;
}

/** True if someone goes in the same direction as a car. */
const follows = (car: Mover, other: Mover): boolean => Math.cos(other.heading - car.heading) > 0.7;

/** True if a person must not yet step into the way of a rider who comes. One who is already in the way goes on. */
function waitsFor(person: Mover, rider: Comer): boolean {
  const [front, side] = seen(rider, person.at);
  const comes = front > 0 && front < rider.speed * 2;
  return comes && Math.abs(side) > 1 && Math.abs(side) < 4 && Math.sign(side) * Math.sin(person.heading - rider.heading) < -0.3;
}

/** Number of cars. The picture has room for exactly this many. */
export const CARS = 40;

/** Everybody on the streets who is not a player. */
export class Streets {
  /** Some citizens walk faster than others, and not all on the same line. */
  readonly citizens = spread(60, 2).map((tile, i) => new StreetWalker(tile, 1.5 + (i % 3) * 0.3, i % 2 ? 2.9 : 3.2));
  pawns = hunted();
  readonly cars = spread(CARS, 5).map((tile) => new StreetWalker(tile, 7, LANE));

  /** Puts all black pawns back on the streets. */
  restart(): void {
    this.pawns = hunted();
  }

  /** The black pawns that are not captured. */
  get standing(): Pawn[] {
    return this.pawns.filter(({ burst }) => !burst);
  }

  /** Moves everybody for dt seconds, around the hero and his ride. During the tour, the pawns leave the hero in peace. */
  step(dt: number, hero: Vector3, ride: Comer | null, tour: Tour): void {
    const riders = tour.on && ride ? tour.comers(ride) : ride ? [ride] : [];
    const held = (one: StreetWalker): boolean => (!tour.on && apart(one.at, hero) < 1.4) || riders.some((rider) => waitsFor(one, rider));
    for (const citizen of this.citizens) citizen.step(dt, held(citizen));
    for (const pawn of this.pawns) pawn.meet(dt, tour.on ? null : hero, held(pawn));
    this.cars.forEach((car, i) => car.step(dt, this.queues(car, i, tour) || blocks(hero, car), (from, to) => tour.closes(from, to)));
  }

  /** True if a car waits for the one in front, or for the guide. */
  private queues(car: StreetWalker, i: number, { guide, on }: Tour): boolean {
    // The guide at a sign stands in the middle of the street, so the cars beside him go on.
    if (on && follows(car, guide) && blocks(guide.at, car, 1.5)) return true;
    // Two cars that are each in front of the other do not both wait.
    return this.cars.some((other, j) => other !== car && follows(car, other) && blocks(other.at, car) && (j < i || !blocks(car.at, other)));
  }

  /** Metres between the middle of a rider and the nearest car or person in front. */
  room(rider: Mover): number {
    // Half the length and half the width of each one, with the room that a rider needs beside them.
    const free = (others: Mover[], long: number, wide: number): number[] => others.map((other) => {
      const [front, side] = seen(rider, other.at);
      const along = Math.abs(Math.cos(other.heading - rider.heading));
      const across = Math.abs(Math.sin(other.heading - rider.heading));
      const meets = front > 0 && Math.abs(side) < along * wide + across * long;
      return meets ? front - along * long - across * wide : Infinity;
    });
    return Math.min(...free(this.cars, 2.3, 1.5), ...free([...this.citizens, ...this.standing], 0.4, 0.9));
  }

  /** True if a place is too near to a car or a person for a rider who starts there. */
  taken(place: Point): boolean {
    return [...this.cars, ...this.citizens, ...this.standing].some(({ at }) => apart(at, place) < 7);
  }
}
