// Movement of horses and dirt bikes: speed, steering, jumps and landings. It has no graphics, so a test can drive it.
import { clamp, groundHeight, jumpHeight } from './city.ts';
import type { Mount, Place, Point, Station } from './city.ts';

/** Orders of the rider: throttle and steering from -1 to 1 (right is positive), and the two special keys. */
export type Reins = { gas: number; steer: number; hop: boolean; boost: boolean };

/**
 * Character of each kind of ride: top speed, top speed with the run key, and the speed at which the pull ends, in m/s; pull and
 * slowing in m/s²; turning in radians a second; lean of a curve and raised nose in radians; and the upward speed of a jump in m/s.
 */
const NATURE: Record<Mount, { top: number; fast: number; limit: number; pull: number; slow: number; turn: number; tilt: number; wheelie: number; hop: number }> = {
  horse: { top: 11, fast: 17, limit: 17, pull: 9, slow: 7, turn: 2.3, tilt: 0.22, wheelie: 0, hop: 6.4 },
  bike: { top: 21, fast: 21, limit: 24, pull: 12, slow: 4, turn: 2, tilt: 0.62, wheelie: 0.6, hop: 4.6 },
};

/** Stronger than real gravity, so that jumps feel quick. */
const GRAVITY = 17;

/** Loss of speed with the brake, in metres a second for each second. */
const BRAKE = 24;

/** Seconds after the ground falls away in which a jump still works, and seconds before the landing in which an order to jump is kept. */
const LATE = 0.12;
const EARLY = 0.15;

/** One horse or bike. */
export class Ride {
  /** Horse or bike. */
  readonly kind: Mount;
  /** Place of the wheels or the hooves. */
  readonly at: Place;
  /** Direction of the nose in radians, and the speed in metres a second; backwards is less than 0. */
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
    const { at } = this;
    this.impact = 0;
    if (this.air === 0) this.drive(reins, dt);
    this.turn(reins.steer, dt);
    this.leap(reins.hop, dt);

    const move = this.speed * dt;
    at.x += Math.sin(this.heading) * move;
    at.z += Math.cos(this.heading) * move;
    this.travelled += move;
    if (collide(at) && Math.abs(this.speed) > 2) this.speed *= 1 - Math.min(1, dt * 14);

    const behind = { x: at.x - Math.sin(this.heading) * 0.4, z: at.z - Math.cos(this.heading) * 0.4 };
    const slope = (jumpHeight(at) - jumpHeight(behind)) / 0.4;
    if (this.air === 0) this.roll(slope, dt);
    else this.fly(dt);
    this.pitch(reins, slope, dt);
  }

  /** Changes the speed on the ground. */
  private drive({ gas, boost }: Reins, dt: number): void {
    const { top, fast, limit, pull, slow } = NATURE[this.kind];
    const goal = (boost ? fast : top) * gas;
    if (gas > 0 && this.speed < goal) this.speed = Math.min(goal, this.speed + pull * (1.15 - this.speed / limit) * dt);
    else if (gas < 0) this.speed = Math.max(-3, this.speed - BRAKE * -gas * dt);
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), slow * dt);
  }

  /** Steers and leans. Steering needs speed, gets stiff at high speed and is weak in the air. */
  private turn(steer: number, dt: number): void {
    const { turn, tilt } = NATURE[this.kind];
    const pace = Math.abs(this.speed);
    const grip = Math.min(1, pace / 4) * Math.sign(this.speed) / (1 + pace / 26);
    this.heading -= steer * turn * grip * (this.air === 0 ? 1 : 0.25) * dt;
    this.steer += (steer - this.steer) * Math.min(1, dt * 10);
    this.lean += (steer * Math.min(1, pace / 12) * tilt - this.lean) * Math.min(1, dt * 7);
  }

  /** Jumps, if there is an order and the ground is near. */
  private leap(order: boolean, dt: number): void {
    this.asked = order ? 0 : this.asked + dt;
    this.leapt = this.asked <= EARLY && !this.jumped && this.air <= LATE;
    if (!this.leapt) return;
    // The climb of a ramp stays, so a jump at the edge goes higher than the ramp alone.
    this.climb = Math.max(0, this.climb) + NATURE[this.kind].hop;
    this.air ||= 0.001;
    this.asked = Infinity;
    this.jumped = true;
  }

  /** Follows the ground, or leaves it where it falls away. */
  private roll(slope: number, dt: number): void {
    const { at } = this;
    const ground = groundHeight(at);
    const flight = at.y + (this.climb - GRAVITY * dt) * dt;
    if (at.y - ground > 0.35 || (this.climb > 2 && flight > ground + 0.03)) {
      // The ground falls away faster than the ride: it keeps the climb of the ramp.
      this.air = dt;
      return;
    }
    at.y += (ground - at.y) * Math.min(1, dt * (slope ? 60 : 18));
    // A steep face behind the lip is a drop and not a slope.
    this.climb = clamp(slope * this.speed, -3, 11);
  }

  /** Falls, and lands on the ground. */
  private fly(dt: number): void {
    const { at } = this;
    this.air += dt;
    this.climb -= GRAVITY * dt;
    at.y += this.climb * dt;
    const ground = groundHeight(at);
    if (at.y > ground) return;
    at.y = ground;
    this.air = 0;
    this.jumped = false;
    this.impact = -this.climb;
  }

  /** Brings the nose to the slope on the ground, and to the way of the flight in the air. */
  private pitch({ gas, boost }: Reins, slope: number, dt: number): void {
    const raise = boost && this.speed > 2 ? NATURE[this.kind].wheelie : 0;
    const grounded = this.air === 0;
    const aim = grounded ? Math.atan(slope * Math.sign(this.speed || 1)) : Math.atan2(this.climb, Math.max(6, Math.abs(this.speed))) * 0.7 - gas * 0.1;
    this.nose += (aim + raise - this.nose) * Math.min(1, dt * (grounded ? 12 : 4));
  }

  /** Place where the ride will land if it flies on without steering. */
  landing(): Point {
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
