// The player: position, rides, sword and camera, with the keys, taps and drags that control them. It draws nothing.
import { Raycaster, Vector2, Vector3 } from 'three/webgpu';
import type { PerspectiveCamera } from 'three/webgpu';
import { BOARD, COLS, DEPTH, STATIONS, TILE, apart, centre, codeAt, findPath, groundHeight, isOpen, nearestFree, toTile, turnTo } from './city';
import type { Mount, Point } from './city';
import type { City } from './cityMesh';
import { CALM, Feel } from './feel';
import { covered, guide } from './focus';
import { Keys, WAYS } from './keys';
import type { Action } from './keys';
import type { Match } from './match';
import { Link } from './net';
import type { Stance } from './net';
import { on } from './flags';
import { Heat } from './heat';
import { PAD } from './pad';
import { Photo } from './photo';
import { PIECES, Pieces } from './pieces';
import { Ride } from './ride';
import type { Reins } from './ride';
import { Sky } from './sky';
import { recall, remember } from './store';
import { StreetWalker, allStreets, crowd, waitsFor } from './streets';
import { STOPS, signFoot, signOn } from './stops';
import { Tour } from './tour';
import type { SignId } from './stops';
import { say } from './words';

/** Number of black pawns to capture. */
export const RIVALS = 8;

/** Start state of the hero; "?at=x,y,yaw" in the address overrides it, in tiles and degrees. */
export const START = { x: 34, y: 31, yaw: 235 };

const WALK = 6.5;
const RUN = 12;
const REACH = 2.6;
/** Distance in metres at which the player can mount a ride, and from the edge of the board at which a game can start. */
const ARM = 3.4;
const ISO = { yaw: (-135 * Math.PI) / 180, pitch: Math.PI / 6, fov: 8, span: 78 };
const EYE = { fov: 40, span: 8.6 };

/** Order of the player: the action of a key, the dialog that a controller opens, or a picture in the photo mode. */
export type Order = Action | 'options' | 'shot';

/** Orders of the buttons of a controller. */
const BUTTONS: Partial<Record<number, Order>> = {
  [PAD.south]: 'strike', [PAD.west]: 'use', [PAD.north]: 'iso', [PAD.start]: 'options', [PAD.back]: 'map', [PAD.leftBumper]: 'photo', [PAD.rightBumper]: 'tour',
  [PAD.up]: 'forward', [PAD.down]: 'back', [PAD.left]: 'left', [PAD.right]: 'right',
};

/** Metres at which a player on foot can read a sign of the tour. */
const SIGHT = 12;

/** Metres at which the player gets on a horse for the tour. A horse that is farther away comes to the player. */
const CALL = 10;

/** Speed of the camera at the end of the right stick, in radians for each second: to the side, and up. */
const LOOK = [2.8, 1.5];

/** What the player holds: keys and a mouse, nothing but the screen, or a controller. */
type Hand = 'keys' | 'touch' | 'pad';

/** Seconds for which news stays on the page. */
const NEWS = 4;

/** Seconds for which a lesson stays if the player does not do what it says. */
const PATIENCE = 20;

/** Short lessons, one at a time, each at the moment when it helps: the text, when it helps, and when it is learned. */
const LESSONS: { text: (g: Game) => Record<Hand, string>; now: (g: Game) => boolean; learned: (g: Game) => boolean }[] = [
  {
    text: ({ keys }) => ({ keys: say('Walk with {0}, or click a square', keys.walk), touch: say('Walk with the stick, or tap a square'), pad: say('Walk with the left stick') }),
    now: () => true, learned: (g) => g.walked > 4 || g.ride !== null,
  },
  {
    text: () => ({ keys: say('Drag to look around'), touch: say('Drag to look around'), pad: say('Look around with the right stick') }),
    now: (g) => g.ride === null, learned: (g) => g.lastDrag > 0,
  },
  {
    text: () => {
      const arrow = say('The arrow leads to a black pawn');
      return { keys: arrow, touch: arrow, pad: arrow };
    },
    now: (g) => g.ride === null, learned: (g) => g.rivals.some((r) => r.burst > 0),
  },
  {
    text: ({ keys, feel }) => {
      const jump = (button: string): string => say('Ride at a ramp, and press {0} at its edge', button);
      return { keys: jump(keys.name('strike')), touch: say('Ride at a ramp, and tap Jump at its edge'), pad: jump(feel.pad.name(PAD.south)) };
    },
    now: (g) => g.ride !== null, learned: (g) => (g.ride?.air ?? 0) > 0.8,
  },
];

