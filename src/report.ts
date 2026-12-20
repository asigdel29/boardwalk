// Error log: sends the errors of the page to the site. A report has no data about the visitor.

/** Largest number of reports from one visit, so that an error in each frame does not flood the log. */
const MOST = 5;

/** Reports that this visit has sent. */
let sent = 0;

/** Logs an error, and sends it from a page that visitors use. */
export function report(problem: unknown): void {
  console.error(problem);
  if (import.meta.env.DEV || sent >= MOST) return;
  sent++;
  const { name, message, stack } = problem instanceof Error ? problem : new Error(String(problem));
  navigator.sendBeacon('/api/error', JSON.stringify({ name, message, stack, version: import.meta.env.VERCEL_GIT_COMMIT_SHA }));
}

window.addEventListener('error', (e) => report(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => report(e.reason));
