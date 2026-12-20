// The eye of the player: the camera behind the hero, over the chessboard, far away for the isometric view, or free in the photo mode.
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { BOARD, clamp, turnTo } from './city';
import type { Point } from './city';
import { CALM } from './feel';
import { Photo } from './photo';
import type { Ride } from './ride';
import type { Walls } from './walls';

/** Angle of view in degrees, and the height of the picture in metres at the distance of the hero, for both views. */
const STREET = { fov: 40, span: 8.6 };
const ISO = { yaw: (-135 * Math.PI) / 180, pitch: Math.PI / 6, fov: 8, span: 78 };

/** Seconds after an order to look around in which the eye does not turn by itself. */
const REST = 1.2;

/** What the eye must know about the player. */
type Player = {
  hero: Vector3; heading: number; ride: Ride | null;
  /** The way that the hero walks by himself. */
  path: Point[];
  playing: boolean; tour: { on: boolean };
  feel: { shake: number };
};

/** The eye of the player: it goes behind the hero, over the chessboard, or free in the photo mode. */
export class Eye {
  readonly camera = new PerspectiveCamera(52, 1, 0.2, 1500);
  /** Angles of the look in radians: around the hero, and down. */
  yaw: number;
  pitch = 0.16;
  /** Isometric view chosen on the page, and the blend from the street view (0) to it (1). */
  iso = false;
  flat = 0;
  /** Free camera of the photo mode; the city then stands still. */
  photo: Photo | null = null;
  /** Time of the last order to look around; less than 0 before the first one. */
  looked = -10;
  private zoom = 1;
  /** Time of the last picture in seconds. */
  private now = 0;

  constructor(private readonly walls: Walls, yaw: number) {
    this.yaw = yaw;
  }

  /** Turns by angles to the right and down. The isometric view has a fixed direction. */
  look(right: number, down: number): void {
    if (!this.photo && this.flat > 0.5) return;
    const [low, high] = this.photo ? [-1.4, 1.4] : [-0.12, 1.2];
    this.yaw -= right;
    this.pitch = clamp(this.pitch + down, low, high);
    this.looked = this.now;
  }

  /** Goes nearer or farther away by a factor. */
  approach(factor: number): void {
    if (this.photo) this.photo.zoom(factor);
    else this.zoom = clamp(this.zoom * factor, 0.6, 2.2);
  }

  /** Starts the photo mode at the place of the camera, or ends it. */
  togglePhoto(who: Player): void {
    if (this.photo) {
      this.photo = null;
      // The camera of the photo can look higher and lower than the one behind the player.
      if (!who.playing) this.look(0, 0);
      return;
    }
    // The isometric camera is far away and has a very long lens, so the photo starts behind the player.
    if (this.flat > 0) {
      this.flat = 0;
      this.camera.fov = STREET.fov;
      this.back(who, STREET.span / (2 * Math.tan((STREET.fov * Math.PI) / 360)), this.yaw, this.pitch);
    }
    const way = this.camera.getWorldDirection(new Vector3());
    this.yaw = Math.atan2(way.x, way.z);
    this.pitch = -Math.asin(way.y);
    this.photo = new Photo(this.camera, who.hero);
  }

  /** Places the camera for a picture at a time, dt seconds after the last one. */
  aim(who: Player, time: number, dt: number): void {
    this.now = time;
    const ease = (speed: number): number => (CALM.matches ? 1 : Math.min(1, dt * speed));
    if (this.photo) this.photo.aim(this.camera, this.yaw, this.pitch);
    else {
      const goal = Number(this.iso && !who.playing);
      this.flat += (goal - this.flat) * ease(5);
      if (Math.abs(this.flat - goal) < 0.001) this.flat = goal;
      if (!goal && time - this.looked > REST) this.chase(who, dt);
      if (who.playing) this.overBoard(ease(3.5));
      else this.follow(who, time);
    }
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** Turns the eye to look over the hero or over a ride that moves. On the tour, it also follows a ride that stands and turns to a sign. */
  private chase({ path, heading, ride, tour }: Player, dt: number): void {
    if (path.length) this.yaw = turnTo(this.yaw, heading, dt * 1.6);
    if (!ride || (Math.abs(ride.speed) < 1 && !tour.on)) return;
    this.yaw = turnTo(this.yaw, ride.heading, dt * 3.4);
    this.pitch += (0.2 - this.pitch) * Math.min(1, dt * 1.5);
  }

  /** Puts the camera behind the player, or far away with a long lens for the isometric view. */
  private follow(who: Player, time: number): void {
    const { camera, flat } = this;
    const { ride, feel } = who;
    const yaw = turnTo(this.yaw, ISO.yaw, flat);
    const pitch = this.pitch + (ISO.pitch - this.pitch) * flat;
    const rush = ride ? Math.min(1, Math.abs(ride.speed) / 20) : 0;
    const base = STREET.fov + rush * 14;
    camera.fov = base * (ISO.fov / base) ** flat;
    // Distance grows as the lens narrows, so the knight keeps his size on the way to the flat view.
    const near = STREET.span * (ride ? 1.05 + rush * 0.25 : 1);
    const span = near * (ISO.span / near) ** flat * this.zoom;
    const distance = span / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.back(who, distance, yaw, pitch);
    camera.near = Math.max(0.2, distance - 420);
    camera.far = distance + 1700;
    const jolt = feel.shake ** 2 * 0.03;
    camera.rotateZ((ride?.lean ?? 0) * -0.12 * (1 - flat));
    camera.rotateX(jolt * Math.sin(time * 71));
    camera.rotateZ(jolt * Math.sin(time * 53));
    if (flat === 1) this.yaw = ISO.yaw;
  }

  /** Puts the camera at a distance behind the player, and in front of the walls there. */
  private back({ hero, ride }: Player, distance: number, yaw: number, pitch: number): void {
    const { camera } = this;
    const way = new Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const head = new Vector3(hero.x, hero.y + (ride?.kind === 'horse' ? 3.6 : 3.1), hero.z);
    const room = this.flat < 0.5 ? Math.max(1.6, this.walls.castRay(head, way, distance + 0.4) - 0.4) : distance;
    camera.position.copy(head).addScaledVector(way, room);
    camera.position.y = Math.max(0.6, camera.position.y);
    camera.lookAt(head);
  }

  /** Moves the camera to the view of the old chess programs: high over the white side. */
  private overBoard(ease: number): void {
    const { camera } = this;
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
    this.yaw = Math.PI;
    this.pitch = 0.3;
  }
}
