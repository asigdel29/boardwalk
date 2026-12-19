// The player: position, rides, sword and camera, with the keys, taps and drags that control them. It draws nothing.
import { Raycaster, Vector2, Vector3 } from 'three/webgpu';
import type { PerspectiveCamera } from 'three/webgpu';
import { StreetWalker, allStreets, streetTiles, turnTo } from './actors';
import { BOARD, COLS, DEPTH, STATIONS, TILE, centre, codeAt, findPath, groundHeight, isFree, isOpen, nearestFree, toTile } from './city';
import type { Mount, Point } from './city';
import type { City } from './cityMesh';
import type { Match } from './match';
import { Link } from './net';
import type { Stance } from './net';
import { Ride } from './ride';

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

/** Number of people on the streets. */
const CITIZENS = 60;

/** Keys that move the knight, as [right, forward]. */
const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

/** A black pawn and the seconds since its capture; 0 while it stands. */
type Rival = { walker: StreetWalker; burst: number };

/** What the page shows around the picture. */
export type Hud = {
  captured: number;
  /** Thing in reach: a ride or the chessboard. */
  near: Mount | 'chess' | null;
  riding: Mount | null;
  /** Direction and distance of the nearest black pawn. */
  hint: string;
  /** Part of the city that is ready, from 0 to 1. */
  ready: number;
  /** Number of players in this world, or 0 without a relay. */
  players: number;
  /** Text about the game of chess, or null when nobody plays. */
  chess: string | null;
  /** True when the game of chess is over. */
  over: boolean;
};

