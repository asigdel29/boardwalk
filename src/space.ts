// The ears of the player: each thing in the city sounds from its place, behind walls it is dull, and the streets answer with an echo.
import { SIDES, clamp } from './city.ts';
import type { Place } from './city.ts';
import type { Sky } from './sky';
import type { Sound } from './sound';
import type { Walls } from './walls';

/**
 * How each kind of thing sounds. A motor hums with a pitch that grows with the speed. The others make a short noise after each
 * number of metres.
 */
const KINDS = {
  car: { pitch: 38, rise: 4, loud: 0.1 },
  bike: { pitch: 34, rise: 5, loud: 0.16 },
  feet: { every: 0.85, seconds: 0.025, rate: 7000, loud: 0.16 },
  hoofs: { every: 1.3, seconds: 0.045, rate: 3500, loud: 0.3 },
  train: { every: 1.5, seconds: 0.17, rate: 2200, loud: 0.6 },
} satisfies Record<string, { pitch: number; rise: number; loud: number } | { every: number; seconds: number; rate: number; loud: number }>;

/** Thing that can make a sound. The key is always the same for the same thing. */
export type Thing = { key: string; kind: keyof typeof KINDS; at: Place };

/** Largest number of things that sound at the same time, and the largest distance of one in metres. */
const VOICES = 8;
const REACH = 70;

/** Speed of sound in m/s. */
const SOUND_SPEED = 343;

/** Highest frequency that comes through the air, and through a wall. */
const CLEAR = 16000;
const DULL = 420;

/** Place of a thing as the ears have it: to the right, up and back, for a player who looks along an angle. */
export function around(ear: Place, yaw: number, at: Place): [right: number, up: number, back: number] {
  const [x, z] = [at.x - ear.x, at.z - ear.z];
  return [z * Math.sin(yaw) - x * Math.cos(yaw), at.y - ear.y, -x * Math.sin(yaw) - z * Math.cos(yaw)];
}

/** Factor of the pitch of a thing whose distance grows by a speed in m/s: below 1 when it goes away. */
export const shift = (away: number): number => SOUND_SPEED / (SOUND_SPEED + clamp(away, -60, 60));

/** The nearest things in reach, with their distances, the nearest one first. */
export function nearest(things: Thing[], ear: Place): { thing: Thing; far: number }[] {
  return things
    .map((thing) => ({ thing, far: Math.hypot(...around(ear, 0, thing.at)) }))
    .filter(({ far }) => far < REACH)
    .sort((a, b) => a.far - b.far)
    .slice(0, VOICES);
}

/** The sound of one thing on its way to the ears. */
class Voice {
  /** Its sounds go in here: through the wall, and then to a place around the head. */
  readonly wall: BiquadFilterNode;
  /** Place around the head, and the sound of a motor that runs all the time. */
  private readonly place: PannerNode;
  private readonly motor: OscillatorNode | null = null;
  /** Place and distance a moment ago, and the metres since the last noise. */
  private last: Place;
  private far: number;
  private walked = 0;
  private readonly sound: Sound;

  constructor(sound: Sound, context: AudioContext, out: AudioNode, { kind, at }: Thing, far: number) {
    this.sound = sound;
    this.last = { ...at };
    this.far = far;
    this.wall = new BiquadFilterNode(context, { type: 'lowpass', frequency: DULL });
    // The full model of the head costs too much on a phone.
    this.place = new PannerNode(context, { panningModel: matchMedia('(pointer: coarse)').matches ? 'equalpower' : 'HRTF', refDistance: 5, rolloffFactor: 1.4 });
    this.wall.connect(this.place).connect(out);
    const way = KINDS[kind];
    if (!('pitch' in way)) return;
    this.motor = new OscillatorNode(context, { type: 'square', frequency: way.pitch });
    this.motor.connect(new GainNode(context, { gain: way.loud })).connect(this.wall);
    this.motor.start();
  }

  /** Moves the sound to the place of its thing. */
  step({ kind, at }: Thing, far: number, [x, y, z]: [number, number, number], open: boolean, dt: number): void {
    const now = this.wall.context.currentTime;
    this.place.positionX.setTargetAtTime(x, now, 0.03);
    this.place.positionY.setTargetAtTime(y, now, 0.03);
    this.place.positionZ.setTargetAtTime(z, now, 0.03);
    this.wall.frequency.setTargetAtTime(open ? CLEAR : DULL, now, 0.08);
    const moved = Math.hypot(at.x - this.last.x, at.z - this.last.z);
    const way = KINDS[kind];
    if ('pitch' in way) {
      const pitch = (way.pitch + (moved / dt) * way.rise) * shift((far - this.far) / dt);
      this.motor!.frequency.setTargetAtTime(Math.min(400, pitch), now, 0.1);
    } else {
      this.walked += moved;
      if (this.walked > way.every) {
        this.walked %= way.every;
        this.sound.noise(way.seconds, way.loud, way.rate, 0, this.wall);
      }
    }
    this.last = { ...at };
    this.far = far;
  }

  /** Ends the sound. */
  end(): void {
    this.motor?.stop();
    this.place.disconnect();
  }
}

/** Sounds that have a place: they come from their side, get weaker with distance and become dull behind walls. */
export class Space {
  /** Sounds of the things near the player, by the key of the thing. */
  private readonly voices = new Map<string, Voice>();
  /** Loudness of the rain, of the wind and of the echo. */
  private air: { rain: GainNode; wind: GainNode; echo: GainNode } | null = null;
  /** Seconds to the next bird or cricket, and to the next sign of a lost piece. */
  private call = 4;
  private sign = 2;
  private readonly sound: Sound;

