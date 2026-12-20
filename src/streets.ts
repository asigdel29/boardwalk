// The people and the cars on the streets, and who waits for whom. It draws nothing, so a test can ride through the traffic.
import { Vector3 } from 'three/webgpu';
import { LANE, LOTS, apart, bend, isStreet, turnTo } from './city.ts';
import type { Point, Way } from './city.ts';
import type { Comer, Tour } from './tour.ts';

/** Follows the streets at a fixed distance to the right of the centre line. */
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
}

/** Every street tile on the map. */
export function allStreets(): [number, number][] {
  return LOTS.filter(({ x, y }) => isStreet(x, y)).map(({ x, y }) => [x, y]);
}

/** Street tiles spread over the map, to start walkers on. */
function streetTiles(count: number, shift: number): [number, number][] {
  const all = allStreets();
  return Array.from({ length: count }, (_, i) => all[(shift + Math.floor((i * all.length) / count)) % all.length]);
}

/** All cars of the city. */
export const traffic = (): StreetWalker[] => streetTiles(40, 5).map((tile) => new StreetWalker(tile, 7, LANE));

/** All citizens of the city. Some walk faster than others, and not all on the same line. */
export const crowd = (): StreetWalker[] => streetTiles(60, 2).map((tile, i) => new StreetWalker(tile, 1.5 + (i % 3) * 0.3, i % 2 ? 2.9 : 3.2));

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

/** Moves all cars. A car waits for the hero, for the guide and the car in front, and before a crossing that the tour closes. */
export function drive(cars: StreetWalker[], dt: number, hero: Point, tour: Tour): void {
  const { guide, on } = tour;
  cars.forEach((car, i) => {
    // Two cars that are each in front of the other do not both wait.
    const queue = cars.some((o, j) => o !== car && follows(car, o) && blocks(o.at, car) && (j < i || !blocks(car.at, o)));
    // The guide at a sign stands in the middle of the street, so the cars beside him go on.
    const led = on && follows(car, guide) && blocks(guide.at, car, 1.5);
    car.step(dt, queue || led || blocks(hero, car), (from, to) => tour.closes(from, to));
  });
}

/** True if a person must not yet step into the way of a rider who comes. One who is already in the way goes on. */
export function waitsFor(person: Mover, rider: Comer): boolean {
  const [front, side] = seen(rider, person.at);
  const comes = front > 0 && front < rider.speed * 2;
  return comes && Math.abs(side) > 1 && Math.abs(side) < 4 && Math.sign(side) * Math.sin(person.heading - rider.heading) < -0.3;
}

/** Metres between the middle of a rider and the nearest car or person in front. */
export function freeWay(rider: Mover, cars: Mover[], people: Mover[]): number {
  // Half the length and half the width of each one, with the room that a rider needs beside them.
  const free = (others: Mover[], long: number, wide: number): number[] => others.map((other) => {
    const [front, side] = seen(rider, other.at);
    const along = Math.abs(Math.cos(other.heading - rider.heading));
    const across = Math.abs(Math.sin(other.heading - rider.heading));
    const meets = front > 0 && Math.abs(side) < along * wide + across * long;
    return meets ? front - along * long - across * wide : Infinity;
  });
  return Math.min(...free(cars, 2.3, 1.5), ...free(people, 0.4, 0.9));
}

/** True if a place is too near to a car or a person for a rider who starts there. */
export const takes = (place: Point, others: Mover[]): boolean => others.some(({ at }) => apart(at, place) < 7);
