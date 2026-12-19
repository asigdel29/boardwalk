// Error log: sends the errors of the page to the site. A report has no data about the visitor.

/** Largest number of reports from one visit, so that an error in each frame does not flood the log. */
const MOST = 5;

/** Another receiver of errors. The recording of a visit sets it, because it can show what came before the error. */
export const receiver: { take: ((error: Error) => void) | null } = { take: null };

let sent = 0;

/** Logs an error, and sends it from a page that visitors use. */
export function report(problem: unknown): void {
  console.error(problem);
  if (import.meta.env.DEV || sent >= MOST) return;
  sent++;
  const error = problem instanceof Error ? problem : new Error(String(problem));
  if (receiver.take) {
    receiver.take(error);
    return;
  }
  const { name, message, stack } = error;
  navigator.sendBeacon('/api/error', JSON.stringify({ name, message, stack, version: import.meta.env.VERCEL_GIT_COMMIT_SHA }));
}

window.addEventListener('error', (e) => report(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => report(e.reason));
