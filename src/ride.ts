// Movement of horses and dirt bikes: speed, steering, jumps and landings. It has no graphics, so a test can drive it.
import { groundHeight, jumpHeight } from './city.ts';
import type { Mount, Station } from './city.ts';

/** Orders of the rider: throttle and steering from -1 to 1 (right is positive), and the two special keys. */
export type Reins = { gas: number; steer: number; hop: boolean; boost: boolean };

/** Character of each kind of ride: speeds in m/s, accelerations in m/s², and turning in radians a second. */
const NATURE: Record<Mount, { top: number; boost: number; pull: number; turn: number; hop: number }> = {
  horse: { top: 11, boost: 17, pull: 9, turn: 2.3, hop: 6.4 },
  bike: { top: 21, boost: 24, pull: 12, turn: 2, hop: 4.6 },
};

/** Stronger than real gravity, so that jumps feel quick. */
const GRAVITY = 17;

const BRAKE = 24;

/** Seconds after the ground falls away in which a jump still works, and seconds before the landing in which an order to jump is kept. */
const LATE = 0.12;
const EARLY = 0.15;

/** One horse or bike. */
export class Ride {
  readonly kind: Mount;
  /** Place of the wheels or the hooves. */
  readonly at: { x: number; y: number; z: number };
  heading: number;
  speed = 0;
  /** Vertical speed in m/s. */
  climb = 0;
  /** Sideways lean, positive to the right, and the nose angle, positive upward, in radians. */
  lean = 0;
  nose = 0;
  /** Seconds since the last contact with the ground. */
  air = 0;
  /** True in the step of a jump, and the speed of a landing in m/s in the step of that landing. */
  leapt = false;
  impact = 0;
  /** Seconds since the last order to jump, and true from a jump to the landing. */
  private asked = Infinity;
  private jumped = false;
  /** Metres travelled, for the wheels and the gait. */
  travelled = 0;
  /** Steering of the last step, for the handlebar. */
  steer = 0;

  constructor(station: Station) {
    this.kind = station.kind;
    this.heading = station.heading;
    this.at = { x: station.x, y: groundHeight(station), z: station.z };
  }

  /** Speed in m/s at full throttle. */
  get top(): number {
    return NATURE[this.kind].top;
  }

  /** Moves for one step. The caller keeps the ride out of walls through `collide`, which returns true after a push. */
  step(reins: Reins, dt: number, collide: (p: Ride['at']) => boolean): void {
    const nature = NATURE[this.kind];
    const grounded = this.air === 0;
    const { at } = this;
    this.asked = reins.hop ? 0 : this.asked + dt;
    this.leapt = this.asked <= EARLY && !this.jumped && this.air <= LATE;
    this.impact = 0;
    if (this.leapt) {
      // The climb of a ramp stays, so a jump at the edge goes higher than the ramp alone.
      this.climb = Math.max(0, this.climb) + nature.hop;
      this.air ||= 0.001;
      this.asked = Infinity;
      this.jumped = true;
    }
    if (grounded) {
      const top = reins.boost && this.kind === 'horse' ? nature.boost : nature.top;
      if (reins.gas > 0 && this.speed < top * reins.gas) this.speed = Math.min(top * reins.gas, this.speed + nature.pull * (1.15 - this.speed / nature.boost) * dt);
      else if (reins.gas < 0) this.speed = Math.max(-3, this.speed - BRAKE * -reins.gas * dt);
      else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (this.kind === 'horse' ? 7 : 4) * dt);
    }
    // Steering needs speed, gets stiff at high speed and is weak in the air.
    const grip = Math.min(1, Math.abs(this.speed) / 4) * Math.sign(this.speed) / (1 + Math.abs(this.speed) / 26);
    this.heading -= reins.steer * nature.turn * grip * (grounded ? 1 : 0.25) * dt;
    this.steer += (reins.steer - this.steer) * Math.min(1, dt * 10);
    const tilt = reins.steer * Math.min(1, Math.abs(this.speed) / 12) * (this.kind === 'bike' ? 0.62 : 0.22);
    this.lean += (tilt - this.lean) * Math.min(1, dt * 7);

    const move = this.speed * dt;
    at.x += Math.sin(this.heading) * move;
    at.z += Math.cos(this.heading) * move;
    this.travelled += move;
    if (collide(at) && Math.abs(this.speed) > 2) this.speed *= 1 - Math.min(1, dt * 14);

    const ground = groundHeight(at);
    const behind = { x: at.x - Math.sin(this.heading) * 0.4, z: at.z - Math.cos(this.heading) * 0.4 };
    const slope = (jumpHeight(at) - jumpHeight(behind)) / 0.4;
    if (this.air === 0) {
      const flight = at.y + (this.climb - GRAVITY * dt) * dt;
      if (at.y - ground > 0.35 || (this.climb > 2 && flight > ground + 0.03)) {
        // The ground falls away faster than the ride: it keeps the climb of the ramp.
        this.air = dt;
      } else {
        at.y += (ground - at.y) * Math.min(1, dt * (slope ? 60 : 18));
        // A steep face behind the lip is a drop and not a slope.
        this.climb = Math.max(-3, Math.min(11, slope * this.speed));
      }
    } else {
      this.air += dt;
      this.climb -= GRAVITY * dt;
      at.y += this.climb * dt;
      if (at.y <= ground) {
        at.y = ground;
        this.air = 0;
        this.jumped = false;
        this.impact = -this.climb;
      }
    }
    const raise = this.kind === 'bike' && reins.boost && this.speed > 2 ? 0.6 : 0;
    const flight = Math.atan2(this.climb, Math.max(6, Math.abs(this.speed))) * 0.7;
    const aim = this.air === 0 ? Math.atan(slope * Math.sign(this.speed || 1)) + raise : flight + raise - reins.gas * 0.1;
    this.nose += (aim - this.nose) * Math.min(1, dt * (this.air === 0 ? 12 : 4));
  }

  /** Place where the ride will land if it flies on without steering, or null on the ground. */
  landing(): { x: number; z: number } | null {
    if (this.air === 0) return null;
    let { y } = this.at;
    let { climb } = this;
    const p = { x: this.at.x, z: this.at.z };
    for (let i = 0; i < 90 && y > groundHeight(p); i++) {
      climb -= GRAVITY / 30;
      y += climb / 30;
      p.x += (Math.sin(this.heading) * this.speed) / 30;
      p.z += (Math.cos(this.heading) * this.speed) / 30;
    }
    return p;
  }
}
