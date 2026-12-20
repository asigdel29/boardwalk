// Other players: sends the place of the hero to the relay, and gives smooth places of the guests from its snapshots.
// It has no graphics, so a test can drive it. The game works as before when no relay answers.
import { apart, clamp, turnTo } from './city.ts';
import type { Mount } from './city.ts';
import { on } from './flags.ts';

/** Place and pose of a player, as the relay passes it on. Angles are in radians, lengths in metres. */
export type Stance = {
  x: number; y: number; z: number; heading: number;
  mount: Mount | null;
  /** True while the sword swings, and while the ride is in the air. */
  swing: boolean; air: boolean;
  nose: number; lean: number;
};

/** A guest for the picture: the stance at this moment, with the numbers that move limbs and wheels. */
type Guest = Stance & { id: number; speed: number; travelled: number; blow: number };

/** Snapshot of a world: the slot of this player, the tick, and the stance of everybody by slot. */
type Snapshot = { self: number; tick: number; stances: Map<number, Stance> };

/** Bytes of one stance: slot, x, z, y, heading, flags, nose and lean. The relay in api/world.ts writes the slot. */
const SIZE = 10;

/** Milliseconds between two packets of this player, and between two snapshots of the relay. */
const BEAT = 50;

/** Milliseconds between two packets of a player who is alone, so that a lonely player causes almost no traffic. */
const REST = 1000;

/** The picture shows the guests this many milliseconds late, so that there is a snapshot on both sides of the moment. */
const DELAY = 110;

/** Longest time in milliseconds for which a guest moves on without news. */
const GUESS = 250;

/** Distance in metres over which a guest appears at the new place instead of going there. */
const JUMP = 15;

/** Milliseconds before the next try to reach the relay: the first wait, and the longest. */
const RETRY = [2000, 60000];

/** Milliseconds without news after which the connection counts as dead. */
const SILENCE = 5000;

/** Milliseconds after which the page changes to a new connection. The host ends each connection after 300 seconds. */
const LIFE = 280000;

/** Milliseconds after which a player who does nothing leaves the world. The host counts the time of each connection, also of a quiet one. */
const IDLE = 600000;

/** Milliseconds without news after which the numbers of the packets may have gone around, so that any packet is new. */
const FORGET = 3000;

/** The map starts here, so that places a little outside of it are not negative. */
const MARGIN = 20;

/** Rides by the number that a packet has for them. */
const MOUNTS: (Mount | null)[] = [null, 'horse', 'bike'];

/** Writes a stance in centimetres and 256 steps of a turn. */
export function encode(stance: Stance): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(SIZE));
  view.setUint16(1, clamp(Math.round((stance.x + MARGIN) * 100), 0, 65535), true);
  view.setUint16(3, clamp(Math.round((stance.z + MARGIN) * 100), 0, 65535), true);
  view.setUint8(5, clamp(Math.round(stance.y * 20), 0, 255));
  view.setUint8(6, Math.round((stance.heading / (2 * Math.PI)) * 256) & 255);
  view.setUint8(7, MOUNTS.indexOf(stance.mount) | (stance.swing ? 4 : 0) | (stance.air ? 8 : 0));
  view.setInt8(8, clamp(Math.round(stance.nose * 80), -127, 127));
  view.setInt8(9, clamp(Math.round(stance.lean * 80), -127, 127));
  return new Uint8Array(view.buffer);
}

/** Reads a snapshot; null if its length is wrong. Every byte pattern gives a stance inside the limits. */
export function decode(packet: Uint8Array): Snapshot | null {
  if (packet.length < 2 || (packet.length - 2) % SIZE) return null;
  const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
  const stances = new Map<number, Stance>();
  for (let at = 2; at < packet.length; at += SIZE) {
    const flags = view.getUint8(at + 7);
    stances.set(view.getUint8(at), {
      x: view.getUint16(at + 1, true) / 100 - MARGIN,
      z: view.getUint16(at + 3, true) / 100 - MARGIN,
      y: view.getUint8(at + 5) / 20,
      heading: (view.getUint8(at + 6) / 256) * 2 * Math.PI,
      mount: MOUNTS[flags & 3] ?? null,
      swing: (flags & 4) > 0,
      air: (flags & 8) > 0,
      nose: view.getInt8(at + 8) / 80,
      lean: view.getInt8(at + 9) / 80,
    });
  }
  return { self: view.getUint8(0), tick: view.getUint8(1), stances };
}

/** Stance between two others, or a little after the second one when t is more than 1. */
function blend(a: Stance, b: Stance, t: number): Stance {
  if (a.mount !== b.mount || apart(a, b) > JUMP) return b;
  const mix = (from: number, to: number, amount = t): number => from + (to - from) * amount;
  const inside = Math.min(1, t);
  return {
    ...b, x: mix(a.x, b.x), z: mix(a.z, b.z), y: Math.max(0, mix(a.y, b.y, inside)),
    heading: turnTo(a.heading, b.heading, inside), nose: mix(a.nose, b.nose, inside), lean: mix(a.lean, b.lean, inside),
  };
}

/** Guest at the next moment, dt seconds after the last one: a stance, with the speed and the blow that follow from the change. */
function advance(id: number, now: Stance, was: Guest | undefined, dt: number): Guest {
  if (!was) return { ...now, id, speed: 0, travelled: 0, blow: 0 };
  const step = apart(was, now);
  // A blow of the sword goes on to its end, also when the news about it is short.
  const blow = was.blow || now.swing ? was.blow + dt / 0.42 : 0;
  return {
    ...now, id, blow: blow >= 1 ? 0 : blow,
    speed: dt && step < JUMP ? was.speed + (step / dt - was.speed) * Math.min(1, dt * 12) : 0,
    travelled: was.travelled + (step < JUMP ? step : 0),
  };
}

