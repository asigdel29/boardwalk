// The sixteen lost pieces of White: where they are, and which ones the player has found. It has no graphics, so a test can drive it.
import { COLS, TILE, groundHeight } from './city.ts';
import type { Point } from './city.ts';
import { recall, remember } from './store.ts';

/** Kinds of chess piece. */
type Kind = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';

/** A lost piece: its kind, and the place of its foot in metres. */
export type Lost = { kind: Kind; x: number; y: number; z: number };

/** A piece that waits on the ground. */
const ground = (kind: Kind, x: number, z: number): Lost => ({ kind, x, y: groundHeight({ x, z }) + 0.35, z });

/** Every lost piece. Three of them hang in the air behind a ramp, so only a jump reaches them. */
export const PIECES: Lost[] = [
  // Bridge at the start, pond, garage, north pier, stadium, fun fair, railway.
  ground('pawn', 291, 253.2), ground('pawn', 260, 236), ground('pawn', 256, 203.2), ground('pawn', 188, 20), ground('pawn', 331, 337),
  ground('pawn', 364, 340.8), ground('pawn', 44, 216), { kind: 'pawn', x: 244, y: 4.4, z: 293.6 },
  // Steelworks and airport; chess square and north bridge.
  ground('rook', 55, 91), ground('rook', 36, 364), ground('bishop', 273, 191), ground('bishop', 225.6, 32),
  // Behind the ramp in the west, over the double jump of the dirt track; museum; mountain.
  { kind: 'knight', x: 52, y: 4.4, z: 151.6 }, { kind: 'knight', x: 212, y: 3.6, z: 160.5 }, ground('queen', 339, 297), ground('king', 19, 345),
];

/** Distance in metres from the body of the player at which a piece is found. */
const REACH = 2;

/** Name of the chess square of a place, when the city is a board of eight by eight. */
export const squareOf = ({ x, z }: Point): string => {
  const step = (metres: number): number => Math.max(0, Math.min(7, Math.floor((metres / (COLS * TILE)) * 8)));
  return 'ABCDEFGH'[step(x)] + (8 - step(z));
};

/** The pieces that the player has found, also on earlier visits. */
export class Pieces {
  readonly found: Set<number>;

  constructor() {
    const kept: unknown = recall('pieces', []);
    this.found = new Set(Array.isArray(kept) ? kept.filter((i) => Number.isInteger(i) && i in PIECES) : []);
  }

  /** Takes a piece in reach of a player who stands at a point. The result is true if there was one. */
  take(at: { x: number; y: number; z: number }): boolean {
    const i = PIECES.findIndex(({ x, y, z }, n) => !this.found.has(n) && Math.hypot(x - at.x, y - at.y - 0.6, z - at.z) < REACH);
    if (i < 0) return false;
    this.found.add(i);
    remember('pieces', [...this.found]);
    return true;
  }

  /** Puts all pieces back in their places. */
  reset(): void {
    this.found.clear();
    remember('pieces', []);
  }
}
