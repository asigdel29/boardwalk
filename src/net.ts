// Other players: sends the place of the hero to the relay, and gives smooth places of the guests from its snapshots.
// It has no graphics, so a test can drive it. The game works as before when no relay answers.
import { apart, turnTo } from './city.ts';
import type { Mount } from './city.ts';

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
export type Snapshot = { self: number; tick: number; stances: Map<number, Stance> };

/** Addresses of the relays with a space between them, for example one for each continent. Only a page in development looks for one on this computer. */
const RELAYS: string[] = (import.meta.env?.VITE_RELAY ?? (import.meta.env?.DEV ? 'https://127.0.0.1:4433' : '')).split(' ').filter(Boolean);

/** Bytes of one stance: sequence number or slot, x, z, y, heading, flags, nose and lean. server/world.go has the same size. */
const SIZE = 10;

/** Milliseconds between two packets of this player, and between two snapshots of the relay. */
const BEAT = 50;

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

/** Milliseconds without news after which the numbers of the packets may have gone around, so that any packet is new. */
const FORGET = 3000;

/** The map starts here, so that places a little outside of it are not negative. */
const MARGIN = 20;

const MOUNTS: (Mount | null)[] = [null, 'horse', 'bike'];

/** Nearest whole number from low to high. */
const clamp = (n: number, low: number, high: number): number => Math.max(low, Math.min(high, Math.round(n)));

/** Writes a stance in centimetres and 256 steps of a turn. */
export function encode(stance: Stance, sequence: number): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(SIZE));
  view.setUint8(0, sequence & 255);
  view.setUint16(1, clamp((stance.x + MARGIN) * 100, 0, 65535), true);
  view.setUint16(3, clamp((stance.z + MARGIN) * 100, 0, 65535), true);
  view.setUint8(5, clamp(stance.y * 20, 0, 255));
  view.setUint8(6, Math.round((stance.heading / (2 * Math.PI)) * 256) & 255);
  view.setUint8(7, MOUNTS.indexOf(stance.mount) | (stance.swing ? 4 : 0) | (stance.air ? 8 : 0));
  view.setInt8(8, clamp(stance.nose * 80, -127, 127));
  view.setInt8(9, clamp(stance.lean * 80, -127, 127));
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

/** The guests of one world, as the snapshots tell. */
export class Guests {
  /** Last snapshots with their numbers, which count on when the tick goes around. */
  private news: { beat: number; snapshot: Snapshot }[] = [];
  /** Time of the last snapshot, and the time of beat 0 by the clock of the page. */
  private heard = 0;
  private start = 0;
  private readonly shown = new Map<number, Guest>();

  /** Number of guests in the last picture. */
  get count(): number {
    return this.shown.size;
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
      const was = this.shown.get(id) ?? { ...now, speed: 0, travelled: 0, blow: 0 };
      const step = apart(was, now);
      const speed = dt && step < JUMP ? was.speed + (step / dt - was.speed) * Math.min(1, dt * 12) : 0;
      // One blow of the sword takes as long as that of the hero, also when the news about it is short.
      const blow = was.blow || now.swing ? was.blow + dt / 0.42 : 0;
      this.shown.set(id, { ...now, id, speed, travelled: was.travelled + (step < JUMP ? step : 0), blow: blow >= 1 ? 0 : blow });
    }
    return [...this.shown.values()];
  }
}

/** Opens a connection with one relay. */
async function open(relay: string): Promise<WebTransport> {
  const options: WebTransportOptions = { congestionControl: 'low-latency' };
  if (new URL(relay).hostname === '127.0.0.1') {
    // A relay on this computer has a certificate of its own, which the browser accepts by its hash.
    const answer = await fetch(`${relay.replace('https:', 'http:')}/hash`);
    options.serverCertificateHashes = [{ algorithm: 'sha-256', value: await answer.arrayBuffer() }];
  }
  const session = new WebTransport(`${relay}/world`, options);
  session.closed.catch(() => {});
  // Some networks drop these packets without a word, and not every browser gives up by itself.
  const late = setTimeout(() => session.close(), SILENCE);
  await session.ready;
  clearTimeout(late);
  return session;
}

/** Calls all relays at once and keeps the first that answers: it is the nearest one that works. */
async function nearest(): Promise<WebTransport> {
  const calls = RELAYS.map(open);
  const first = await Promise.any(calls);
  for (const call of calls) call.then((session) => { if (session !== first) session.close(); }, () => {});
  return first;
}

/** Connection with the relay, which comes back by itself after a loss. */
export class Link {
  readonly guests = new Guests();
  /** True while snapshots arrive. */
  live = false;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private sequence = 0;
  private sent = 0;
  private wait = RETRY[0];
  /** Time for the next try to connect. */
  private next = 'WebTransport' in globalThis && RELAYS.length ? 0 : Infinity;

  /**
   * Sends the stance of this player, if the time for the next packet has come, and connects when there is no connection.
   * Only a page that draws calls this. A page that is hidden or broken thus takes no place in a world.
   */
  send(stance: () => Stance): void {
    const now = performance.now();
    if (now >= this.next) void this.connect();
    if (!this.writer || now - this.sent < BEAT - 4) return;
    this.sent = now;
    // A datagram that does not leave now has no value later.
    if ((this.writer.desiredSize ?? 0) > 0) this.writer.write(encode(stance(), this.sequence++)).catch(() => {});
  }

  /** Reads snapshots from the nearest relay until the end of the connection, and then plans the next try. */
  private async connect(): Promise<void> {
    let quiet = 0;
    this.next = Infinity;
    try {
      const session = await nearest();
      // Safari has only the newer name of the two.
      const { datagrams } = session as unknown as { datagrams: { writable: WritableStream; createWritable?: () => WritableStream } };
      this.writer = (datagrams.createWritable?.() ?? datagrams.writable).getWriter();
      const reader = (session.datagrams.readable as ReadableStream<Uint8Array>).getReader();
      for (;;) {
        // A relay that stops without a word must not hold the player for ever.
        quiet = setTimeout(() => session.close(), SILENCE);
        const { value: packet, done } = await reader.read();
        clearTimeout(quiet);
        if (done) break;
        this.live = true;
        this.wait = RETRY[0];
        this.guests.take(packet, performance.now());
      }
    } catch {
      // No relay: the player is alone in the city.
    }
    clearTimeout(quiet);
    this.writer = null;
    this.live = false;
    this.guests.clear();
    this.next = performance.now() + this.wait;
    this.wait = Math.min(RETRY[1], this.wait * 2);
  }
}