/** Everything that changes from frame to frame and must not cause a React render. */
export class Game {
  readonly hero = new Vector3();
  heading = 0;
  stride = 0;
  swing = 0;
  path: Point[] = [];
  prey: Rival | null = null;
  /** Ride that the hero walks to. */
  wanted: Ride | null = null;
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
  readonly held = new Set<string>();
  /** Touch stick: right and forward, from -1 to 1. */
  readonly stick = { x: 0, y: 0 };
  /** Orders that wait for the next frame. */
  private hop = false;
  readonly citizens = streetTiles(CITIZENS, 2).map((t, i) => new StreetWalker(t, 1.5 + (i % 3) * 0.3, i % 2 ? 2.9 : 3.2));
  rivals: Rival[] = [];
  /** True while the hero plays chess; the board then owns taps and the camera. */
  playing = false;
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
    this.restart();
  }

  /** Puts all black pawns back on the streets within a short ride of the start. */
  restart(): void {
    const home = centre(START.x, START.y);
    const tiles = allStreets().filter(([x, y]) => {
      const p = centre(x, y);
      const far = Math.hypot(p.x - home.x, p.z - home.z);
      return far > 24 && far < 150;
    });
    this.rivals = Array.from({ length: RIVALS }, (_, i) => ({
      walker: new StreetWalker(tiles[Math.floor(((i + 0.5) / RIVALS) * tiles.length)], 1.5, 2.8), burst: 0,
    }));
  }

  /** Advances the player for one frame. */
  step(dt: number): void {
    this.link.send(() => this.stance());
    if (this.playing) {
      this.hop = false;
      for (const rival of this.rivals) if (rival.burst) rival.burst += dt;
      this.walk(dt);
      return;
    }
    if (this.ride) this.drive(this.ride, dt);
    else this.walk(dt);
    this.hop = false;
    this.strike(dt);
  }

  /** State of the page texts. */
  hud(): Hud {
    const { hero } = this;
    let hint = '';
    let nearest = Infinity;
    for (const { walker, burst } of this.rivals) {
      const [dx, dz] = [walker.at.x - hero.x, walker.at.z - hero.z];
      const distance = Math.hypot(dx, dz);
      if (burst || distance >= nearest) continue;
      nearest = distance;
      const way = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
      hint = `Pawn ${Math.round(distance / 5) * 5} m ${way}`;
    }
    return {
      captured: this.rivals.filter((r) => r.burst > 0).length,
      near: this.near(), riding: this.ride?.kind ?? null, hint,
      ready: this.city.ready, players: this.link.live ? this.link.guests.count + 1 : 0,
      chess: this.playing ? this.match.status : null, over: this.playing && this.match.over,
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

  /** Mounts, dismounts, or starts and leaves the game of chess, as the place allows. */
  use(): void {
    if (this.playing) {
      this.playing = false;
      return;
    }
    if (this.ride) {
      this.leaveRide();
      return;
    }
    const near = this.near();
    if (near === 'chess') this.sitDown();
    else if (near) this.mount(this.closest()!);
  }

  /** Swings the sword on foot, or jumps on a ride. */
  strikeOrHop(): void {
    if (this.ride) this.hop = true;
    else if (!this.swing && !this.playing) this.swing = 0.001;
  }

  /** Places the camera behind the player, over the chessboard, or far away with a long lens for the isometric view. */
  aim(camera: PerspectiveCamera, time: number, dt: number): void {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { ride } = this;
    const iso = this.iso && !this.playing;
    this.flat += ((iso ? 1 : 0) - this.flat) * (calm ? 1 : Math.min(1, dt * 5));
    if (Math.abs(this.flat - (iso ? 1 : 0)) < 0.001) this.flat = iso ? 1 : 0;
    const t = this.flat;
    const free = time - this.lastDrag > 1.2;
    if (!iso && free && this.path.length) this.yaw = turnTo(this.yaw, this.heading, dt * 1.6);
    if (!iso && free && ride && Math.abs(ride.speed) > 1) {
      this.yaw = turnTo(this.yaw, ride.heading, dt * 3.4);
      this.pitch += (0.2 - this.pitch) * Math.min(1, dt * 1.5);
    }
    if (this.playing) {
      this.overBoard(camera, calm ? 1 : Math.min(1, dt * 3.5));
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
    const back = new Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const eye = new Vector3(this.hero.x, this.hero.y + (ride?.kind === 'horse' ? 3.6 : 3.1), this.hero.z);
    const room = t < 0.5 ? Math.max(1.6, this.city.castRay(eye, back, distance + 0.4) - 0.4) : distance;
    camera.position.copy(eye).addScaledVector(back, room);
    camera.position.y = Math.max(0.6, camera.position.y);
    camera.near = Math.max(0.2, distance - 420);
    camera.far = distance + 1700;
    camera.up.set(0, 1, 0);
    camera.lookAt(eye);
    if (ride && !iso) camera.rotateZ(-ride.lean * 0.12 * (1 - t));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (iso && t === 1) this.yaw = ISO.yaw;
  }

  /** Connects keys, drags, taps and the wheel; returns the function that disconnects them. */
  listen(canvas: HTMLElement, camera: PerspectiveCamera): () => void {
    const stop = new AbortController();
    const on = { signal: stop.signal };
    let drag: { id: number; x: number; y: number; moved: number } | null = null;

    window.addEventListener('keydown', (e) => {
      // A dialog keeps its keys, and a button keeps those that press it.
      const at = e.target as Element;
      if (e.metaKey || e.ctrlKey || at.closest('dialog, [role=dialog]') || (at.closest('button') && ['Space', 'Enter'].includes(e.code))) return;
      if (!e.repeat && e.code === 'Space') this.strikeOrHop();
      if (!e.repeat && e.code === 'KeyE') this.use();
      this.held.add(e.code);
      if (e.code in KEYS || e.code === 'Space') e.preventDefault();
    }, on);
    window.addEventListener('keyup', (e) => {
      // A Mac does not tell which keys went up while Command was down.
      if (e.key === 'Meta') this.held.clear();
      this.held.delete(e.code);
    }, on);
    // After a click, the keys belong to the game again; the detail is 0 for a button that a key pressed.
    window.addEventListener('click', (e) => {
      if (e.detail) (e.target as Element).closest('button')?.blur();
    }, on);
    window.addEventListener('blur', () => this.held.clear(), on);

    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      if (drag) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
    }, on);
    canvas.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag = { ...drag, x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
      if (drag.moved < 6 || this.flat > 0.5 || this.playing) return;
      this.yaw -= dx * 0.005;
      this.pitch = Math.max(-0.12, Math.min(1.2, this.pitch + dy * 0.004));
      this.lastDrag = performance.now() / 1000;
    }, on);
    canvas.addEventListener('pointercancel', () => { drag = null; }, on);
    canvas.addEventListener('pointerup', (e) => {
      if (drag?.id !== e.pointerId) return;
      const tapped = drag.moved < 6;
      drag = null;
      if (!tapped) return;
      const box = canvas.getBoundingClientRect();
      const ray = new Raycaster();
      const at = new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
      ray.setFromCamera(at, camera);
      if (this.playing) this.match.tap(ray.ray.origin, ray.ray.direction);
      else if (!this.ride) this.tap(ray.ray.origin, ray.ray.direction, camera.fov);
    }, on);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom = Math.max(0.6, Math.min(2.2, this.zoom * Math.exp(e.deltaY * 0.001)));
    }, { ...on, passive: false });
    return () => stop.abort();
  }

  /** Movement orders from the keys and the stick, as right and forward. */
  private wish(): [number, number] {
    let right = this.stick.x;
    let forward = this.stick.y;
    for (const [key, [r, f]] of Object.entries(KEYS)) {
      if (!this.held.has(key)) continue;
      right += r;
      forward += f;
    }
    return [Math.max(-1, Math.min(1, right)), Math.max(-1, Math.min(1, forward))];
  }

  /** True while the run key is down, or the stick is at its end on foot. */
  private hurry(): boolean {
    return this.held.has('ShiftLeft') || this.held.has('ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > 0.95;
  }

  /** Free ride that is nearest to the hero. */
  private closest(): Ride | null {
    let found: Ride | null = null;
    let nearest = Infinity;
    for (const ride of this.rides) {
      const distance = Math.hypot(ride.at.x - this.hero.x, ride.at.z - this.hero.z);
      if (distance >= nearest) continue;
      nearest = distance;
      found = ride;
    }
    return nearest < ARM ? found : null;
  }

  /** Thing that the player can use from here. */
  private near(): Mount | 'chess' | null {
    if (this.ride || this.playing) return null;
    const ride = this.closest();
    if (ride) return ride.kind;
    const reach = BOARD.square * 4 + 3.4;
    return Math.abs(this.hero.x - BOARD.x) < reach && Math.abs(this.hero.z - BOARD.z) < reach ? 'chess' : null;
  }

  /** Takes a place behind the white pieces. */
  private sitDown(): void {
    this.playing = true;
    this.prey = null;
    this.wanted = null;
    this.swing = 0;
    this.path = findPath(this.hero, { x: BOARD.x, z: BOARD.z + BOARD.square * 4 + 1.4 }) ?? [];
  }

  /** Gets on a ride. */
  private mount(ride: Ride): void {
    this.ride = ride;
    this.path = [];
    this.prey = null;
    this.wanted = null;
    this.swing = 0;
    this.yaw = ride.heading;
  }

  /** Gets off on a free side of the ride. */
  private leaveRide(): void {
    const ride = this.ride!;
    if (ride.air) return;
    ride.speed = 0;
    ride.lean = 0;
    ride.nose = 0;
    this.ride = null;
    this.heading = ride.heading;
    this.hero.x = ride.at.x + Math.cos(ride.heading) * 1.3;
    this.hero.z = ride.at.z - Math.sin(ride.heading) * 1.3;
    this.collide(this.hero, 0.55, true);
  }

  /** Advances the ride under the hero. */
  private drive(ride: Ride, dt: number): void {
    const [steer, gas] = this.wish();
    const boost = this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.stick.y > 0.95;
    ride.step({ gas, steer, hop: this.hop, boost: boost && (ride.kind === 'horse' || !this.stick.y) }, dt, (p) => this.collide(p, 0.8, ride.air === 0));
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
      this.path = [];
      this.prey = null;
      this.wanted = null;
      const { sin, cos } = { sin: Math.sin(this.yaw), cos: Math.cos(this.yaw) };
      way.set(sin * forward - cos * right, cos * forward + sin * right);
      speed *= Math.min(1, way.length());
      way.normalize();
    } else {
      if (this.prey) {
        const p = this.prey.walker.at;
        const goal = this.path.at(-1);
        if (this.prey.burst) this.prey = null;
        if (!this.prey || p.distanceTo(hero) < REACH - 0.7) this.path = [];
        else if (!goal || Math.hypot(goal.x - p.x, goal.z - p.z) > 1) this.path = findPath(hero, p) ?? [];
      }
      if (this.wanted && Math.hypot(this.wanted.at.x - hero.x, this.wanted.at.z - hero.z) < ARM - 0.6) {
        this.mount(this.wanted);
        return;
      }
      while (this.path.length && Math.hypot(this.path[0].x - hero.x, this.path[0].z - hero.z) < 0.35) this.path.shift();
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
      this.stride += speed * dt * 1.5;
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
    for (const rival of this.rivals) if (rival.burst) rival.burst += dt;
    const flat = (rival: Rival): number => Math.hypot(rival.walker.at.x - this.hero.x, rival.walker.at.z - this.hero.z);
    const inReach = (rival: Rival, reach: number): boolean => !rival.burst && flat(rival) < reach;
    if (this.ride && Math.abs(this.ride.speed) > 4) {
      // A fast ride needs no sword.
      const hit = this.rivals.filter((rival) => inReach(rival, 1.9) && this.hero.y < 1.8);
      for (const rival of hit) rival.burst = 0.001;
      if (hit.length) return;
    }
    if (!this.swing) {
      // Two enemies on one square always fight.
      const foe = this.rivals.find((rival) => inReach(rival, REACH - 0.6));
      if (!foe) return;
      if (!this.ride) this.heading = Math.atan2(foe.walker.at.x - this.hero.x, foe.walker.at.z - this.hero.z);
      this.swing = 0.001;
    }
    const before = this.swing;
    this.swing += dt / 0.38;
    if (before < 0.55 && this.swing >= 0.55) {
      for (const rival of this.rivals) {
        if (inReach(rival, REACH)) rival.burst = 0.001;
      }
    }
    if (this.swing >= 1) this.swing = 0;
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

  /** Sends the hero to the square, the ride or the black pawn that a tap ray meets. */
  private tap(from: Vector3, way: Vector3, fov: number): void {
    const toGround = way.y < 0 ? (0.1 - from.y) / way.y : Infinity;
    const reach = Math.min(toGround, 4000);
    const hit = this.city.castRay(from, way, reach);
    this.prey = null;
    this.wanted = null;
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
    for (const rival of this.rivals) if (!rival.burst && aimsAt(rival.walker.at, 1.4, 1)) this.prey = rival;
    for (const ride of this.rides) {
      if (!aimsAt(ride.at, 1, 1)) continue;
      this.prey = null;
      this.wanted = ride;
    }
    if (this.wanted) {
      this.path = findPath(this.hero, this.wanted.at) ?? [];
      return;
    }
    if (this.prey || (hit === reach && toGround > 4000)) return;
    const p = { x: from.x + way.x * hit, z: from.z + way.z * hit };
    this.path = findPath(this.hero, hit === reach && isFree(p) ? p : nearestFree(p)) ?? [];
  }
}