/** A black pawn and the seconds since its capture; 0 while it stands. */
type Rival = { walker: StreetWalker; burst: number };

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

/** True for a key that is not for the game: a dialog keeps its keys, a slider too, and a button keeps those that press it. */
function belongsElsewhere({ target, code, metaKey, ctrlKey }: KeyboardEvent): boolean {
  const at = target as Element;
  return metaKey || ctrlKey || covered() || at.matches('input, select') || (at.matches('button') && ['Space', 'Enter'].includes(code));
}

/** True if a stick is at its upper end. */
const forwardMost = (...sticks: { y: number }[]): boolean => sticks.some(({ y }) => y > 0.95);

/** Hour of the day as a clock shows it, in steps of ten minutes. */
const clockText = (hour: number): string => `${Math.floor(hour)}:${Math.floor((hour % 1) * 6)}0`;

/** Everything that changes from frame to frame and must not cause a React render. */
export class Game {
  readonly hero = new Vector3();
  heading = 0;
  stride = 0;
  swing = 0;
  path: Point[] = [];
  /** Black pawn or ride that the hero walks to. */
  private target: Rival | Ride | null = null;
  yaw = 0;
  pitch = 0.16;
  zoom = 1;
  /** Isometric view chosen on the page. */
  iso = false;
  /** Blend from the knight view (0) to the isometric view (1). */
  flat = 0;
  lastDrag = -10;
  ride: Ride | null = null;
  readonly rides = STATIONS.map((s) => new Ride(s));
  readonly keys = new Keys();
  /** Actions whose keys are down. */
  readonly held = new Set<Action>();
  /** Starts with the fingers on a screen without a mouse. */
  private hand: Hand = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  /** Hears the orders about the window, which the page does. */
  onOrder: (order: Order) => void = () => {};
  /** Hears the name of a sign that the player wants to read. */
  onRead: (id: SignId) => void = () => {};
  /** The guided tour, and true after the player has let the reins go since its start. Only then a new order to steer ends the tour. */
  readonly tour = new Tour();
  private loose = false;
  /** Touch stick: right and forward, from -1 to 1. */
  readonly stick = { x: 0, y: 0 };
  /** Orders that wait for the next frame, or for the end of the blow that is under way. */
  private hop = false;
  private again = false;
  /** True when the paper is gone and the player sees the city. */
  open = false;
  /** Metres on foot. */
  walked = 0;
  /** Lessons that are not learned, and the seconds for which the first one that fits has been there. */
  private lessons = [...LESSONS];
  private patience = 0;
  readonly feel = new Feel();
  /** Hour and weather of the city. */
  readonly sky = new Sky();
  readonly citizens = crowd();
  rivals: Rival[] = [];
  /** True while the hero plays chess; the board then owns taps and the camera. */
  playing = false;
  /** Lost pieces of White that the player has found. */
  readonly pieces = new Pieces();
  /** Time of the players on each tile. */
  readonly heat = new Heat();
  /** Free camera of the photo mode; the city then stands still. */
  photo: Photo | null = null;
  /** Line of news, and the seconds for which it still stays. */
  private news = { text: '', left: 0 };
  /** Time of the last picture in seconds. */
  private now = 0;
  private camera: PerspectiveCamera | null = null;
  /** Connection with the other players. */
  readonly link = new Link();
  private readonly dry = new Vector3();

  constructor(readonly city: City, readonly match: Match) {
    const asked = new URLSearchParams(location.search).get('at')?.split(',').map(Number);
    const [x, y, yaw] = asked?.length === 3 && asked.every(Number.isFinite) ? asked : [START.x, START.y, START.yaw];
    const c = centre(x, y);
    this.hero.set(c.x, groundHeight(c), c.z);
    this.dry.copy(this.hero);
    this.yaw = (yaw * Math.PI) / 180;
    this.heading = this.yaw;
    this.match.onHit = (at) => this.feel.hit(at);
    this.sky.onFlash = (distance) => this.feel.space.thunder(distance);
    this.tour.onEnd = () => this.tell(say('That was the tour. The city is yours'));
    this.restart();
  }

  /** Puts all black pawns back on the streets within a short ride of the start. */
  restart(): void {
    const home = centre(START.x, START.y);
    const tiles = allStreets().filter(([x, y]) => {
      const far = apart(centre(x, y), home);
      return far > 24 && far < 150;
    });
    this.rivals = Array.from({ length: RIVALS }, (_, i) => ({
      walker: new StreetWalker(tiles[Math.floor(((i + 0.5) / RIVALS) * tiles.length)], 1.5, 2.8), burst: 0,
    }));
  }

