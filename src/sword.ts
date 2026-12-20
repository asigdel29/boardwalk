// The sword of the hero: the blows, and the black pawns that they meet. It has no graphics, so a test can drive it.
import type { Vector3 } from 'three/webgpu';
import { apart } from './city.ts';
import type { Feel } from './feel.ts';
import type { Pawn } from './streets.ts';

/** Length of a blow in metres. */
export const REACH = 2.6;

/** Seconds of one blow, and the part of it after which the blade comes down. */
const BLOW = 0.38;
export const DOWN = 0.55;

/** The sword of the hero: its blows, and the pawn that each one hits. */
export class Sword {
  /** Part of the blow that is done, from 0 to 1; 0 while the sword rests. */
  swing = 0;
  /** True for a blow that the player ordered during the last one. */
  private again = false;

  /** Makes the noise and the star of a blow. */
  private readonly feel: Pick<Feel, 'hit' | 'swing'>;

  /** The feel of the game makes the noise and the star of each blow. */
  constructor(feel: Pick<Feel, 'hit' | 'swing'>) {
    this.feel = feel;
  }

  /** Orders a blow. It starts now, or after the one that is under way. */
  order(): void {
    if (this.swing) this.again = true;
    else this.draw();
  }

  /** Ends all blows. */
  rest(): void {
    this.swing = 0;
    this.again = false;
  }

  /** Starts a blow. */
  private draw(): void {
    this.swing = 0.001;
    this.feel.swing();
  }

  /** Advances the sword of a hero with a speed in m/s, and knocks apart the pawns that it meets. The result is a pawn that comes too near and starts a fight, or null. */
  step(dt: number, hero: Vector3, speed: number, pawns: Pawn[]): Pawn | null {
    const near = (reach: number): Pawn[] => pawns.filter((pawn) => apart(pawn.at, hero) < reach);
    // A fast ride needs no sword, if it is not high in the air.
    const hit = speed > 4 && hero.y < 1.8 ? near(1.9) : [];
    if (hit.length) {
      this.knock(hit);
      return null;
    }
    const foe = this.swing ? null : near(REACH - 0.6)[0] ?? null;
    if (foe) this.draw();
    if (this.swing) this.advance(dt, () => near(REACH));
    return foe;
  }

  /** Advances a blow. The blade meets the pawns when it comes down. */
  private advance(dt: number, met: () => Pawn[]): void {
    const before = this.swing;
    this.swing += dt / BLOW;
    if (before < DOWN && this.swing >= DOWN) this.knock(met());
    if (this.swing < 1) return;
    this.swing = 0;
    if (this.again) this.draw();
    this.again = false;
  }

  /** Knocks pawns apart. */
  private knock(pawns: Pawn[]): void {
    for (const pawn of pawns) {
      pawn.burst = 0.001;
      this.feel.hit(pawn.at);
    }
  }
}
