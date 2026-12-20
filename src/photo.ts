// The free camera of the photo mode, while the city stands still.
import { Vector3 } from 'three/webgpu';
import type { PerspectiveCamera } from 'three/webgpu';
import { clamp } from './city';

/** Smallest and largest angle of view in degrees. */
export const LENS = [12, 95];

/** Largest distance from the player, and the lowest and highest place of the camera, in metres. */
const ROOM = { far: 90, low: 0.4, high: 80 };

/** Speed of the camera in metres a second. */
const PACE = 9;

/** Free camera of the photo mode. It stays near the hero and above the ground. */
export class Photo {
  /** Place of the camera. */
  readonly eye: Vector3;
  /** Angle of view in degrees, from top to bottom. */
  lens: number;

  /** Starts at the place and with the lens of a camera. */
  constructor(camera: PerspectiveCamera, private readonly hero: Vector3) {
    this.eye = camera.position.clone();
    this.lens = clamp(camera.fov, LENS[0], LENS[1]);
  }

  /** Moves the camera for one frame, as ordered to the right, along the view and up from -1 to 1. A long lens moves it more slowly. */
  move([right, forward, up]: number[], yaw: number, pitch: number, dt: number): void {
    const step = PACE * Math.min(1, this.lens / 45) * dt;
    const { eye, hero } = this;
    eye.x += (Math.sin(yaw) * Math.cos(pitch) * forward - Math.cos(yaw) * right) * step;
    eye.z += (Math.cos(yaw) * Math.cos(pitch) * forward + Math.sin(yaw) * right) * step;
    eye.y = clamp(eye.y + (up - Math.sin(pitch) * forward) * step, ROOM.low, ROOM.high);
    const way = eye.clone().sub(hero);
    if (way.length() > ROOM.far) eye.copy(hero).add(way.setLength(ROOM.far));
  }

  /** Makes the angle of view larger or smaller by a factor. */
  zoom(factor: number): void {
    this.lens = clamp(this.lens * factor, LENS[0], LENS[1]);
  }

  /** Puts the camera in its place, looking along two angles: the yaw, and the pitch down. */
  aim(camera: PerspectiveCamera, yaw: number, pitch: number): void {
    camera.fov = this.lens;
    camera.near = 0.2;
    camera.far = 1700;
    camera.position.copy(this.eye);
    camera.lookAt(this.eye.clone().add(new Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))));
  }
}