/** The guests of one world, as the snapshots tell. */
export class Guests {
  /** Last snapshots with their numbers, which count on when the tick goes around. */
  private news: { beat: number; snapshot: Snapshot }[] = [];
  /** Time of the last snapshot, and the time of beat 0 by the clock of the page. */
  private heard = 0;
  private start = 0;
  private readonly shown = new Map<number, Guest>();

  /** Guests in the last picture. */
  get seen(): Guest[] {
    return [...this.shown.values()];
  }

  /** Takes a packet that arrived at a time in milliseconds; late and broken packets change nothing. */
  take(packet: Uint8Array, time: number): void {
    const snapshot = decode(packet);
    if (!snapshot) return;
    if (time - this.heard > FORGET) this.news = [];
    const last = this.news.at(-1);
    const ahead = last ? (snapshot.tick - last.snapshot.tick) & 255 : 1;
    if (ahead === 0 || ahead > 127) return;
    const beat = last ? last.beat + ahead : 0;
    // The network delays each packet by another time. The fastest packets tell the true time of a beat, and the others move it a little.
    const start = time - beat * BEAT;
    this.start = last ? Math.min(start, this.start + (start - this.start) * 0.05) : start;
    this.heard = time;
    this.news.push({ beat, snapshot });
    if (this.news.length > 12) this.news.shift();
  }

  /** Forgets everybody. */
  clear(): void {
    this.news = [];
    this.shown.clear();
  }

  /** Guests at a time in milliseconds, dt seconds after the last call. */
  at(time: number, dt: number): Guest[] {
    const moment = (time - DELAY - this.start) / BEAT;
    const next = this.news.findIndex((n) => n.beat >= moment);
    const to = next < 0 ? this.news.length - 1 : next;
    const [a, b] = [this.news[Math.max(0, to - 1)], this.news[to]];
    if (!b) return [];
    const span = b.beat - a.beat;
    const t = span ? Math.max(0, Math.min(moment, b.beat + GUESS / BEAT) - a.beat) / span : 1;
    for (const id of this.shown.keys()) if (!b.snapshot.stances.has(id)) this.shown.delete(id);
    for (const [id, stance] of b.snapshot.stances) {
      if (id === b.snapshot.self) continue;
      const now = blend(a.snapshot.stances.get(id) ?? stance, stance, t);
      this.shown.set(id, advance(id, now, this.shown.get(id), dt));
    }
    return this.seen;
  }
}

/** Connection with the relay, which comes back by itself after a loss. */
export class Link {
  /** The other players. */
  readonly guests = new Guests();
  /** Random number of this page, by which the relay knows it again on a new connection. No other guest sees it. */
  private readonly name = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  /** The connection that gives news, and the function that ends it. */
  private socket: WebSocket | null = null;
  private end = (): void => {};
  /** Time of the last packet, the packet, and the time of the last one that was different. */
  private sent = -REST;
  private packet = new Uint8Array(SIZE);
  private moved = 0;
  /** Milliseconds before the next try. */
  private wait = RETRY[0];
  /** Time for the next new connection. */
  private next = 0;

  /** True while snapshots arrive. */
  get live(): boolean {
    return this.socket !== null;
  }

  /**
   * Sends the stance of this player, if the time for the next packet has come, and connects when it is time for a new connection.
   * A player who does nothing for a long time leaves, and comes back with the next move.
   * Only a page that draws calls this. A page that is hidden or broken thus takes no place in a world.
   */
  send(stance: () => Stance): void {
    if (!on('players')) return;
    const now = performance.now();
    if (now - this.sent < (this.guests.seen.length ? BEAT : REST) - 4) return;
    this.sent = now;
    const packet = encode(stance());
    if (packet.some((byte, i) => byte !== this.packet[i])) this.moved = now;
    this.packet = packet;
    if (now - this.moved > IDLE) {
      if (this.socket) this.end();
      return;
    }
    if (now >= this.next) this.connect();
    // A stance that cannot leave now has no value later.
    if (this.socket && !this.socket.bufferedAmount) this.socket.send(packet);
  }

  /** Opens a new connection. It takes the place of the old one with its first snapshot, so the other players see no gap. */
  private connect(): void {
    this.next = Infinity;
    const socket = new WebSocket(`${location.origin.replace('http', 'ws')}/api/world?guest=${this.name}`);
    socket.binaryType = 'arraybuffer';
    const end = (): void => {
      clearTimeout(quiet);
      socket.onmessage = socket.onclose = null;
      socket.close();
      if (this.socket === socket) {
        this.socket = null;
        this.guests.clear();
        this.wait = RETRY[0];
        // A new connection is opening already. If it fails, it plans the next try.
        if (this.next === Infinity) return;
      }
      this.next = performance.now() + this.wait;
      this.wait = Math.min(RETRY[1], this.wait * 2);
    };
    // Some networks drop packets without a word, and a relay can stop without one. Neither must hold the player for ever.
    let quiet = setTimeout(end, SILENCE);
    socket.onclose = end;
    socket.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
      const now = performance.now();
      clearTimeout(quiet);
      quiet = setTimeout(end, SILENCE);
      if (this.socket !== socket) {
        this.socket = socket;
        this.end();
        this.end = end;
        this.next = now + LIFE;
        this.wait = RETRY[0];
        this.sent = now - REST;
      }
      this.guests.take(new Uint8Array(data), now);
    };
  }
}
