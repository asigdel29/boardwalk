// Values and small functions that all shaders share.
import { Matrix4, Vector3 } from 'three/webgpu';
import { Fn, floor, fract, renderGroup, sin, step, texture, uniform } from 'three/tsl';

// TSL node types change between releases and add nothing here, so shader values are untyped.
export type Node = any;

/** Value that all objects share; the GPU gets it once for each pass and not for each object. */
const shared = (value: number | Vector3 | Matrix4): Node => (uniform as Node)(value).setGroup(renderGroup);

/** Clock for the water pattern, in seconds; it moves in steps, as a 1988 machine would. */
export const inkTime = shared(0);

/** Camera data for the small-part filter and the view hole; the ink pass updates it. */
export const view = {
  /** Camera position in world coordinates. */
  eye: shared(new Vector3()),
  /** Size of a picture pixel, in metres, at a distance of one metre. */
  pixel: shared(0.001),
  /** Factor on the pixel size for the choice of details; slow devices use a higher one and draw less. */
  thrift: shared(1),
  /** Breast of the hero in world coordinates; props on the way from the camera to this point disappear. */
  hero: shared(new Vector3()),
  /** Yaw and pitch of the view, and its height as an angle. */
  yaw: shared(0),
  pitch: shared(0),
  fov: shared(1),
  /** Turn of the camera, and the way from the world to the picture. */
  turn: shared(new Matrix4()),
  project: shared(new Matrix4()),
};

/** The sky of sky.ts for the shaders. All numbers are from 0 to 1. */
export const air = {
  /** Direction to the light that throws the shadows, which is the sun or the moon, and to the sun at any hour. */
  way: shared(new Vector3(0, 1, 0)),
  sun: shared(new Vector3(0, 1, 0)),
  /** Light of the day from the sky, and the part of the lamps that burn. */
  day: shared(1),
  lamps: shared(0),
  /** What falls, what hangs in the air, and what lies on the ground. */
  rain: shared(0),
  snow: shared(0),
  fog: shared(0),
  cloud: shared(0),
  wet: shared(0),
  cover: shared(0),
  /** Strength of the wind, and 1 during a flash of lightning. */
  wind: shared(0),
  flash: shared(0),
};

/** Repeatable noise in [0, 1) for a pattern cell. */
export const cellNoise = (cell: Node): Node => fract(sin(cell.x.mul(12.9898).add(cell.y.mul(78.233))).mul(43758.5453));

/** 1 inside the range and 0 outside it. */
export const within = (value: Node, low: Node, high: Node): Node => step(low, value).mul(step(value, high));

/** Clock that moves in a number of steps for each second. */
export const ticks = (rate: number): Node => floor(inkTime.mul(rate)).div(rate);

/**
 * Light of the sun at a point: 0 in a shadow, else 1. The shader compares the depths itself, because the graphics driver
 * of the iPhone simulator has a fault in its own comparison and puts the whole city in the shadow.
 */
export const sunlit: Node = (Fn as Node)(({ depthTexture, shadowCoord }: Node) => {
  depthTexture.compareFunction = null;
  return step(shadowCoord.z, texture(depthTexture, shadowCoord.xy).x);
});
