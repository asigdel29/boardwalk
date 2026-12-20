// The signs of the tour: where they stand over the streets, what they say, and which one the player looks at.
import { TILE, centre, isStreet } from './city.ts';
import type { Place, Point } from './city.ts';

/** Signs in the order of the tour: the tile of each, and the name of its section in about.html. */
export const STOPS = [
  // Over the bridge at the start, up the east side, past the chess square, through the middle of the city, and to the garage.
  { id: 'anu-sigdel', x: 38, y: 31 }, { id: 'how-i-lead', x: 44, y: 27 }, { id: 'software-factory', x: 40, y: 25 },
  { id: 'open-source', x: 34, y: 21 }, { id: 'kathmandu', x: 30, y: 17 }, { id: 'tiered-kv-cache', x: 27, y: 17 },
  { id: 'triton-kernel-optimizer', x: 21, y: 17 }, { id: 'homecrew', x: 19, y: 20 }, { id: 'robot-dog', x: 22, y: 25 },
  { id: 'say-hello', x: 29, y: 25 },
] as const;

/** Sign of the tour, and its name. */
export type Stop = (typeof STOPS)[number];
/** Name of a sign of the tour, which is also the name of its text. */
export type SignId = Stop['id'];

/** Letters on a sign. */
export const signText = (id: SignId): string => id.replaceAll('-', ' ').toUpperCase();

/** True if the street under a sign runs from west to east. */
export const runsEast = ({ x, y }: Stop): boolean => isStreet(x + 1, y);

/** Foot of a sign in metres: the edge between its tile and the next one to the east or to the south. */
export function signFoot(stop: Stop): Point {
  const { x, z } = centre(stop.x, stop.y);
  return runsEast(stop) ? { x: x + TILE / 2, z } : { x, z: z + TILE / 2 };
}

/** Half the width of a board in metres, and the heights of its lower edge and of the top of its emblem. */
const BOARD = { half: 3.8, low: 4.5, high: 8.8 };

/** The nearest sign that a ray meets before a distance. */
export function signOn(from: Place, way: Place, reach: number): SignId | null {
  let found: SignId | null = null;
  for (const stop of STOPS) {
    const foot = signFoot(stop);
    const [across, along] = runsEast(stop) ? (['z', 'x'] as const) : (['x', 'z'] as const);
    const far = (foot[along] - from[along]) / way[along];
    const height = from.y + way.y * far;
    const aside = Math.abs(from[across] + way[across] * far - foot[across]);
    if (!(far > 0 && far < reach && aside < BOARD.half && height > BOARD.low && height < BOARD.high)) continue;
    reach = far;
    found = stop.id;
  }
  return found;
}
