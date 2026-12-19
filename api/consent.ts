// Keeps the answer of a visitor about cookies, and gives a number to a visitor who says yes.
// Safari deletes a cookie from a script after seven days, so the server sets them.

/** Life of both cookies in seconds: half a year. */
const LIFE = 180 * 24 * 3600;

/** Sets the cookies for "?answer=yes", which also returns the number of the visitor, or for "?answer=no". */
export function POST(request: Request): Response {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return new Response(null, { status: 403 });
  const answer = new URL(request.url).searchParams.get('answer');
  if (answer !== 'yes' && answer !== 'no') return new Response(null, { status: 400 });
  const known = /(?:^|; )__Host-visitor=([0-9a-f-]{36})(?:;|$)/.exec(request.headers.get('cookie') ?? '')?.[1];
  const visitor = answer === 'yes' ? known ?? crypto.randomUUID() : '';
  const headers = new Headers({ 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' });
  headers.append('Set-Cookie', `consent=${answer}; Path=/; Max-Age=${LIFE}; Secure; SameSite=Lax`);
  headers.append('Set-Cookie', `__Host-visitor=${visitor}; Path=/; Max-Age=${visitor ? LIFE : 0}; Secure; HttpOnly; SameSite=Lax`);
  return new Response(visitor, { headers });
}
