// Gives the page the switches of the game. They are the item "flags" of the Edge Config store of the project on Vercel.

/** Seconds for which the cache of the host keeps an answer, and for which it can give an old one while it gets a new one. */
const FRESH = 60;
const STALE = 600;

/** Reads the switches from the store. A project without a store has none. */
async function read(): Promise<Record<string, boolean>> {
  if (!process.env.EDGE_CONFIG) return {};
  const store = new URL(process.env.EDGE_CONFIG);
  store.pathname += '/item/flags';
  const reply = await fetch(store, { signal: AbortSignal.timeout(2000) });
  if (reply.status === 404) return {};
  if (!reply.ok) throw new Error(`The store of the switches answered ${reply.status}`);
  // Only switches leave the server, whatever else the item has.
  return Object.fromEntries(Object.entries(Object(await reply.json())).filter((pair): pair is [string, boolean] => typeof pair[1] === 'boolean'));
}

/** Answers with the switches, or with none if the store does not answer. */
export async function GET(): Promise<Response> {
  try {
    return Response.json(await read(), { headers: { 'Cache-Control': `public, max-age=0, s-maxage=${FRESH}, stale-while-revalidate=${STALE}` } });
  } catch (error) {
    // The address of the store has a secret, so the log gets only the kind of the error.
    console.error(JSON.stringify({ event: 'flags error', name: (error as Error).name }));
    return Response.json({}, { headers: { 'Cache-Control': 'no-store' } });
  }
}
