// Loads a valid cover edit without making entry to the game wait on the store.
import { edition } from './coverCopy.ts';
import type { CoverEdition } from './coverCopy.ts';
import { recall, remember } from './store.ts';

/** Local key for the last good server edit, separate from language and game settings. */
const KEY = 'boardwalk-cover-copy';

/** Last good edit from a previous visit. */
export const savedCover = (): CoverEdition | undefined => edition(recall(KEY, null));

/** A store failure leaves the last good edit, or built-in cover, in place. */
export async function fetchCover(): Promise<CoverEdition | undefined> {
  try {
    const reply = await fetch('/api/copy', { signal: AbortSignal.timeout(2500) });
    if (!reply.ok) return;
    const edit = edition(await reply.json());
    if (edit) remember(KEY, edit);
    return edit;
  } catch {
    // A local Vite server or a public store outage must not prevent entry.
  }
}
