// The game: the hero with his rides, his way through the city, and what the player can do there. It draws nothing.
import { Raycaster, Vector2, Vector3 } from 'three/webgpu';
import { BOARD, START, STATIONS, apart, centre, clamp, codeAt, findPath, groundHeight, isOpen, nearestFree, toTile, turnTo } from './city';
import type { Mount, Point } from './city';
import type { City } from './cityMesh';
import { Eye } from './eye';
import { CALM, Feel } from './feel';
import { on } from './flags';
import { covered } from './focus';
import { Hands } from './hands';
import type { Hand, Order } from './hands';
import { Heat } from './heat';
import { WAYS } from './keys';
import type { Action } from './keys';
import { Lessons } from './lessons';
import type { Match } from './match';
import { Link } from './net';
import type { Stance } from './net';
import { PAD } from './pad';
import { PIECES, Pieces } from './pieces';
import { Ride } from './ride';
import type { Reins } from './ride';
import { Sky } from './sky';
import { STOPS, signFoot, signOn } from './stops';
import type { SignId } from './stops';
import { recall, remember } from './store';
import { Pawn, Streets } from './streets';
import { REACH, Sword } from './sword';
import { Tour } from './tour';
import { passes } from './walls';
import { say } from './words';

/** Speeds of the hero on foot in m/s, and the lowest one on the way to a point. */
const WALK = 6.5;
const RUN = 12;
const MARCH = 8.5;

/** Distance in metres at which the player can mount a ride, and from the edge of the board at which a game can start. */
const ARM = 3.4;

/** Metres at which a player on foot can read a sign of the tour. */
const SIGHT = 12;

/** Metres at which the player gets on a horse for the tour. A horse that is farther away comes to the player. */
const CALL = 10;

/** Metres that a tap can reach. */
const HORIZON = 4000;

/** Seconds for which news stays on the page. */
const NEWS = 4;

/** Part of the way of a stick after which it counts as fully pushed. */
const FULL = 0.95;

/** What the page shows around the picture. */
export type Hud = {
  captured: number;
  /** Thing in reach: a ride, the chessboard or a sign of the tour. */
  near: Mount | 'chess' | 'sign' | null;
  riding: Mount | null;
  /** Distance of the nearest black pawn, and its direction in sixteenths of a turn to the right. */
  hint: string;
  turn: number;
  /** News or lesson for this moment, or nothing. */
  lesson: string;
  /** What the player holds, and the key or the button that uses the thing in reach. */
  hand: Hand;
  useKey: string;
  /** Part of the city that is ready, from 0 to 1. */
  ready: number;
  /** Number of players in this world, or 0 without a relay. */
  players: number;
  /** Text about the game of chess, or null when nobody plays. */
  chess: string | null;
  /** Hour of the city as text, in steps of ten minutes. */
  clock: string;
  /** True in the photo mode. */
  photo: boolean;
  /** True while a line of news shows. */
  news: boolean;
  /** Next sign of the guided tour, and true if the player stands before it; null without a guide. */
  tour: { id: SignId; here: boolean } | null;
};

/** Hour of the day as a clock shows it, in steps of ten minutes. */
const clockText = (hour: number): string => `${Math.floor(hour)}:${Math.floor((hour % 1) * 6)}0`;

/** Place and direction of the start, in tiles and degrees; "?at=x,y,yaw" in the address chooses another one. */
function startPlace(): { x: number; y: number; yaw: number } {
  const [x, y, yaw, ...more] = new URLSearchParams(location.search).get('at')?.split(',').map(Number) ?? [];
  return [x, y, yaw].every(Number.isFinite) && !more.length ? { x, y, yaw } : START;
}