  constructor(sound: Sound) {
    this.sound = sound;
  }

  /** Hears the city for a moment of dt seconds. `lost` has the places of the lost pieces. */
  step(dt: number, ear: Place, yaw: number, things: Thing[], lost: Place[], sky: Sky, walls: Pick<Walls, 'castRay'>): void {
    const { context, out } = this.sound;
    if (!context || !out) return;
    this.air ??= this.breathe(context, out);
    const now = context.currentTime;
    this.air.rain.gain.setTargetAtTime(sky.air.rain * 0.06, now, 0.3);
    this.air.wind.gain.setTargetAtTime(sky.air.wind * (0.1 + 0.05 * Math.sin(now * 0.7) + 0.03 * Math.sin(now * 1.9)), now, 0.3);

    const near = nearest(things, ear);
    const keys = new Set(near.map(({ thing }) => thing.key));
    for (const [key, voice] of this.voices) {
      if (keys.has(key)) continue;
      voice.end();
      this.voices.delete(key);
    }
    for (const { thing, far } of near) {
      const voice = this.voices.get(thing.key) ?? new Voice(this.sound, context, out, thing, far);
      this.voices.set(thing.key, voice);
      const way = { x: (thing.at.x - ear.x) / (far || 1), y: 0, z: (thing.at.z - ear.z) / (far || 1) };
      voice.step(thing, far, around(ear, yaw, thing.at), walls.castRay(ear, way, far) > far - 1, dt);
    }
    // Walls on all sides make a strong echo, and an open place makes none.
    const sides = SIDES.map(([x, z]) => 1 - walls.castRay(ear, { x, y: 0, z }, 16) / 16);
    this.air.echo.gain.setTargetAtTime(sides.reduce((sum, n) => sum + n, 0) * 0.16, now, 0.4);
    this.callOut(dt, ear, yaw, lost, sky);
  }

  /** Lets the thunder of a flash come, as late as its distance in metres asks for. */
  thunder(distance: number): void {
    const loud = 0.5 - distance / 4000;
    for (const [seconds, rate, wait] of [[0.5, 900, 0], [1.6, 420, 0.15], [2.6, 260, 0.6]]) {
      this.sound.noise(seconds, loud, rate, distance / SOUND_SPEED + wait);
    }
  }

  /** Makes the small sounds of the moment: birds by day, crickets at night, and a lost piece that is near. */
  private callOut(dt: number, ear: Place, yaw: number, lost: Place[], sky: Sky): void {
    this.call -= dt;
    this.sign -= dt;
    if (this.call < 0 && sky.air.rain + sky.air.snow < 0.1) {
      const { night } = sky;
      this.call = night ? 1.2 + Math.random() * 2 : 3 + Math.random() * 6;
      const angle = Math.random() * Math.PI * 2;
      const out = this.at([Math.sin(angle) * 14, night ? -1 : 7, Math.cos(angle) * 14]);
      const high = 2400 + Math.random() * 900;
      for (let i = 0; i < 3; i++) {
        if (night) this.sound.tone(4300, 4300, 0.035, 0.05, i * 0.06, out);
        else this.sound.tone(high, high * (1 + Math.random() * 0.5), 0.07, 0.08, i * 0.12, out);
      }
    }
    if (this.sign > 0) return;
    this.sign = 2.6;
    const [piece] = nearest(lost.map((at): Thing => ({ key: '', kind: 'feet', at })), ear);
    if (!piece || piece.far > 45) return;
    const out = this.at(around(ear, yaw, piece.thing.at));
    this.sound.tone(1047, 1047, 0.12, 0.14, 0, out);
    this.sound.tone(1568, 1568, 0.2, 0.14, 0.12, out);
  }

  /** Output at a place around the head, for a short sound. It goes away with the last sound that uses it. */
  private at([positionX, positionY, positionZ]: [number, number, number]): AudioNode {
    const place = new PannerNode(this.sound.context!, { positionX, positionY, positionZ, refDistance: 5, rolloffFactor: 1.4 });
    place.connect(this.sound.out!);
    return place;
  }

  /** Starts the sounds that are always there and mostly silent: rain, wind, and the echo of everything. */
  private breathe(context: AudioContext, out: AudioNode): { rain: GainNode; wind: GainNode; echo: GainNode } {
    const hiss = new AudioBufferSourceNode(context, { buffer: this.sound.hiss(2.7, 12000), loop: true });
    const [rain, wind, echo] = [0, 0, 0].map((gain) => new GainNode(context, { gain }));
    hiss.connect(new BiquadFilterNode(context, { type: 'highpass', frequency: 1800 })).connect(rain).connect(out);
    hiss.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: 320, Q: 0.8 })).connect(wind).connect(out);
    hiss.start();
    // The answer of a street to one click: noise that falls to nothing.
    const answer = this.sound.hiss(0.8, 9000);
    const samples = answer.getChannelData(0);
    samples.forEach((sample, i) => { samples[i] = sample * (1 - i / samples.length) ** 4; });
    out.connect(echo).connect(new ConvolverNode(context, { buffer: answer })).connect(context.destination);
    return { rain, wind, echo };
  }
}
