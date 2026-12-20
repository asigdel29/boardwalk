// What the player feels: for each hit, jump and landing a sound, a vibration of the phone or the controller, and a short stop, a star or a shake of the picture.
import { Vector3 } from 'three/webgpu';
import type { Place } from './city';
import { Music } from './music';
import { Pad } from './pad';
import { Sound } from './sound';
import { Space } from './space';

/** Wish of the player for less motion: no star and no shake. */
export const CALM = matchMedia('(prefers-reduced-motion: reduce)');

/** Seconds for which the world stops after a hit, and for which the star shows. */
const STOP = 0.08;
const STAR = 0.06;

/** Shortest time in seconds between two stars, so that the picture never flashes more than two times a second. */
const REST = 0.5;

/** What the player hears and feels: sounds, music, the shake of the picture and of the controller, and the star of a hit. */
export class Feel {
  /** The four outputs of the game: single sounds, music, sounds with a place in the city, and the controller. */
  readonly sound = new Sound();
  readonly music = new Music(this.sound);
  readonly space = new Space(this.sound);
  readonly pad = new Pad();
  /** Strength of the shake, from 0 to 1. */
  shake = 0;
  /** Place of the last hit. */
  readonly spot = new Vector3();
  /** Seconds since the last star. */
  private age = REST;
  private stop = 0;

  /** True while the star of a hit shows. */
  get star(): boolean {
    return this.age < STAR;
  }

  /** Takes the time of a frame, and returns the time that the world may use of it. */
  pass(dt: number): number {
    this.age += dt;
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const held = Math.min(this.stop, dt);
    this.stop -= held;
    return dt - held;
  }

  /** Moves the phone or the controller for a time, with a force from 0 to 1. */
  private buzz(milliseconds: number, force: number): void {
    // A browser allows this only after a touch.
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(milliseconds);
    this.pad.rumble(milliseconds * 3, force);
  }

  /** A blade or a wheel meets a body. */
  hit(at: Place): void {
    this.spot.set(at.x, at.y + 1.2, at.z);
    this.stop = STOP;
    if (!CALM.matches) {
      if (this.age > REST) this.age = 0;
      this.shake = Math.max(this.shake, 0.5);
    }
    this.sound.noise(0.22, 0.5, 5000);
    this.sound.tone(190, 45, 0.25, 0.3);
    this.buzz(40, 0.9);
  }

  /** The sword cuts the air. */
  swing(): void {
    this.sound.noise(0.1, 0.1, 14000);
  }

  /** A ride leaves the ground by itself. */
  hop(): void {
    this.sound.tone(150, 420, 0.12, 0.12);
    this.buzz(10, 0.3);
  }

  /** The player finds a lost piece: three rising notes, and more of them for the last one. */
  find(last: boolean): void {
    [523, 659, 784, ...(last ? [1047, 784, 1047, 1319] : [])].forEach((note, i) => this.sound.tone(note, note, 0.14, 0.22, i * 0.09));
    this.buzz(20, 0.4);
  }

  /** The shutter of the camera. */
  click(): void {
    this.sound.noise(0.03, 0.3, 9000);
    this.sound.noise(0.05, 0.2, 5000, 0.09);
  }

  /** A ride comes down with a speed in m/s. */
  land(speed: number): void {
    const force = Math.min(1, speed / 14);
    if (!CALM.matches) this.shake = Math.max(this.shake, force * 0.7);
    this.sound.noise(0.12, force * 0.35, 2500);
    this.sound.tone(90, 40, 0.16, force * 0.35);
    this.buzz(Math.round(force * 35), force);
  }

  /** A foot or a hoof meets the ground. */
  tread(heavy: boolean): void {
    this.sound.noise(heavy ? 0.045 : 0.025, heavy ? 0.14 : 0.05, heavy ? 3500 : 7000);
  }
}
