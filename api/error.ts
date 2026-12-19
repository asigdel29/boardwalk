// Error log of the page: writes each report to the log of the host, and to PostHog when the project has a key.
// A report has no data about the visitor, so it needs no consent.

declare const process: { env: Record<string, string | undefined> };

/** Largest report in bytes. */
const SIZE = 8000;

/** Longest text in each field of a report. */
const FIELDS = { name: 100, message: 500, stack: 4000, version: 40 };

/** Takes the report of one error. */
export async function POST(request: Request): Promise<Response> {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return new Response(null, { status: 403 });
  const text = await request.text();
  if (text.length > SIZE) return new Response(null, { status: 413 });
  let sent: Record<string, unknown>;
  try {
    sent = Object(JSON.parse(text));
  } catch {
    return new Response(null, { status: 400 });
  }
  const report = Object.fromEntries(Object.entries(FIELDS).map(([field, most]) => [field, String(sent[field] ?? '').slice(0, most)]));
  console.error(JSON.stringify({ event: 'page error', ...report }));
  const key = process.env.VITE_POSTHOG_KEY;
  if (key) {
    const { name, message, stack, version } = report;
    // Each error has a number of its own, so nobody can connect two errors with one visitor.
    await fetch('https://us.i.posthog.com/i/v0/e/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: key, event: '$exception', distinct_id: crypto.randomUUID(),
        properties: { $process_person_profile: false, $exception_list: [{ type: name, value: message, mechanism: { handled: false } }], stack, version },
      }),
      signal: AbortSignal.timeout(3000),
    }).catch((e: unknown) => console.error(`PostHog did not take the report: ${String(e)}`));
  }
  return new Response(null, { status: 204 });
}