/** Everything that changes from frame to frame and must not cause a render of the page. */
export class Game {
  /** Place of the hero, and the direction of his look in radians. */
  readonly hero = new Vector3();
  heading: number;
  /** Phase of the legs, and the metres on foot. */
  stride = 0;
  walked = 0;
  /** Way that the hero walks by himself, and the black pawn or the ride at its end. */
  path: Point[] = [];
  private target: Pawn | Ride | null = null;
  /** Ride under the hero, or null on foot, and every ride of the city. */
  ride: Ride | null = null;
  readonly rides = STATIONS.map((station) => new Ride(station));
  /** Last place on dry ground, for a ride that falls into the water. */
  private readonly dry = new Vector3();
  /** Output to the ears and hands of the player, input from the hands, and the view. */
  readonly feel = new Feel();
  readonly hands = new Hands(this.feel.pad, this);
  readonly eye: Eye;
  /** Sword of the hero. */
  readonly sword = new Sword(this.feel);
  /** People and cars on the streets. */
  readonly streets = new Streets();
  /** The guided tour, and true after the player has let the reins go since its start. Only then a new order to steer ends the tour. */
  readonly tour = new Tour(this.streets);
  private loose = false;
  /** Order to jump, which waits for the next frame. */
  private hop = false;
  /** True while the hero plays chess; the board then owns taps and the camera. */
  playing = false;
  /** True when the paper is gone and the player sees the city. */
  open = false;
  /** Hour and weather of the city. */
  readonly sky = new Sky();
  /** Lost pieces of White that the player has found. */
  readonly pieces = new Pieces();
  /** Time of the players on each tile. */
  readonly heat = new Heat();
  /** Connection with the other players. */
  readonly link = new Link();
  /** Hints for a new player. */
  private readonly lessons = new Lessons();
  /** Line of news, and the seconds for which it still stays. */
  private news = { text: '', left: 0 };
  /** Seconds that the moving things have had; they stop in the photo mode. */
  time = 0;
  /** Hears the orders about the window, which the page does. */
  onOrder: (order: Order) => void = () => {};
  /** Hears the name of a sign that the player wants to read. */
  onRead: (id: SignId) => void = () => {};

  constructor(readonly city: City, readonly match: Match) {
    const { x, y, yaw } = startPlace();
    const c = centre(x, y);
    this.hero.set(c.x, groundHeight(c), c.z);
    this.dry.copy(this.hero);
    this.heading = (yaw * Math.PI) / 180;
    this.eye = new Eye(city.walls, this.heading);
    match.onHit = (at) => this.feel.hit(at);
    this.sky.onFlash = (distance) => this.feel.space.thunder(distance);
    this.tour.onEnd = () => this.tell(say('That was the tour. The city is yours'));
  }

  /** Advances the game by the seconds of a frame. The world stands still in the photo mode. */
  step(frame: number): void {
    const { eye, hands, link } = this;
    link.send(() => this.stance());
    link.guests.at(performance.now(), frame);
    hands.poll(frame, eye.photo !== null);
    this.news.left -= frame;
    const dt = eye.photo ? 0 : this.feel.pass(frame);
    if (eye.photo) {
      // The triggers of a controller move the camera up and down, so its buttons must not.
      const up = Number(hands.presses('use')) - Number(hands.presses('run')) + hands.pad.gas;
      eye.photo.move([...hands.wish, up], eye.yaw, eye.pitch, frame);
    } else {
      this.time += frame;
      this.live(dt);
    }
    eye.aim(this, this.time, dt);
  }

  /** Lets dt seconds pass in the world. */
  private live(dt: number): void {
    const { hero, ride, tour, streets } = this;
    if (ride) this.drive(ride, dt);
    else this.walk(dt);
    this.hop = false;
    if (this.playing || tour.on) this.sword.rest();
    else this.fight(dt);
    this.search();
    streets.step(dt, hero, this.ride, tour);
    this.match.step(dt, this.playing);
    // The hour and the lessons wait until the player sees the city.
    if (!this.open) return;
    this.sky.step(dt, on('weather'));
    if (on('heat')) this.heat.add(hero, this.link.guests.seen, dt);
    if (!tour.on && !this.playing) this.lessons.step(this, dt);
  }