  /** Advances the player by the seconds of the world; `frame` has those of the page. The world stands still in the photo mode. */
  step(dt: number, frame: number): void {
    this.link.send(() => this.stance());
    this.readPad(frame);
    this.news.left -= frame;
    if (this.photo) {
      const up = Number(this.held.has('use')) - Number(this.held.has('run')) + this.feel.pad.gas;
      this.photo.move([...this.wish(), up], this.yaw, this.pitch, frame);
      return;
    }
    for (const rival of this.rivals) if (rival.burst) rival.burst += dt;
    if (this.ride) this.drive(this.ride, dt);
    else this.walk(dt);
    this.hop = false;
    if (!this.playing && !this.tour.on) this.strike(dt);
    this.search();
    if (this.open) this.live(dt);
  }

  /** Lets the time of the city pass, when the player sees it. */
  private live(dt: number): void {
    this.sky.step(dt, on('weather'));
    if (on('heat')) this.heat.add(this.hero, this.link.guests.seen, dt);
    this.teach(dt);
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
  toggleTour(): void {
    const { tour } = this;
    if (tour.on) {
      tour.pause();
      this.tell(say('The reins are yours'));
      return;
    }
    if (!on('tour') || this.photo) return;
    this.playing = false;
    if (!this.ride) {
      const far = (ride: Ride): number => apart(ride.at, this.hero);
      const horse = this.rides.filter(({ kind }) => kind === 'horse').reduce((a, b) => (far(b) < far(a) ? b : a));
      if (far(horse) > CALL) Object.assign(horse.at, { x: this.hero.x, y: this.hero.y, z: this.hero.z });
      this.mount(horse);
    }
    // A blow that is under way would stand still during the tour.
    this.swing = 0;
    this.again = false;
    tour.lead(this.ride!);
    this.loose = false;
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
    if (this.photo || !this.camera) {
      this.photo = null;
      // The camera of the photo can look higher and lower than the one behind the player.
      this.look(0, 0);
      return;
    }
    const { camera } = this;
    this.feel.sound.engine(null);
    // The isometric camera is far away and has a very long lens, so the photo starts behind the player.
    if (this.flat > 0) {
      this.flat = 0;
      this.follow(camera, EYE.span / (2 * Math.tan((EYE.fov * Math.PI) / 360)), this.yaw, this.pitch);
      camera.fov = EYE.fov;
    }
    const way = camera.getWorldDirection(new Vector3());
    this.yaw = Math.atan2(way.x, way.z);
    this.pitch = -Math.asin(way.y);
    this.photo = new Photo(camera, this.hero);
  }

  /** Forgets the lessons that the player knows, and the one that has been there too long. */
  private teach(dt: number): void {
    if (this.tour.on) return;
    const before = this.lesson();
    this.patience += dt;
    this.lessons = this.lessons.filter((lesson) => !lesson.learned(this) && !(lesson === before && this.patience > PATIENCE));
    if (this.lesson() !== before) this.patience = 0;
  }

  /** First lesson that helps now. */
  private lesson(): (typeof LESSONS)[number] | undefined {
    return this.playing || this.tour.on ? undefined : this.lessons.find((lesson) => lesson.now(this));
  }

  /** Place that the player goes to: the landing place of a jump, or the end of a walk. */
  get goal(): { at: Point; landing: boolean } | null {
    if (this.playing || this.photo) return null;
    const landing = this.ride && this.ride.air > 0.25 ? this.ride.landing() : null;
    const at = landing ?? this.path.at(-1);
    return at ? { at, landing: landing !== null } : null;
  }

  /** Distance and direction of the nearest black pawn. */
  private hint(): Pick<Hud, 'hint' | 'turn'> {
    const { hero, yaw } = this;
    let nearest = { hint: '', turn: 0, distance: Infinity };
    for (const { walker, burst } of this.rivals) {
      const distance = apart(walker.at, hero);
      if (burst || distance >= nearest.distance) continue;
      const turn = Math.round((yaw - Math.atan2(walker.at.x - hero.x, walker.at.z - hero.z)) / (Math.PI / 8)) & 15;
      nearest = { hint: say('Pawn {0} m', Math.round(distance / 5) * 5), turn, distance };
    }
    return { hint: nearest.hint, turn: nearest.turn };
  }

  /** State of the page texts. */
  hud(): Hud {
    const { tour } = this;
    const lesson = this.lesson();
    const near = this.near();
    return {
      captured: this.rivals.filter((r) => r.burst > 0).length,
      near: near instanceof Ride ? near.kind : near, riding: this.ride?.kind ?? null, ...this.hint(),
      lesson: this.news.left > 0 ? this.news.text : (!this.photo && lesson?.text(this)[this.hand]) || '', hand: this.hand, useKey: this.hand === 'pad' ? this.feel.pad.name(PAD.west) : this.keys.name('use'),
      ready: this.city.ready, players: this.link.live ? this.link.guests.seen.length + 1 : 0,
      chess: this.playing ? this.match.status : null, clock: clockText(this.sky.hour), photo: this.photo !== null, news: this.news.left > 0,
      tour: tour.on ? { id: tour.stop.id, here: tour.here } : null,
    };
  }

  /** Place and pose of the hero for the other players. */
  private stance(): Stance {
    const { ride, hero } = this;
    const { x, y, z } = ride?.at ?? hero;
    return {
      x, y, z, heading: ride?.heading ?? this.heading, mount: ride?.kind ?? null,
      swing: this.swing > 0, air: (ride?.air ?? 0) > 0, nose: ride?.nose ?? 0, lean: ride?.lean ?? 0,
    };
  }

  /** Reads a sign, mounts, dismounts, or starts and leaves the game of chess, as the place allows. */
  use(): void {
    // In the photo mode, this key lifts the camera.
    if (this.photo) return;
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

  /** Swings the sword on foot, jumps on a ride, or chooses a square on the chessboard. */
  strikeOrHop(): void {
    if (this.photo) this.onOrder('shot');
    else if (this.playing) this.match.pick();
    else if (this.ride) this.hop = true;
    else if (this.swing) this.again = true;
    else this.draw();
  }

  /** Does what the player orders with a key or a button. */
  order(order: Order): void {
    const way = WAYS[order as Action];
    if (way) {
      if (this.playing && !this.photo) this.match.steer(...way);
    } else if (order === 'strike') this.strikeOrHop();
    else if (order === 'use') this.use();
    else if (order === 'tour') this.toggleTour();
    else if (order !== 'run') this.onOrder(order);
  }

  /** Takes the orders of the controller. A window of the page gets them first. */
  private readPad(dt: number): void {
    const { pad } = this.feel;
    const pressed = pad.poll();
    if (pressed.length || Math.hypot(pad.move.x, pad.move.y) > 0) this.hand = 'pad';
    for (const button of pressed) {
      const order = this.photo && button === PAD.east ? 'photo' : BUTTONS[button];
      if (!guide(button) && order) this.order(order);
    }
    if (!(pad.look.x || pad.look.y)) return;
    this.look(pad.look.x * LOOK[0] * dt, -pad.look.y * LOOK[1] * dt);
  }

  /** Turns the camera by angles to the right and down. */
  private look(right: number, down: number): void {
    if (!this.photo && (this.flat > 0.5 || this.playing)) return;
    const [low, high] = this.photo ? [-1.4, 1.4] : [-0.12, 1.2];
    this.yaw -= right;
    this.pitch = Math.max(low, Math.min(high, this.pitch + down));
    this.lastDrag = this.now;
  }

  /** Starts a blow of the sword. */
  private draw(): void {
    this.swing = 0.001;
    this.feel.swing();
  }

  /** Knocks a pawn apart. */
  private capture(rival: Rival): void {
    rival.burst = 0.001;
    this.feel.hit(rival.walker.at);
  }

  /** Tells which people must wait now, because the player stands in their way or a rider comes. */
  way(): (one: StreetWalker) => boolean {
    const { hero, ride, tour } = this;
    if (tour.on && ride) {
      const comers = tour.comers(ride);
      return (one) => comers.some((rider) => waitsFor(one, rider));
    }
    return (one) => apart(one.at, hero) < 1.4 || (!!ride && waitsFor(one, ride));
  }

  /** Turns the eye to look over a ride that moves. On the tour, it also follows a ride that stands and turns to a sign. */
  private chase(ride: Ride, dt: number): void {
    if (Math.abs(ride.speed) < 1 && !this.tour.on) return;
    this.yaw = turnTo(this.yaw, ride.heading, dt * 3.4);
    this.pitch += (0.2 - this.pitch) * Math.min(1, dt * 1.5);
  }

  /** Places the camera behind the player, over the chessboard, or far away with a long lens for the isometric view. */
  aim(camera: PerspectiveCamera, time: number, dt: number): void {
    const { ride } = this;
    this.now = time;
    if (this.photo) {
      this.photo.aim(camera, this.yaw, this.pitch);
      return;
    }
    const iso = this.iso && !this.playing;
    this.flat += ((iso ? 1 : 0) - this.flat) * (CALM.matches ? 1 : Math.min(1, dt * 5));
    if (Math.abs(this.flat - (iso ? 1 : 0)) < 0.001) this.flat = iso ? 1 : 0;
    const t = this.flat;
    const free = time - this.lastDrag > 1.2;
    if (!iso && free && this.path.length) this.yaw = turnTo(this.yaw, this.heading, dt * 1.6);
    if (!iso && free && ride) this.chase(ride, dt);
    if (this.playing) {
      this.overBoard(camera, CALM.matches ? 1 : Math.min(1, dt * 3.5));
      return;
    }
    const yaw = turnTo(this.yaw, ISO.yaw, t);
    const pitch = this.pitch + (ISO.pitch - this.pitch) * t;
    // Distance grows as the lens narrows, so the knight keeps his size on the way to the flat view.
    const rush = ride ? Math.min(1, Math.abs(ride.speed) / 20) : 0;
    const base = EYE.fov + rush * 14;
    camera.fov = base * Math.pow(ISO.fov / base, t);
    const near = EYE.span * (ride ? 1.05 + rush * 0.25 : 1);
    const span = near * Math.pow(ISO.span / near, t) * this.zoom;
    const distance = span / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.follow(camera, distance, yaw, pitch);
    camera.near = Math.max(0.2, distance - 420);
    camera.far = distance + 1700;
    if (ride && !iso) camera.rotateZ(-ride.lean * 0.12 * (1 - t));
    const jolt = this.feel.shake ** 2 * 0.03;
    camera.rotateX(jolt * Math.sin(time * 71));
    camera.rotateZ(jolt * Math.sin(time * 53));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (iso && t === 1) this.yaw = ISO.yaw;
  }

  /** Puts the camera at a distance behind the player, and in front of the walls there. */
  private follow(camera: PerspectiveCamera, distance: number, yaw: number, pitch: number): void {
    const back = new Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const eye = new Vector3(this.hero.x, this.hero.y + (this.ride?.kind === 'horse' ? 3.6 : 3.1), this.hero.z);
    const room = this.flat < 0.5 ? Math.max(1.6, this.city.castRay(eye, back, distance + 0.4) - 0.4) : distance;
    camera.position.copy(eye).addScaledVector(back, room);
    camera.position.y = Math.max(0.6, camera.position.y);
    camera.up.set(0, 1, 0);
    camera.lookAt(eye);
  }

  /** Connects keys, drags, taps and the wheel. */
  listen(canvas: HTMLElement, camera: PerspectiveCamera): void {
    this.camera = camera;
    this.listenToKeys();
    this.listenToPointer(canvas, camera);
  }

  /** Connects the keys. */
  private listenToKeys(): void {
    window.addEventListener('keydown', (e) => {
      if (belongsElsewhere(e)) return;
      this.hand = 'keys';
      this.keys.learn(e.code, e.key);
      const action = this.keys.action(e.code);
      if (!action) return;
      e.preventDefault();
      if (!e.repeat) this.order(action);
      this.held.add(action);
    });
    window.addEventListener('keyup', (e) => {
      // A Mac does not tell which keys went up while Command was down.
      if (e.key === 'Meta') this.held.clear();
      this.held.delete(this.keys.action(e.code)!);
    });
    // After a click, the keys belong to the game again; the detail is 0 for a button that a key pressed.
    window.addEventListener('click', (e) => {
      if (e.detail) (e.target as Element).closest<HTMLElement>('button, input')?.blur();
    });
    // The same for a slider or a list, when the player changed it with the pointer and not with keys.
    window.addEventListener('change', ({ target }) => {
      const at = target as HTMLElement;
      if (!at.matches(':focus-visible')) at.blur();
    });
    window.addEventListener('blur', () => this.held.clear());
  }

  /** Connects drags, taps and the wheel. */
  private listenToPointer(canvas: HTMLElement, camera: PerspectiveCamera): void {
    let drag: { id: number; x: number; y: number; moved: number } | null = null;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      if (drag) return;
      this.hand = e.pointerType === 'touch' ? 'touch' : 'keys';
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag = { ...drag, x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
      if (drag.moved >= 6) this.look(dx * 0.005, dy * 0.004);
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    canvas.addEventListener('pointerup', (e) => {
      if (drag?.id !== e.pointerId) return;
      const tapped = drag.moved < 6;
      drag = null;
      if (!tapped || this.photo) return;
      const box = canvas.getBoundingClientRect();
      this.tapAt(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.001);
      if (this.photo) this.photo.zoom(factor);
      else this.zoom = Math.max(0.6, Math.min(2.2, this.zoom * factor));
    }, { passive: false });
  }

  /** Gives a tap on a point of the picture to the chessboard or to the hero. */
  private tapAt(point: Vector2, camera: PerspectiveCamera): void {
    const caster = new Raycaster();
    caster.setFromCamera(point, camera);
    const { ray } = caster;
    const sign = signOn(ray.origin, ray.direction, this.city.castRay(ray.origin, ray.direction, 4000));
    if (this.playing) this.match.tap(ray.origin, ray.direction);
    else if (sign) this.onRead(sign);
    else if (!this.ride) this.tap(ray.origin, ray.direction, camera.fov);
  }

  /** Movement orders from the keys, the stick and the controller, as right and forward. */
  private wish(): [number, number] {
    if (covered()) return [0, 0];
    const { pad } = this.feel;
    let right = this.stick.x + pad.move.x;
    let forward = this.stick.y + pad.move.y;
    const buttons = Object.keys(BUTTONS).map(Number).filter((button) => pad.holds(button)).map((button) => BUTTONS[button]!);
    for (const order of new Set([...this.held, ...buttons])) {
      const [r, f] = WAYS[order as Action] ?? [0, 0];
      right += r;
      forward += f;
    }
    return [Math.max(-1, Math.min(1, right)), Math.max(-1, Math.min(1, forward))];
  }

  /** True while the run key is down, or a stick is at its end on foot. */
  private hurry(): boolean {
    const { pad } = this.feel;
    return this.held.has('run') || pad.holds(PAD.leftStick) || [this.stick, pad.move].some(({ x, y }) => Math.hypot(x, y) > 0.95);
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
    const sign = this.sign() && 'sign';
    if (this.ride) return sign;
    const far = (ride: Ride): number => apart(ride.at, this.hero);
    const ride = this.rides.reduce((a, b) => (far(b) < far(a) ? b : a));
    if (far(ride) < ARM) return ride;
    const reach = BOARD.square * 4 + ARM;
    return Math.abs(this.hero.x - BOARD.x) < reach && Math.abs(this.hero.z - BOARD.z) < reach ? 'chess' : sign;
  }

  /** Takes a place behind the white pieces. */
  private sitDown(): void {
    this.playing = true;
    this.swing = 0;
    this.send({ x: BOARD.x, z: BOARD.z + BOARD.square * 4 + 1.4 });
  }

  /** Gets on a ride. */
  private mount(ride: Ride): void {
    this.ride = ride;
    this.swing = 0;
    this.yaw = ride.heading;
    this.send(null);
  }

  /** Sends the hero to a point, and to the pawn or the ride that stands there; without a point he stops. */
  private send(to: Point | null, target: Rival | Ride | null = null): void {
    this.target = target;
    this.path = (to && findPath(this.hero, to)) ?? [];
  }

  /** Gets off on a free side of the ride. */
  private leaveRide(): void {
    const ride = this.ride!;
    if (ride.air) return;
    this.tour.pause();
    this.feel.sound.engine(null);
    ride.speed = 0;
    ride.lean = 0;
    ride.nose = 0;
    this.ride = null;
    this.heading = ride.heading;
    this.hero.x = ride.at.x + Math.cos(ride.heading) * 1.3;
    this.hero.z = ride.at.z - Math.sin(ride.heading) * 1.3;
    this.collide(this.hero, 0.55, true);
  }

  /** Orders for the ride: those of the guide, until the player takes the reins. */
  private reins(ride: Ride, dt: number): Reins {
    const [steer, forward] = this.wish();
    const gas = Math.max(-1, Math.min(1, forward + this.feel.pad.gas));
    // The end of a stick makes a horse gallop, but it lifts no wheel of a bike.
    const boost = this.held.has('run') || this.feel.pad.holds(PAD.leftStick) || (ride.kind === 'horse' && forwardMost(this.stick, this.feel.pad.move));
    if (!gas && !steer) this.loose = true;
    else if (this.tour.on && this.loose) this.toggleTour();
    return this.tour.on ? { ...this.tour.step(ride, dt, covered()), hop: this.hop } : { gas, steer, hop: this.hop, boost };
  }

  /** Advances the ride under the hero. */
  private drive(ride: Ride, dt: number): void {
    const hoofs = Math.floor(ride.travelled / 1.3);
    ride.step(this.reins(ride, dt), dt, (p) => this.collide(p, 0.8, ride.air === 0));
    if (ride.leapt) this.feel.hop();
    if (ride.impact > 2) this.feel.land(ride.impact);
    if (ride.kind === 'bike') this.feel.sound.engine(Math.abs(ride.speed));
    else if (ride.air === 0 && Math.floor(ride.travelled / 1.3) !== hoofs) this.feel.tread(true);
    const wet = codeAt(toTile(ride.at.x), toTile(ride.at.z)) === '~';
    if (wet && ride.air === 0) {
      // The ride fell into the water: it returns to the last dry place.
      ride.at.x = this.dry.x;
      ride.at.y = groundHeight(this.dry);
      ride.at.z = this.dry.z;
      ride.speed = 0;
      ride.climb = 0;
    } else if (!wet && ride.air === 0 && isOpen(toTile(ride.at.x), toTile(ride.at.z))) {
      const back = { x: ride.at.x - Math.sin(ride.heading) * 2, z: ride.at.z - Math.cos(ride.heading) * 2 };
      if (isOpen(toTile(back.x), toTile(back.z))) this.dry.set(back.x, 0, back.z);
    }
    this.hero.set(ride.at.x, ride.at.y, ride.at.z);
    this.heading = ride.heading;
  }

  /** Moves the hero on foot, from the keys or along the tapped path. */
  private walk(dt: number): void {
    const { hero } = this;
    const [right, forward] = this.playing ? [0, 0] : this.wish();
    const way = new Vector2();
    let speed = this.hurry() ? RUN : WALK;
    if (right || forward) {
      this.send(null);
      const { sin, cos } = { sin: Math.sin(this.yaw), cos: Math.cos(this.yaw) };
      way.set(sin * forward - cos * right, cos * forward + sin * right);
      speed *= Math.min(1, way.length());
      way.normalize();
    } else {
      const { target } = this;
      if (target instanceof Ride) {
        if (apart(target.at, hero) < ARM - 0.6) return this.mount(target);
      } else if (target) {
        const p = target.walker.at;
        const goal = this.path.at(-1);
        if (target.burst) this.send(null);
        else if (p.distanceTo(hero) < REACH - 0.7) this.path = [];
        else if (!goal || apart(goal, p) > 1) this.send(p, target);
      }
      while (this.path.length && apart(this.path[0], hero) < 0.35) this.path.shift();
      if (this.path.length) {
        way.set(this.path[0].x - hero.x, this.path[0].z - hero.z).normalize();
        speed = Math.max(speed, 8.5);
      } else if (this.playing) {
        this.heading = turnTo(this.heading, Math.PI, dt * 6);
      }
    }
    if (way.lengthSq() > 0) {
      hero.x += way.x * speed * dt;
      hero.z += way.y * speed * dt;
      this.collide(hero, 0.55, true);
      this.heading = turnTo(this.heading, Math.atan2(way.x, way.y), dt * 12);
      const steps = Math.floor(this.stride / Math.PI);
      this.stride += speed * dt * 1.5;
      this.walked += speed * dt;
      if (Math.floor(this.stride / Math.PI) !== steps) this.feel.tread(false);
    } else {
      this.stride = 0;
    }
    hero.y += (groundHeight(hero) - hero.y) * Math.min(1, dt * 18);
  }

  /** Pushes a point out of the blockers and back onto the board; true if something was in the way. Water stops only what is on the ground. */
  private collide(p: { x: number; y: number; z: number }, radius: number, grounded: boolean): boolean {
    let touched = false;
    for (const b of this.city.near(p)) {
      if (b.height < 0 ? !grounded : p.y >= b.height - 0.3) continue;
      const x = Math.max(b.x0, Math.min(p.x, b.x1));
      const z = Math.max(b.z0, Math.min(p.z, b.z1));
      const dx = p.x - x;
      const dz = p.z - z;
      const distance = Math.hypot(dx, dz);
      if (distance >= radius) continue;
      touched = true;
      if (distance > 0) {
        p.x = x + (dx / distance) * radius;
        p.z = z + (dz / distance) * radius;
        continue;
      }
      // The centre is inside: leave by the nearest side.
      const sides = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z];
      const side = sides.indexOf(Math.min(...sides));
      if (side === 0) p.x = b.x0 - radius;
      if (side === 1) p.x = b.x1 + radius;
      if (side === 2) p.z = b.z0 - radius;
      if (side === 3) p.z = b.z1 + radius;
    }
    p.x = Math.max(radius, Math.min(COLS * TILE - radius, p.x));
    p.z = Math.max(radius, Math.min(DEPTH * TILE - radius, p.z));
    return touched;
  }

  /** Advances the sword and knocks a pawn apart when the blade comes down. */
  private strike(dt: number): void {
    const flat = (rival: Rival): number => apart(rival.walker.at, this.hero);
    const inReach = (rival: Rival, reach: number): boolean => !rival.burst && flat(rival) < reach;
    if (this.ride && Math.abs(this.ride.speed) > 4) {
      // A fast ride needs no sword.
      const hit = this.rivals.filter((rival) => inReach(rival, 1.9) && this.hero.y < 1.8);
      for (const rival of hit) this.capture(rival);
      if (hit.length) return;
    }
    if (!this.swing) {
      // Two enemies on one square always fight.
      const foe = this.rivals.find((rival) => inReach(rival, REACH - 0.6));
      if (!foe) return;
      if (!this.ride) this.heading = Math.atan2(foe.walker.at.x - this.hero.x, foe.walker.at.z - this.hero.z);
      this.draw();
    }
    const before = this.swing;
    this.swing += dt / 0.38;
    if (before < 0.55 && this.swing >= 0.55) {
      for (const rival of this.rivals) {
        if (inReach(rival, REACH)) this.capture(rival);
      }
    }
    if (this.swing < 1) return;
    this.swing = 0;
    // A blow that the player ordered too early comes now.
    if (this.again) this.draw();
    this.again = false;
  }

  /** Moves the camera to the view of the old chess programs: high over the white side. */
  private overBoard(camera: PerspectiveCamera, ease: number): void {
    const goal = new Vector3(BOARD.x, BOARD.floor, BOARD.z + 1.8);
    camera.fov += (50 - camera.fov) * ease;
    // Narrow windows need more distance to show all files, and a steeper view over the houses in the south.
    const distance = Math.max(20, 5.4 + 22 / camera.aspect);
    const pitch = camera.aspect < 1 ? 1.2 : 0.95;
    const spot = new Vector3(goal.x, goal.y + Math.sin(pitch) * distance, goal.z + Math.cos(pitch) * distance);
    camera.position.lerp(spot, ease);
    camera.near = 0.5;
    camera.far = 1700;
    const look = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion).lerp(goal.sub(camera.position).normalize(), ease).normalize();
    camera.lookAt(look.add(camera.position));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.yaw = Math.PI;
    this.pitch = 0.3;
  }

  /** Sends the hero on foot to the nearest free place of a point on the map. */
  goTo(point: Point): void {
    if (!this.playing && !this.ride) this.send(nearestFree(point));
  }

  /** Sends the hero to the square, the ride or the black pawn that a tap ray meets. */
  private tap(from: Vector3, way: Vector3, fov: number): void {
    const toGround = way.y < 0 ? (0.1 - from.y) / way.y : Infinity;
    const reach = Math.min(toGround, 4000);
    const hit = this.city.castRay(from, way, reach);
    this.target = null;
    // A finger covers about a twentieth of the screen, so the target grows with distance.
    const finger = Math.tan((fov * Math.PI) / 360) * 0.1;
    let nearest = Infinity;
    const aimsAt = (p: { x: number; z: number }, height: number, size: number): boolean => {
      const body = new Vector3(p.x, height, p.z).sub(from);
      const along = body.dot(way);
      const miss = body.addScaledVector(way, -along).length();
      if (along < 0 || along > hit + 3 || miss > Math.min(nearest, size + along * finger)) return false;
      nearest = miss;
      return true;
    };
    for (const rival of this.rivals) if (!rival.burst && aimsAt(rival.walker.at, 1.4, 1)) this.target = rival;
    for (const ride of this.rides) if (aimsAt(ride.at, 1, 1)) this.target = ride;
    if (this.target instanceof Ride) this.send(this.target.at, this.target);
    if (this.target || (hit === reach && toGround > 4000)) return;
    const p = { x: from.x + way.x * hit, z: from.z + way.z * hit };
    this.send(nearestFree(p));
  }
}
