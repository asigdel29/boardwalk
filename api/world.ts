// Relay for the guests of the city: it takes the stance of each player, and sends the stances of everybody to everybody.
// All guests on one instance of this function are one world. The relay keeps nothing on disk and knows no accounts.
import http from 'node:http';
import type { IncomingMessage } from 'node:http';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';

/**
 * Most guests in a world, and most guests from one address, which is enough for a class or an office.
 * ponytail: the traffic grows with the square of the crowd, and the free plan of the host has 10 GB a month. A paid plan can take 100 guests.
 */
const CROWD = 40;
const TOGETHER = 20;

/** Bytes of one stance: the slot of the guest, and the pose. The relay does not read the pose; src/net.ts has the layout. */
const SIZE = 10;

/** Milliseconds between two snapshots, and the number of these beats between two snapshots for a guest who is alone. */
const BEAT = 50;
const REST = 20;

/** Milliseconds after which a guest without packets has left. */
const SILENCE = 10000;

/** One player. The name is a random number of the page, so that a new connection of the same page gets the old slot. */
type Guest = { name: string; from: string; socket: WebSocket; heard: number; stance: Buffer | null };

/** The guests by slot. */
const world: (Guest | undefined)[] = Array(CROWD).fill(undefined);

/** Timer of the next snapshot; undefined while nobody is here. */
let timer: NodeJS.Timeout | undefined;

/** Name of the guest who sends a request. */
const nameOf = (request: IncomingMessage): string => /\?guest=([0-9a-f]{32})$/.exec(request.url ?? '')?.[1] ?? '';

/** Address of the visitor, which the host writes into the request. One home owns all IPv6 addresses with the same first four groups; "::" stands for groups of zeros. */
const addressOf = (request: IncomingMessage): string => String(request.headers['x-real-ip']).split('::')[0].split(':', 4).join(':');

/** Status that refuses a request, or 0 for a welcome guest. A page of another site must not use the visitors of that site as guests here. */
function refusal(request: IncomingMessage): number {
  const name = nameOf(request);
  if (!name || URL.parse(request.headers.origin ?? '')?.host !== request.headers.host) return 403;
  const guests = world.filter((guest) => guest !== undefined);
  if (guests.some((guest) => guest.name === name)) return 0;
  const neighbours = guests.filter((guest) => guest.from === addressOf(request));
  return guests.length < CROWD && neighbours.length < TOGETHER ? 0 : 503;
}

/** Plans the next snapshot for the middle of a beat: a timer that is a little early or late still gets the right number. */
function plan(tick: number): void {
  clearTimeout(timer);
  timer = setTimeout(beat, (tick + 0.5) * BEAT - Date.now());
}

/** Sends a snapshot to all guests and plans the next one. Each snapshot starts with the slot of its reader and the number of the beat. */
function beat(): void {
  const now = Date.now();
  // The clock gives the number, so that a page can go to another instance and still knows which snapshot is newer.
  const tick = Math.floor(now / BEAT);
  const guests = world.filter((guest) => guest !== undefined);
  const stances = guests.flatMap((guest) => guest.stance ?? []);
  world.forEach((guest, slot) => {
    if (!guest) return;
    if (now - guest.heard > SILENCE) guest.socket.terminate();
    // A guest with a slow connection misses this snapshot, because the next one replaces it.
    else if (!guest.socket.bufferedAmount) guest.socket.send(Buffer.concat([Buffer.of(slot, tick & 255), ...stances]));
  });
  if (guests.length) plan(tick + (guests.length > 1 ? 1 : REST));
}

/** Gives a slot to a new guest, or a new connection to a guest who is here already. */
function welcome(socket: WebSocket, request: IncomingMessage): void {
  const name = nameOf(request);
  const known = world.find((guest) => guest?.name === name);
  const guest: Guest = known ?? { name, from: addressOf(request), socket, heard: 0, stance: null };
  const slot = known ? world.indexOf(known) : world.indexOf(undefined);
  // The page closes its old connection itself. Without this line, one page could hold any number of them.
  if (known) setTimeout((old: WebSocket) => old.terminate(), BEAT * REST, known.socket);
  world[slot] = guest;
  guest.socket = socket;
  guest.heard = Date.now();
  socket.on('message', (packet: Buffer) => {
    if (packet.length !== SIZE) return;
    packet[0] = slot;
    guest.stance = packet;
    guest.heard = Date.now();
  });
  socket.on('close', () => {
    if (guest.socket === socket) world[slot] = undefined;
  });
  // The connection closes after each error. Without this line, an error of one guest would stop the world of all.
  socket.on('error', () => {});
  // Many new guests in one beat cost only one snapshot.
  plan(Math.floor(Date.now() / BEAT + 0.5));
}

// A visitor who opens the address in a browser gets an answer at once.
const server = http.createServer((_request, response) => response.writeHead(426).end());
new WebSocketServer({
  server,
  maxPayload: SIZE,
  verifyClient: ({ req }, answer) => {
    const status = refusal(req);
    answer(!status, status);
  },
}).on('connection', welcome);

export default server;