  /** Advances the sword. The hero on foot turns to a pawn that comes too near. */
  private fight(dt: number): void {
    const { hero, ride } = this;
    const foe = this.sword.step(dt, hero, Math.abs(ride?.speed ?? 0), this.streets.standing);
    if (foe && !ride) this.heading = Math.atan2(foe.at.x - hero.x, foe.at.z - hero.z);
  }

  /** Takes a lost piece that is in reach. During the tour, nothing interrupts the guide. */
  private search(): void {
    if (!on('pieces') || this.tour.on || !this.pieces.take(this.hero)) return;
    const { size } = this.pieces.found;
    const last = size === PIECES.length;
    this.tell(last ? say('White has all its pieces again!') : say('Lost piece {0} of {1}', size, PIECES.length));
    this.feel.find(last);
  }

  /** Lets the guide meet a player who is here for the first time. The guide waits for an order if the player wants less motion or starts at a chosen place. */
  welcome(): void {
    if (recall('toured', false) || CALM.matches || location.search.includes('at=')) return;
    remember('toured', true);
    this.toggleTour();
  }

  /** Starts the tour or goes on with it, on a horse or on the ride of the player. During the tour, it gives the reins back. */
  private toggleTour(): void {
    const { tour } = this;
    if (tour.on) {
      tour.pause();
      this.tell(say('The reins are yours'));
      return;
    }
    if (!on('tour') || this.eye.photo) return;
    this.playing = false;
    tour.lead(this.ride ?? this.call());
    this.loose = false;
  }

  /** Gets on the nearest horse. One that is far away comes to the player. */
  private call(): Ride {
    const horse = this.nearest(this.rides.filter(({ kind }) => kind === 'horse'));
    if (apart(horse.at, this.hero) > CALL) Object.assign(horse.at, { x: this.hero.x, y: this.hero.y, z: this.hero.z });
    this.mount(horse);
    return horse;
  }

  /** The one of some rides that is nearest to the hero. */
  private nearest(rides: Ride[]): Ride {
    return rides.reduce((a, b) => (apart(b.at, this.hero) < apart(a.at, this.hero) ? b : a));
  }

  /** Goes on to the next sign before the guide does. */
  skip(): void {
    if (this.tour.on && this.ride) this.tour.next(this.ride);
  }

  /** Shows a line of news for a short time. */
  tell(text: string): void {
    this.news = { text, left: NEWS };
  }

  /** Starts the photo mode at the place of the camera, or ends it. */
  togglePhoto(): void {
    this.feel.sound.engine(null);
    this.eye.togglePhoto(this);
  }

  /** Place that the player goes to: the landing place of a jump, or the end of a walk. */
  get goal(): { at: Point; landing: boolean } | null {
    if (this.playing || this.eye.photo) return null;
    const landing = this.ride && this.ride.air > 0.25 ? this.ride.landing() : null;
    const at = landing ?? this.path.at(-1);
    return at ? { at, landing: landing !== null } : null;
  }

  /** Distance and direction of the nearest black pawn. */
  private hint(): Pick<Hud, 'hint' | 'turn'> {
    const { hero, eye } = this;
    const [pawn] = this.streets.standing.map(({ at }) => ({ at, far: apart(at, hero) })).sort((a, b) => a.far - b.far);
    if (!pawn) return { hint: '', turn: 0 };
    const way = Math.atan2(pawn.at.x - hero.x, pawn.at.z - hero.z);
    return { hint: say('Pawn {0} m', Math.round(pawn.far / 5) * 5), turn: Math.round((eye.yaw - way) / (Math.PI / 8)) & 15 };
  }

  /** News, or the lesson that helps now. Nothing stands in the picture of the photo mode, and no lesson disturbs the tour or the game of chess. */
  private line(): string {
    if (this.news.left > 0) return this.news.text;
    return this.eye.photo || this.playing || this.tour.on ? '' : this.lessons.text(this);
  }

