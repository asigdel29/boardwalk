// The answer of the visitor about cookies, and what may start after a yes. Before the answer, nothing here has an effect.
import type { Hud } from './game';

/** Key of the PostHog project. A build without it records no visits, so it also asks nothing. */
const KEY: string | undefined = import.meta.env.VITE_POSTHOG_KEY;

/** Answer about cookies; null if there is none yet. A browser that asks sites not to track gives a no. */
export type Answer = 'yes' | 'no' | null;

/** Receives the state of the game after each change, while the visit is recorded. */
let follow: ((hud: Hud) => void) | null = null;

/** True if this build records visits at all. */
export const asks = Boolean(KEY);

/** Reads the answer that the visitor gave before. */
export function lastAnswer(): Answer {
  const given = /(?:^|; )consent=(yes|no)/.exec(document.cookie)?.[1] as Answer;
  return given ?? ((navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl ? 'no' : null);
}

/** Work on the last answer. The next one waits for it, so that the newest answer always has the last word. */
let work: Promise<void> = Promise.resolve();

/** Keeps the answer, and starts or ends the recording. The game goes on if this fails. */
export const answer = (given: 'yes' | 'no'): Promise<void> => (work = work.catch(() => {}).then(() => keep(given)));

/** Does the work for one answer. */
async function keep(given: 'yes' | 'no'): Promise<void> {
  const reply = await fetch(`/api/consent?answer=${given}`, { method: 'POST' });
  if (!reply.ok) throw new Error(`The answer was not kept: ${reply.status}`);
  if (given === 'yes' && KEY && !follow) follow = (await import('./telemetry')).record(KEY, await reply.text());
  // The recorder writes nothing to the device, so a new page is a clean start.
  if (given === 'no' && follow) location.reload();
}

/** Takes note of the state of the game. */
export const noted = (hud: Hud): void => follow?.(hud);
