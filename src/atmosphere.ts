// What is between the player and the city, for the ink pass: the sky, fog, rain and snow, and the mirror image on water and wet stone.
import {
  Break, If, Loop, abs, atan, clamp, cos, cross, exp, float, floor, fract, max, min, mix, mod, mx_noise_float, screenCoordinate, screenSize, screenUV, select, sin, smoothstep, step,
  vec2, vec3, vec4,
} from 'three/tsl';
import { air, cellNoise, inkTime, ticks, view, within } from './shade';
import type { Node } from './shade';

/** Radius of the sun and of the moon, as an angle; both are larger than the real ones, as in a picture book. */
const DISC = 0.05;

/** Direction from the eye through this pixel, one metre deep. */
export const ray = (): Node => {
  const at: Node = screenUV.sub(0.5).mul(vec2(2, -2)).mul(vec2(screenSize.x.div(screenSize.y), 1)).mul(view.fov.div(2).tan());
  return view.turn.mul(vec4(at, -1, 0)).xyz;
};

/** This pixel on a sheet that turns with the world, so that falling things stay in their place when the player looks around. */
const onSheet = (): Node => floor(screenCoordinate.xy).add(vec2(view.yaw.negate(), view.pitch).mul(screenSize.y.div(view.fov)));

/** Sun with rays, or moon with a shadow side: the paper part, and 1 on the disc with its ring of ink. */
const disc = (look: Node, centre: Node, moon: boolean): Node => {
  const right: Node = cross(vec3(0, 1, 0), centre).normalize();
  const p = vec2(look.dot(right), look.dot(cross(centre, right))).div(DISC).toVar();
  const before = step(0.5, look.dot(centre));
  const r: Node = p.length().toVar();
  const line = view.pixel.div(DISC).mul(1.5);
  if (moon) {
    const shadow = step(p.sub(vec2(0.42, 0.14)).length(), 0.92);
    const crater = (x: number, y: number, size: number): Node => step(abs(p.sub(vec2(x, y)).length().sub(size)), line.mul(0.6));
    const marks = max(crater(-0.62, 0.2, 0.15), max(crater(-0.42, -0.5, 0.2), crater(-0.75, -0.2, 0.08)));
    const rim = step(abs(r.sub(1)), line.mul(0.5));
    return vec2(max(shadow.oneMinus().mul(marks.oneMinus()), rim), step(r, 1).mul(before));
  }
  const spoke: Node = step(0.5, fract(atan(p.y, p.x).mul(16 / (2 * Math.PI))));
  const paper: Node = max(step(r, float(1).sub(line)), step(1.12, r).mul(within(r, 1.3, 1.7).mul(spoke).oneMinus()));
  return vec2(paper, step(r, 1.8).mul(before));
};

/** Stars in cells of 38 pixels. */
const stars = (): Node => {
  const p = onSheet().div(38);
  const cell = floor(p);
  const n = cellNoise(cell);
  const off = abs(fract(p).sub(vec2(n, fract(n.mul(7.3))).mul(0.8).add(0.1)).mul(38)).toVar();
  const large = step(0.9, n).mul(step(0.12, fract(n.mul(91).add(ticks(2).mul(0.37)))));
  const point: Node = step(max(off.x, off.y), 0.6);
  const beams = step(min(off.x, off.y), 0.5).mul(step(max(off.x, off.y), 2.6)).mul(large);
  return max(point.mul(step(0.35, n)), beams);
};

/** Lightning: a bent line from the clouds to the horizon. */
const bolt = (azimuth: Node, height: Node): Node => {
  const seed = floor(inkTime.div(3));
  const bend = (size: number): Node => {
    const p = height.mul(size);
    return mix(cellNoise(vec2(floor(p), seed)), cellNoise(vec2(floor(p).add(1), seed)), fract(p)).sub(0.5);
  };
  // The bolt is always in the picture, because it lasts for a moment only.
  const at = view.yaw.add(cellNoise(vec2(seed, 3)).sub(0.5).mul(0.7)).add(bend(22).mul(0.12)).add(bend(70).mul(0.03));
  return step(abs(azimuth.sub(at)), view.pixel.mul(1.6)).mul(step(0, height));
};

