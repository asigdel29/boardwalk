// Worker that turns chunks of the city plan into packed solids, so that the page stays responsive.
import { buildChunk, buildHorizon } from './buildings';
import type { Built } from './buildings';
import { drawSigns } from './signs';

/** Order for the worker: one chunk, or the horizon if there is no chunk; levels below `from` are left out. */
export type Order = { chunk: [number, number] | null; from: number; to: number };

const ready = drawSigns();

self.onmessage = async ({ data }: MessageEvent<Order>): Promise<void> => {
  await ready;
  const built: Built = data.chunk ? buildChunk(...data.chunk) : buildHorizon();
  built.pieces = built.pieces.filter((piece) => piece.level >= data.from && piece.level < data.to);
  const buffers = built.pieces.flatMap(({ solids }) => Object.values(solids).map((array) => array.buffer as ArrayBuffer));
  self.postMessage(built, { transfer: buffers });
};
