// Lettering: every sign in the city is one row of a single black and white texture.
import { CanvasTexture, LinearMipmapLinearFilter, NearestFilter, RedFormat } from 'three';
import { ALL_TEXTS } from './texts';

/** Width and height of the texture in pixels. */
const [WIDTH, HEIGHT] = [1024, 2048];

/** Height of one row of text in pixels, with room around the letters. */
const ROW = 48;

/** Rows in one of the two columns. */
const ROWS = Math.floor(HEIGHT / ROW);

/** Part of a row that the letters fill, from the top in pixels. */
const [TOP, BOTTOM] = [10, 38];

/** Place of a text in the texture: edges in texture coordinates, and its width divided by its height. */
type SignArea = { left: number; right: number; top: number; bottom: number; aspect: number };

// A worker needs only the places of the texts, so its canvas has one row of pixels.
const canvas = new OffscreenCanvas(WIDTH, globalThis.document ? HEIGHT : 1);
const areas = new Map<string, SignArea>();

/** White letters on black; the shader cuts the soft edges that the canvas gives to letters. */
export const signTexture = new CanvasTexture(canvas);
signTexture.format = RedFormat;
signTexture.magFilter = NearestFilter;
signTexture.minFilter = LinearMipmapLinearFilter;
signTexture.anisotropy = 4;

/** Loads the typeface and writes every text; the page and each worker must wait for it before they build solids. */
export async function drawSigns(): Promise<void> {
  const face = new FontFace('ChiKareGo2', `url(${import.meta.env.BASE_URL}ChiKareGo2.woff2)`);
  (globalThis.document?.fonts ?? (globalThis as unknown as { fonts: FontFaceSet }).fonts).add(face);
  await face.load();
  const pen = canvas.getContext('2d')!;
  pen.font = '32px ChiKareGo2';
  pen.textBaseline = 'middle';
  pen.fillStyle = '#fff';
  ALL_TEXTS.forEach((text, cell) => {
    const column = Math.floor(cell / ROWS);
    if (column > 1) throw new Error(`No room for the sign "${text}"`);
    const x = column * (WIDTH / 2);
    const y = (cell % ROWS) * ROW;
    const width = Math.min(WIDTH / 2 - 8, Math.ceil(pen.measureText(text).width) + 8);
    pen.fillText(text, x + 4, y + ROW / 2);
    areas.set(text, {
      left: x / WIDTH, right: (x + width) / WIDTH,
      top: 1 - (y + TOP) / HEIGHT, bottom: 1 - (y + BOTTOM) / HEIGHT,
      aspect: width / (BOTTOM - TOP),
    });
  });
  signTexture.needsUpdate = true;
}

/** Place of a text from the list. */
export function signArea(text: string): SignArea {
  const area = areas.get(text);
  if (!area) throw new Error(`The sign "${text}" is not in the list of texts`);
  return area;
}
