// Worker that turns chunks of the city plan into packed solids, so that the page stays responsive.
import { buildChunk, buildHorizon } from './buildings';
import type { Built } from './buildings';
import { drawSigns } from './signs';

/** Order for the worker: one chunk, or the horizon if there is no chunk; levels below `from` are left out. */
export type Order = { chunk: [number, number] | null; from: number; to: number };

/** Ends when the places of all sign texts are known. */
const ready = drawSigns();

/** Builds what an order asks for and sends it to the page. */
async function build({ data }: MessageEvent<Order>): Promise<void> {
  await ready;
  const built: Built = data.chunk ? buildChunk(...data.chunk) : buildHorizon();
  built.pieces = built.pieces.filter((piece) => piece.level >= data.from && piece.level < data.to);
  const buffers = built.pieces.flatMap(({ solids }) => Object.values(solids).map((array) => array.buffer as ArrayBuffer));
  self.postMessage(built, { transfer: buffers });
}

// The page hears only of errors that leave the worker in this way.
self.onmessage = (e: MessageEvent<Order>): void => void build(e).catch(reportError);