  /** State of the page texts. */
  hud(): Hud {
    const { tour, hands, link } = this;
    const near = this.near();
    return {
      captured: this.streets.pawns.length - this.streets.standing.length,
      near: near instanceof Ride ? near.kind : near, riding: this.ride?.kind ?? null, ...this.hint(),
      lesson: this.line(), hand: hands.kind, useKey: hands.kind === 'pad' ? hands.pad.name(PAD.west) : hands.keys.name('use'),
      ready: this.city.ready, players: link.live ? link.guests.seen.length + 1 : 0,
      chess: this.playing ? this.match.status : null, clock: clockText(this.sky.hour), photo: this.eye.photo !== null, news: this.news.left > 0,
      tour: tour.on ? { id: tour.stop.id, here: tour.here } : null,
    };
  }

  /** Place and pose of the hero for the other players. */
  private stance(): Stance {
    // In the frame of a mount, the hero is not on the ride yet, but the others already see a rider.
    const { at: { x, y, z } = this.hero, heading = this.heading, kind = null, air = 0, nose = 0, lean = 0 } = this.ride ?? {};
    return { x, y, z, heading, mount: kind, swing: this.sword.swing > 0, air: air > 0, nose, lean };
  }

  /** Does what the player orders with a key or a button. */
  order(order: Order): void {
    const way = WAYS[order as Action];
    if (way) {
      if (this.playing && !this.eye.photo) this.match.steer(...way);
    } else if (order === 'strike') this.strike();
    else if (order === 'use') this.use();
    else if (order === 'tour') this.toggleTour();
    else if (order !== 'run') this.onOrder(order);
  }

  /** Reads a sign, mounts, dismounts, or starts and leaves the game of chess, as the place allows. */
  private use(): void {
    // In the photo mode, this key lifts the camera.
    if (this.eye.photo) return;
    if (this.playing) {
      this.playing = false;
      return;
    }
    const near = this.near();
    if (near === 'chess') this.sitDown();
    else if (near === 'sign') this.onRead(this.sign()!);
    else if (near) this.mount(near);
    else if (this.ride) this.leaveRide();
  }

  /** Swings the sword on foot, jumps on a ride, chooses a square on the chessboard, or takes a picture. */
  private strike(): void {
    if (this.eye.photo) this.onOrder('shot');
    else if (this.playing) this.match.pick();
    else if (this.ride) this.hop = true;
    else this.sword.order();
  }

  /** Turns the camera by angles to the right and down. Over the chessboard, it stands still. */
  look(right: number, down: number): void {
    if (!this.playing || this.eye.photo) this.eye.look(right, down);
  }

  /** Brings the camera nearer or farther away by a factor. */
  approach(factor: number): void {
    this.eye.approach(factor);
  }

  /** Gives a tap on a point of the picture to a sign, to the chessboard or to the hero. */
  tap(point: Vector2): void {
    if (this.eye.photo) return;
    const caster = new Raycaster();
    caster.setFromCamera(point, this.eye.camera);
    const { origin, direction } = caster.ray;
    const far = this.city.walls.castRay(origin, direction, HORIZON);
    const sign = signOn(origin, direction, far);
    if (this.playing) this.match.tap(origin, direction);
    else if (sign) this.onRead(sign);
    else if (!this.ride) this.sendAlong(origin, direction, far);
  }