/** Engraved sky: ruled lines that close up with height and get thicker in the dark, clouds that the lines go around, and the lights of the sky. */
export const sky = (at: Node): Node => {
  const aspect = screenSize.x.div(screenSize.y);
  const azimuth = view.yaw.sub(screenUV.x.sub(0.5).mul(aspect).mul(view.fov)).toVar();
  const height: Node = float(0.5).sub(screenUV.y).mul(view.fov).sub(view.pitch).toVar();
  const drift = ticks(6).mul(air.wind).mul(0.03);
  const bank = (lift: number): Node => {
    const p = vec3(cos(azimuth).mul(3.4).add(drift), height.add(lift).mul(10), sin(azimuth).mul(3.4));
    return mx_noise_float(p).add(mx_noise_float(p.mul(2.7)).mul(0.45)).add(mx_noise_float(p.mul(6.5)).mul(0.2))
      .sub(smoothstep(0.2, 0.6, height).mul(0.5)).sub(smoothstep(0.07, 0.0, height).mul(0.6)).sub(0.08).add(air.cloud.mul(0.5));
  };
  const cloud = bank(0).toVar();
  const above = bank(0.035).toVar();
  const look = ray().normalize().toVar();
  const night = air.day.oneMinus().toVar();

  // A low sun keeps the sky light around it and along the horizon.
  const low = exp(abs(air.sun.y).mul(-5)).mul(night);
  const blaze = look.dot(air.sun).mul(0.5).add(0.5).pow(3).mul(exp(max(height, 0).mul(-3))).mul(low).mul(1.9);
  const dark = clamp(night.mul(1.2).sub(blaze).add(air.cloud.mul(0.3)), 0, 1).mul(air.flash.mul(0.8).oneMinus()).toVar();
  const gap = mix(mix(float(8), 4, step(0.16, height)), 2, step(0.42, height)).toVar();
  const clear: Node = step(max(1, gap.mul(dark)), mod(at.y, gap)).toVar();
  clear.assign(max(clear, stars().mul(step(0.8, dark)).mul(step(0.02, height))));
  const sun = disc(look, air.sun, false);
  const moon = disc(look, air.sun.negate(), true);
  clear.assign(mix(clear, sun.x, sun.y.mul(step(-0.06, air.sun.y))));
  clear.assign(mix(clear, moon.x, moon.y.mul(step(0.3, night))));

  const rim = step(abs(cloud), cloud.fwidth().mul(0.7));
  // The belly of a cloud has the cloud above it.
  const belly = step(0.16, above.sub(cloud)).mul(step(mod(at.y.add(at.x), 4), 0.5));
  // A cloud full of rain gets more strokes, and a cloud at night is ink with a light rim.
  const heavy = step(mod(at.y.add(at.x), 4), air.cloud.mul(2.6).sub(0.5)).mul(step(0.02, cloud.sub(above).add(cloud)));
  const puff = float(1).sub(max(max(rim, belly), heavy));
  const shaded = max(rim, step(0.22, above.sub(cloud)).mul(step(mod(at.y.add(at.x), 4), 0.5)));
  const drawn = mix(clear, mix(puff, shaded, step(0.62, dark)), step(0, cloud));
  return max(drawn, bolt(azimuth, height).mul(air.flash));
};

/** Part of the light that fog swallows on the way from a place, at a distance in metres. */
export const haze = (distance: Node, height: Node): Node => {
  const thick = air.fog.mul(air.fog).mul(0.022).add(air.rain.add(air.snow).mul(0.0022));
  return exp(distance.mul(thick).negate()).oneMinus().mul(exp(max(height.sub(6), 0).mul(-0.02)));
};

/** Tone of the fog: nearly paper by day, and nearly ink at night. */
export const hazeTone = (): Node => mix(0.1, 0.93, air.day);

