// Worker that finds the moves of the black pieces, so that the picture does not stop while it thinks.
import { think } from './chess';
import type { Position } from './chess';

/** Time for one move in milliseconds. */
const BUDGET = 600;

self.onmessage = ({ data }: MessageEvent<{ position: Position; seen: string[] }>): void => {
  self.postMessage(think(data.position, BUDGET, data.seen));
};