  /** Sends the hero to the black pawn, the ride or the square that a tap ray meets. The next wall is `far` metres away. */
  private sendAlong(from: Vector3, way: Vector3, far: number): void {
    const hit = way.y < 0 ? Math.min(far, (0.1 - from.y) / way.y) : far;
    // A finger covers about a twentieth of the screen, so the target grows with distance.
    const finger = Math.tan((this.eye.camera.fov * Math.PI) / 360) * 0.1;
    const [aimed] = [...this.streets.standing, ...this.rides]
      .map((target) => ({ target, ...passes(from, way, { x: target.at.x, y: target instanceof Pawn ? 1.4 : 1, z: target.at.z }) }))
      .filter(({ along, miss }) => along >= 0 && along <= hit + 3 && miss <= 1 + along * finger)
      .sort((a, b) => a.miss - b.miss);
    if (aimed) this.send(aimed.target.at, aimed.target);
    else if (hit < HORIZON) this.goTo({ x: from.x + way.x * hit, z: from.z + way.z * hit });
  }

  /** Sign that the player can read from here: the one that the guide shows, or one in front of a player on foot. */
  private sign(): SignId | null {
    const { tour, hero } = this;
    if (this.ride) return tour.on && tour.here ? tour.stop.id : null;
    return STOPS.find((stop) => apart(signFoot(stop), hero) < SIGHT)?.id ?? null;
  }

  /** Thing that the player can use from here: the nearest ride in reach, or else the chessboard or a sign. */
  private near(): Ride | 'chess' | 'sign' | null {
    if (this.playing) return null;
    const { hero } = this;
    const sign = this.sign() && 'sign';
    if (this.ride) return sign;
    const ride = this.nearest(this.rides);
    if (apart(ride.at, hero) < ARM) return ride;
    const reach = BOARD.square * 4 + ARM;
    return Math.abs(hero.x - BOARD.x) < reach && Math.abs(hero.z - BOARD.z) < reach ? 'chess' : sign;
  }

  /** Takes a place behind the white pieces. */
  private sitDown(): void {
    this.playing = true;
    this.send({ x: BOARD.x, z: BOARD.z + BOARD.square * 4 + 1.4 });
  }

  /** Gets on a ride. */
  private mount(ride: Ride): void {
    this.ride = ride;
    this.sword.rest();
    this.eye.yaw = ride.heading;
    this.send(null);
  }

  /** Gets off on a free side of the ride. */
  private leaveRide(): void {
    const ride = this.ride!;
    if (ride.air) return;
    this.tour.pause();
    this.feel.sound.engine(null);
    Object.assign(ride, { speed: 0, lean: 0, nose: 0 });
    this.ride = null;
    this.hero.x = ride.at.x + Math.cos(ride.heading) * 1.3;
    this.hero.z = ride.at.z - Math.sin(ride.heading) * 1.3;
    this.city.walls.push(this.hero, 0.55, true);
  }

  /** Sends the hero on foot to the nearest free place of a point on the map. */
  goTo(point: Point): void {
    if (!this.playing && !this.ride) this.send(nearestFree(point));
  }

  /** Sends the hero to a point, and to the pawn or the ride that stands there; without a point he stops. */
  private send(to: Point | null, target: Pawn | Ride | null = null): void {
    this.target = target;
    this.path = (to && findPath(this.hero, to)) ?? [];
  }

  /** Orders for the ride: those of the guide, until the player takes the reins. */
  private reins(ride: Ride, dt: number): Reins {
    const { hands, hop, tour } = this;
    const [steer, forward] = hands.wish;
    const gas = clamp(forward + hands.pad.gas, -1, 1);
    if (!gas && !steer) this.loose = true;
    else if (tour.on && this.loose) this.toggleTour();
    if (tour.on) return { ...tour.step(ride, dt, covered()), hop };
    // The end of a stick makes a horse gallop, but it lifts no wheel of a bike.
    const boost = hands.holds('run') || (ride.kind === 'horse' && hands.sticks.some(({ y }) => y > FULL));
    return { gas, steer, hop, boost };
  }