/** One layer of rain: streaks in columns, as 1 on the light side and -1 on the dark side of a streak. */
const streaks = (p: Node, column: number, length: number, speed: number): Node => {
  const x = p.x.add(p.y.mul(air.wind).mul(0.3));
  const n = cellNoise(vec2(floor(x.div(column)), column));
  const run = p.y.div(length).sub(ticks(24).mul(speed)).sub(n.mul(17));
  const on = step(air.rain.mul(0.55).oneMinus(), cellNoise(vec2(floor(x.div(column)), floor(run)))).mul(step(fract(run), 0.42));
  const inside = mod(x, column);
  return on.mul(step(inside, 1).sub(step(inside, 2).mul(step(1, inside))));
};

/** One layer of snow: flakes in cells that fall and sway, as 1 on a flake and -1 on its ring of ink. */
const flakes = (p: Node, cell: number, size: number, speed: number): Node => {
  const q = vec2(p.x.add(p.y.mul(air.wind).mul(0.2)).add(sin(ticks(12).mul(0.8).add(p.y.div(90))).mul(7)), p.y.sub(ticks(12).mul(speed))).div(cell);
  const n = cellNoise(floor(q).add(cell));
  const off = fract(q).sub(vec2(n, fract(n.mul(9.1))).mul(0.6).add(0.2)).mul(cell).length();
  const on = step(air.snow.mul(0.75).oneMinus(), fract(n.mul(5.3)));
  return on.mul(step(off, size).mul(2).sub(step(off, size + 1)));
};

/** Draws the rain and the snow over a finished pixel; each layer is behind the things that are nearer than it. */
export const fall = (shade: Node, distance: Node): void => {
  const layer = (drops: Node, near: number): void => {
    const sign = drops.mul(step(near, distance)).toVar();
    shade.assign(select(sign.greaterThan(0.5), 1, select(sign.lessThan(-0.5), 0, shade)));
  };
  If(air.rain.greaterThan(0.02), () => {
    const p = onSheet().toVar();
    layer(streaks(p, 13, 34, 26), 12);
    layer(streaks(p, 29, 62, 22), 5);
    layer(streaks(p, 61, 110, 18), 2);
  });
  If(air.snow.greaterThan(0.02), () => {
    const p = onSheet().toVar();
    layer(flakes(p, 19, 0.8, 70), 14);
    layer(flakes(p, 43, 1.6, 110), 5);
    layer(flakes(p, 97, 2.6, 170), 2);
  });
};

/** Rings that raindrops make on water, 1 on a ring and 0 off it. */
export const rings = (place: Node, distance: Node): Node => {
  const p = place.xz.div(0.9);
  const age = fract(inkTime.mul(1.4).add(cellNoise(floor(p)).mul(9)));
  const beat = floor(age.mul(5)).div(5);
  const off = fract(p).sub(0.5).length();
  return step(abs(off.sub(beat.mul(0.42))), view.pixel.mul(distance).mul(0.7)).mul(step(distance, 26)).mul(step(cellNoise(floor(p).add(7)), air.rain));
};

/**
 * Mirror image on a flat surface: follows the ray from the surface through the picture until it goes behind something.
 * It gives the tone at that place and 1, or 0 and 0 when it meets nothing. Things outside of the picture have no mirror image.
 */
export const mirror = (place: Node, way: Node, trace: Node, toneOf: (at: Node) => Node): Node => {
  const found: Node = vec2(0).toVar();
  // A different first step for each pixel turns the steps of the search into grain.
  const reach: Node = fract(screenCoordinate.x.mul(0.5).add(screenCoordinate.y.mul(0.25))).mul(0.12).add(0.3).toVar();
  Loop(20, () => {
    const spot = view.project.mul(vec4(place.add(way.mul(reach)), 1)).toVar();
    const at = spot.xy.div(spot.w).mul(vec2(0.5, -0.5)).add(0.5).toVar();
    If(at.x.lessThan(0).or(at.x.greaterThan(1)).or(at.y.lessThan(0)).or(at.y.greaterThan(1)), () => { Break(); });
    const hit = trace.sample(at).level(0).toVar();
    const gap = spot.w.sub(hit.w);
    If(abs(hit.z).greaterThan(0.01).and(gap.greaterThan(0.05)).and(gap.lessThan(reach.mul(0.5).add(0.5))), () => {
      found.assign(vec2(toneOf(at), 1));
      Break();
    });
    reach.mulAssign(1.29);
  });
  return found;
};
