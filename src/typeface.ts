// The typeface of the period, for the page and for the workers that write signs.
import source from './ChiKareGo2.woff2';

/** The typeface, which a page and a worker add in the same way. */
const face = new FontFace('ChiKareGo2', `url(${source})`);
(globalThis.document?.fonts ?? (globalThis as unknown as { fonts: FontFaceSet }).fonts).add(face);

/** Ends when text can use the typeface. Without it, the browser writes with a typeface of its own. */
export const typeface = face.load().catch(() => {});
