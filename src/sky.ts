// The sky as numbers: the hour, the sun and the moon, and the weather. It has no graphics, so a test can drive it.

/** Direction as [x, y, z]: +x is east, +y is up and +z is south. */
type Way = readonly [number, number, number];

/** Hour at which each visit starts. The sun then stands at MORNING, and the picture is the one that the art was made for. */
export const START_HOUR = 10.43;

/** Seconds of the player for one hour of the city. */
const HOUR = 30;

/** Direction to the sun at the start of a visit, and the axis of the sky for a city at 41 degrees north. */
const MORNING: Way = [0.3989, 0.7535, 0.523];
const POLE: Way = [0, 0.6561, -0.7547];

/** Things in the air, from 0 to 1. */
type Air = { rain: number; snow: number; fog: number; cloud: number; wind: number };

/** The air that each kind of weather leads to. */
const KINDS = {
  clear: { rain: 0, snow: 0, fog: 0, cloud: 0, wind: 0.12 },
  rain: { rain: 0.6, snow: 0, fog: 0.12, cloud: 0.8, wind: 0.4 },
  storm: { rain: 1, snow: 0, fog: 0.2, cloud: 1, wind: 1 },
  snow: { rain: 0, snow: 1, fog: 0.25, cloud: 0.8, wind: 0.2 },
  fog: { rain: 0, snow: 0, fog: 1, cloud: 0.5, wind: 0 },
} satisfies Record<string, Air>;

/** Name of a kind of weather. */
export type Weather = keyof typeof KINDS;

/** Every kind of weather, in the order of the menu. */
export const WEATHERS = Object.keys(KINDS) as Weather[];

/** Seconds of clear sky at the start of a visit, and the shortest time of each weather after it; the longest time is double. */
const FIRST = 150;
const SPELL = 60;

/** Seconds in which the air changes, and parts of the water and of the snow on the ground that come or go in a second. */
const CHANGE = 6;
const FALL = 0.07;
const DRY = 0.015;

/** Shortest time in seconds between two flashes of lightning, and the length of one flash. */
const CALM_TIME = 7;
const FLASH = 0.14;

/** Light on the city. A strength of 1 is that of the first morning. */
export type Light = {
  /** Direction to the sun, or to the moon when the sun is down. */
  way: Way;
  /** Strength of the sun or the moon, of the light from the sky, and of the light that the ground sends back. */
  beam: number;
  above: number;
  below: number;
  /** Part of the lamps that burn, from 0 to 1. */
  lamps: number;
};

/** Smooth step from 0 to 1 between two numbers. */
export function ease(from: number, to: number, n: number): number {
  const t = Math.max(0, Math.min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Turns a direction around an axis. */
function turn([x, y, z]: Way, [a, b, c]: Way, angle: number): Way {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const along = (x * a + y * b + z * c) * (1 - cos);
  return [x * cos + (b * z - c * y) * sin + a * along, y * cos + (c * x - a * z) * sin + b * along, z * cos + (a * y - b * x) * sin + c * along];
}

/** Direction to the sun at an hour of the day. */
export const sunAt = (hour: number): Way => turn(MORNING, POLE, ((START_HOUR - hour) * Math.PI) / 12);

/** The sky over the city of one player. */
export class Sky {
  /** Hour of the day, from 0 to 24. */
  hour = START_HOUR;
  /** True while the clock runs. */
  runs = true;
  /** Weather at this moment, which goes slowly from one kind to the next. */
  readonly air: Air = { ...KINDS.clear };
  /** Water and snow that lie on the ground, from 0 to 1. */
  wet = 0;
  cover = 0;
  /** Hears of each flash of lightning, with its distance in metres. */
  onFlash: (distance: number) => void = () => {};
  /** Weather that the city has chosen. */
  private now: Weather = 'clear';
  /** Weather that the player wants, or null for the weather of the city. */
  private wish: Weather | null = null;
  /** Seconds until the city chooses again. */
  private left = FIRST;
  /** Seconds since the last flash. */
  private dark = 0;

  /** Source of the random numbers. */
  private readonly random: () => number;

  /** The random numbers come from outside, so that a test can choose them. */
  constructor(random = Math.random) {
    this.random = random;
  }

  /** Kind of weather at this moment. */
  get weather(): Weather {
    return this.wish ?? this.now;
  }

  /** True while the lamps are lit. */
  get night(): boolean {
    return this.light().lamps > 0.5;
  }

  /** Weather that the player chose, or null. */
  get choice(): Weather | null {
    return this.wish;
  }

  /** True while lightning lights the city. */
  get flash(): boolean {
    return this.weather === 'storm' && this.dark < FLASH;
  }

  /** Lets the player choose the weather; null gives it back to the city. The change is complete at once if the player asks for that. */
  choose(weather: Weather | null, atOnce = false): void {
    this.wish = weather;
    if (!atOnce) return;
    Object.assign(this.air, KINDS[this.weather]);
    this.wet = this.air.rain > 0 ? 1 : 0;
    this.cover = this.air.snow;
  }

  /** Moves the sky by a number of seconds. Without `changes`, the weather is always clear. */
  step(dt: number, changes = true): void {
    if (!changes) [this.now, this.wish, this.left] = ['clear', null, FIRST];
    if (this.runs) this.hour = (this.hour + dt / HOUR) % 24;
    this.left -= dt;
    if (this.left < 0) this.change();
    const goal = KINDS[this.weather];
    for (const key of Object.keys(goal) as (keyof Air)[]) {
      const gap = goal[key] - this.air[key];
      this.air[key] += Math.sign(gap) * Math.min(Math.abs(gap), dt / CHANGE);
    }
    const settle = (lies: number, falls: number, melts: number): number => Math.max(0, Math.min(1, lies + (falls > 0.1 ? falls * FALL : -melts) * dt));
    this.wet = settle(this.wet, this.air.rain, DRY);
    this.cover = settle(this.cover, this.air.snow, DRY + this.air.rain * FALL);
    this.dark += dt;
    if (this.weather === 'storm' && this.dark > CALM_TIME && this.random() < dt / 4) {
      this.dark = 0;
      this.onFlash(300 + this.random() * 900);
    }
  }

  /** The light of this moment. */
  light(): Light {
    const sun = sunAt(this.hour);
    const { cloud, fog } = this.air;
    const veil = Math.max(cloud * 0.95, fog * 0.8);
    // The sun and the full moon are opposite, and each is weak near the horizon, so that nobody sees the exchange.
    const day = ease(-0.12, 0.3, sun[1]);
    const beam = sun[1] > 0 ? ease(0, 0.3, sun[1]) : 0.26 * ease(0, 0.2, -sun[1]);
    const sky = 0.13 + day * 0.87;
    return {
      way: sun[1] > 0 ? sun : [-sun[0], -sun[1], -sun[2]],
      beam: beam * (1 - veil),
      above: sky * (1 + veil * 0.45),
      below: sky * (1 + veil * 0.1),
      lamps: Math.max(1 - ease(-0.1, 0.14, sun[1]), this.weather === 'storm' ? 0.4 * cloud : 0),
    };
  }

  /** Changes to the next weather; after bad weather the sky is always clear. */
  private change(): void {
    const bad = WEATHERS.filter((kind) => kind !== 'clear');
    this.now = this.now === 'clear' ? bad[Math.floor(this.random() * bad.length)] : 'clear';
    this.left = SPELL * (1 + this.random());
  }
}
