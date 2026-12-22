// Serves the Boardwalk cover copy, without exposing the Edge Config credential.
import { BUILT_IN, edition } from '../src/coverCopy.ts';
import type { CoverEdition } from '../src/coverCopy.ts';

/** A warm instance can keep the last good edit if the store has a temporary fault. */
let last = BUILT_IN;

/** Reads and checks the one public-copy item from the server-only store. */
async function read(): Promise<CoverEdition> {
  if (!process.env.EDGE_CONFIG) return BUILT_IN;
  const store = new URL(process.env.EDGE_CONFIG);
  store.pathname = `${store.pathname.replace(/\/$/, '')}/item/boardwalk-copy`;
  const reply = await fetch(store, { signal: AbortSignal.timeout(1500) });
  if (reply.status === 404) return BUILT_IN;
  if (!reply.ok) throw new Error('Boardwalk copy is unavailable');
  const current = edition(await reply.json());
  if (!current) throw new Error('Boardwalk copy is invalid');
  return current;
}

/** Returns public strings only. A failed refresh must not become a cached good edit. */
export async function GET(): Promise<Response> {
  try {
    last = await read();
    return Response.json(last, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600' } });
  } catch {
    return Response.json(last, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
