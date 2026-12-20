// The answer of the visitor about cookies, and what may start after a yes. Before the answer, nothing here has an effect.
import type { Game, Hud } from './game';

/** Key of the PostHog project. A build without it records no visits, so it also asks nothing. */
const KEY: string | undefined = import.meta.env.VITE_POSTHOG_KEY;

/** Answer about cookies; null if there is none yet. A browser that asks sites not to track gives a no. */
export type Answer = 'yes' | 'no' | null;

/** Receives the state of the game after each change, while the visit is recorded. */
let follow: ((hud: Hud) => void) | null = null;

/** True if this build records visits at all. */
export const asks = Boolean(KEY);

/** Value of the cookie: the number of a visitor who said yes, or the word "no". */
const kept = (): string | undefined => /(?:^|; )visitor=([0-9a-f-]{36}|no)/.exec(document.cookie)?.[1];

/** True if the browser asks all sites not to track, with Global Privacy Control. */
export const refuses = Boolean((navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl);

/** Reads the answer that the visitor gave before. A browser with Global Privacy Control says no at each visit. */
export function lastAnswer(): Answer {
  if (refuses) return 'no';
  const value = kept();
  return value ? (value === 'no' ? 'no' : 'yes') : null;
}

/** Newest answer, and the work on the answers one after the other. */
let newest: Answer = null;
let work: Promise<void> = Promise.resolve();

/** Keeps the answer, and starts or ends the recording. The game goes on if this fails. */
export function answer(given: 'yes' | 'no', heat: Game['heat']): Promise<void> {
  newest = given;
  return (work = work.catch(() => {}).then(() => keep(given, heat)));
}

/** Does the work for one answer. */
async function keep(given: 'yes' | 'no', heat: Game['heat']): Promise<void> {
  // A no counts at once, also without a connection. The life of the cookie is the same as in api/consent.ts.
  if (given === 'no') document.cookie = 'visitor=no; path=/; max-age=15552000; secure; samesite=lax';
  try {
    const reply = await fetch(`/api/consent?answer=${given}`, { method: 'POST', signal: AbortSignal.timeout(5000) });
    if (!reply.ok) throw new Error(`The answer was not kept: ${reply.status}`);
    if (given === 'no' || !KEY || follow) return;
    const { record } = await import('./telemetry');
    // The visitor may have said no in the meantime.
    if (newest === 'yes') follow = record(KEY, kept(), heat);
  } finally {
    // The recorder writes nothing to the device, so a new page is a clean start.
    if (given === 'no' && follow) location.reload();
  }
}

/** Takes note of the state of the game. */
export const noted = (hud: Hud): void => follow?.(hud);