  /** Advances the ride under the hero. */
  private drive(ride: Ride, dt: number): void {
    const { feel, hero } = this;
    const hoofs = Math.floor(ride.travelled / 1.3);
    ride.step(this.reins(ride, dt), dt, (p) => this.city.walls.push(p, 0.8, ride.air === 0));
    if (ride.leapt) feel.hop();
    if (ride.impact > 2) feel.land(ride.impact);
    if (ride.kind === 'bike') feel.sound.engine(Math.abs(ride.speed));
    else if (ride.air === 0 && Math.floor(ride.travelled / 1.3) !== hoofs) feel.tread(true);
    if (ride.air === 0) this.keepDry(ride);
    hero.set(ride.at.x, ride.at.y, ride.at.z);
    this.heading = ride.heading;
  }

  /** Brings a ride that fell into the water back to the last dry place, and remembers a new one behind a ride on open ground. */
  private keepDry(ride: Ride): void {
    const { at, heading } = ride;
    if (codeAt(toTile(at.x), toTile(at.z)) === '~') {
      Object.assign(at, { x: this.dry.x, y: groundHeight(this.dry), z: this.dry.z });
      ride.speed = 0;
      ride.climb = 0;
      return;
    }
    const back = { x: at.x - Math.sin(heading) * 2, z: at.z - Math.cos(heading) * 2 };
    if ([at, back].every(({ x, z }) => isOpen(toTile(x), toTile(z)))) this.dry.set(back.x, 0, back.z);
  }

  /** Moves the hero on foot, from the keys or along his path. */
  private walk(dt: number): void {
    const { hero } = this;
    const way = this.steered() ?? this.marched();
    if (this.ride) return;
    const speed = way.length();
    if (speed) {
      hero.x += way.x * dt;
      hero.z += way.y * dt;
      this.city.walls.push(hero, 0.55, true);
      this.heading = turnTo(this.heading, Math.atan2(way.x, way.y), dt * 12);
      const steps = Math.floor(this.stride / Math.PI);
      this.stride += speed * dt * 1.5;
      this.walked += speed * dt;
      if (Math.floor(this.stride / Math.PI) !== steps) this.feel.tread(false);
    } else {
      this.stride = 0;
      if (this.playing) this.heading = turnTo(this.heading, Math.PI, dt * 6);
    }
    hero.y += (groundHeight(hero) - hero.y) * Math.min(1, dt * 18);
  }

  /** Speed of the hero on foot in m/s: he runs with the run key, or with a stick at its end. */
  private get pace(): number {
    return this.hands.holds('run') || this.hands.sticks.some(({ x, y }) => Math.hypot(x, y) > FULL) ? RUN : WALK;
  }

  /** Movement in m/s that the player orders, or null without an order. It ends the walk along a path. */
  private steered(): Vector2 | null {
    const [right, forward] = this.playing ? [0, 0] : this.hands.wish;
    if (!right && !forward) return null;
    this.send(null);
    const [sin, cos] = [Math.sin(this.eye.yaw), Math.cos(this.eye.yaw)];
    return new Vector2(sin * forward - cos * right, cos * forward + sin * right).clampLength(0, 1).multiplyScalar(this.pace);
  }

  /** Movement in m/s along the path of the hero. */
  private marched(): Vector2 {
    const { hero } = this;
    this.pursue();
    while (this.path.length && apart(this.path[0], hero) < 0.35) this.path.shift();
    const [next] = this.path;
    return next ? new Vector2(next.x - hero.x, next.z - hero.z).setLength(Math.max(this.pace, MARCH)) : new Vector2();
  }

  /** Keeps the path on a pawn that moves, and gets on a ride in reach. */
  private pursue(): void {
    const { target, hero } = this;
    if (!target) return;
    const far = apart(target.at, hero);
    if (target instanceof Ride) {
      if (far < ARM - 0.6) this.mount(target);
      return;
    }
    const goal = this.path.at(-1);
    if (target.burst) this.send(null);
    else if (far < REACH - 0.7) this.path = [];
    else if (!goal || apart(goal, target.at) > 1) this.send(target.at, target);
  }
}
