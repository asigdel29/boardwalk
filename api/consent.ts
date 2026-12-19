// Keeps the answer of a visitor about cookies, and gives a number to a visitor who says yes.
// Safari deletes a cookie from a script after seven days, so the server sets it.

/** Life of the cookie in seconds: half a year. */
const LIFE = 180 * 24 * 3600;

/** Sets the cookie "visitor" to the number of the visitor for "?answer=yes", and to "no" for "?answer=no". */
export function POST(request: Request): Response {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return new Response(null, { status: 403 });
  const answer = new URL(request.url).searchParams.get('answer');
  if (answer !== 'yes' && answer !== 'no') return new Response(null, { status: 400 });
  const known = /(?:^|; )visitor=([0-9a-f-]{36})(?:;|$)/.exec(request.headers.get('cookie') ?? '')?.[1];
  const visitor = answer === 'yes' ? known ?? crypto.randomUUID() : 'no';
  // The page reads the cookie to know the answer, so it is open to the scripts of this site.
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', 'Set-Cookie': `visitor=${visitor}; Path=/; Max-Age=${LIFE}; Secure; SameSite=Lax` } });
}
