// Choices of the player that stay in the browser. They never leave it.

/** Reads a kept value. Without a valid one, or in a browser that refuses the storage, the result is `otherwise`. */
export function recall<T>(name: string, otherwise: T): T {
  try {
    const kept = localStorage.getItem(name);
    // The first version of the site kept the plain word "off" for a game without sound.
    return kept === 'off' ? false as T : JSON.parse(kept ?? 'null') ?? otherwise;
  } catch {
    return otherwise;
  }
}

/** Keeps a value for the next visit, if the browser allows it. */
export function remember(name: string, value: unknown): void {
  try {
    localStorage.setItem(name, JSON.stringify(value));
  } catch {
    // The choice then lasts until the page closes.
  }
}
