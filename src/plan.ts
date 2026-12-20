// The map of the city as a drawing in black and white, with the marks of the things that the player looks for.
import { COLS, DEPTH, LOTS, TILE, codeAt, isOpen, isStreet } from './city';
import type { Point } from './city';

/** Pixels of one tile on the map. */
const TILE_PIXELS = 10;

/** Size of the drawing in pixels. */
export const PLAN = { width: COLS * TILE_PIXELS, height: DEPTH * TILE_PIXELS };

/** Marks on the map: the thing, its place, and for the player the direction in radians. */
export type Mark = { kind: 'you' | 'pawn' | 'ride' | 'guest' | 'lost' | 'found' | 'sign'; at: Point; heading?: number };

/** Shape of each mark around its middle, in pixels: the outline, and whether it is full. */
const SHAPES: Record<Mark['kind'], { points: [number, number][]; full: boolean }> = {
  you: { points: [[0, 11], [8, -8], [0, -4], [-8, -8]], full: true },
  pawn: { points: [[-5, 5], [5, 5], [2, 0], [4, -3], [0, -7], [-4, -3], [-2, 0]], full: true },
  ride: { points: [[0, -6], [6, 0], [0, 6], [-6, 0]], full: false },
  guest: { points: [[-5, -5], [5, -5], [5, 5], [-5, 5]], full: false },
  lost: { points: [], full: false },
  sign: { points: [[-8, -7], [8, -7], [8, 1], [1, 1], [1, 7], [-1, 7], [-1, 1], [-8, 1]], full: true },
  found: { points: [[-5, 0], [-2, 4], [6, -5], [-2, 0]], full: true },
};

/** Place on the drawing of a place in the city. */
const pixel = (metres: number): number => (metres / TILE) * TILE_PIXELS;

/** Tone of a pixel of the empty map: true is black. Water has lines, parks have dots, and streets are white. */
function ground(x: number, y: number): boolean {
  const [tx, ty] = [Math.floor(x / TILE_PIXELS), Math.floor(y / TILE_PIXELS)];
  const code = codeAt(tx, ty);
  if (code === '~') return y % 4 === 0 && (x + y * 3) % 16 < 11;
  if (code === 'x') return y % 4 < 2;
  if (code === 'X') return (Math.floor(x / 5) + Math.floor(y / 5)) % 2 === 0;
  return !isStreet(tx, ty) && x % 4 === 0 && y % 4 === 0;
}

/** Order in which the pixels of a field of four by four turn black, as a part of 1. */
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);

/**
 * Draws the city without marks. With the time on each tile, the buildings are only outlines,
 * and a tile is darker the longer the time is.
 */
export function drawPlan(levels: Float32Array | null): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), PLAN);
  const pen = canvas.getContext('2d')!;
  const picture = pen.createImageData(PLAN.width, PLAN.height);
  for (let i = 0; i < PLAN.width * PLAN.height; i++) {
    const [x, y] = [i % PLAN.width, Math.floor(i / PLAN.width)];
    const level = levels?.[Math.floor(y / TILE_PIXELS) * COLS + Math.floor(x / TILE_PIXELS)];
    picture.data.fill((level ? level > ORDER[(y % 4) * 4 + (x % 4)] : ground(x, y)) ? 0 : 255, i * 4, i * 4 + 3);
    picture.data[i * 4 + 3] = 255;
  }
  pen.putImageData(picture, 0, 0);
  // A building is a black block with a white roof line.
  for (const { x, y, size, code } of LOTS) {
    if (isOpen(x, y) || '~.,*Twiotgf'.includes(code)) continue;
    const side = size * TILE_PIXELS;
    if (levels) {
      pen.strokeRect(x * TILE_PIXELS + 1.5, y * TILE_PIXELS + 1.5, side - 3, side - 3);
      continue;
    }
    pen.fillStyle = '#000';
    pen.fillRect(x * TILE_PIXELS + 1, y * TILE_PIXELS + 1, side - 2, side - 2);
    if (size === 1) continue;
    pen.strokeStyle = '#fff';
    pen.strokeRect(x * TILE_PIXELS + 4.5, y * TILE_PIXELS + 4.5, side - 9, side - 9);
  }
  return canvas;
}

/** Draws one mark with a white edge, so that it shows on black. */
export function drawMark(pen: CanvasRenderingContext2D, { kind, at, heading = 0 }: Mark): void {
  const { points, full } = SHAPES[kind];
  pen.save();
  pen.translate(Math.round(pixel(at.x)), Math.round(pixel(at.z)));
  pen.rotate(-heading);
  pen.lineJoin = 'round';
  const shape = new Path2D();
  for (const [x, y] of points) shape.lineTo(x, y);
  shape.closePath();
  if (kind === 'lost') {
    pen.font = '16px ChiKareGo2';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    shape.arc(0, 0, 8, 0, Math.PI * 2);
  }
  pen.strokeStyle = '#fff';
  pen.lineWidth = 6;
  pen.stroke(shape);
  pen.fillStyle = full ? '#000' : '#fff';
  pen.fill(shape);
  pen.strokeStyle = '#000';
  pen.lineWidth = 2;
  pen.stroke(shape);
  pen.fillStyle = '#000';
  if (kind === 'lost') pen.fillText('?', 1, 1);
  pen.restore();
}
