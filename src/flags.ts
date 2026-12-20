// Switches that the owner of the site can turn off without a new release. Everything is on until the server says something else.

/** Parts of the game that have a switch. */
const FLAGS = ['weather', 'music', 'space', 'pieces', 'photo', 'pad', 'players', 'heat', 'tour'] as const;

/** Name of a part that has a switch. */
export type Flag = (typeof FLAGS)[number];

/** Parts that are off. */
const off = new Set<Flag>();

/** True if a part of the game is on. */
export const on = (flag: Flag): boolean => !off.has(flag);

/** True for the name of a switch. */
const isFlag = (name: string): name is Flag => (FLAGS as readonly string[]).includes(name);

/** Takes the answer of the server, an object such as { "music": false }. Unknown names and other values change nothing. */
export function take(answer: unknown): void {
  for (const [name, value] of Object.entries(Object(answer))) {
    if (!isFlag(name)) continue;
    if (value === false) off.add(name);
    if (value === true) off.delete(name);
  }
}

/** Switches from the address of the page, for a test: "?flags=-music,-photo" turns two parts off, and "music" turns one on. */
export const fromAddress = (search: string): Record<string, boolean> =>
  Object.fromEntries((new URLSearchParams(search).get('flags') ?? '').split(',').filter(Boolean).map((word) => [word.replace(/^-/, ''), !word.startsWith('-')]));

/** Asks the server for the switches. Without a quick answer, all parts stay on, because the game waits for this. */
export async function load(): Promise<void> {
  try {
    const reply = await fetch('/api/flags', { signal: AbortSignal.timeout(1500) });
    if (reply.ok) take(await reply.json());
  } catch {
    // The switches are an aid for the owner. The game does not need them.
  }
  take(fromAddress(location.search));
}
