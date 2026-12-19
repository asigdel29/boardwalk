// Surface engraving: one procedural material that draws every pattern of the world from a few numbers per vertex.
import { InstancedMesh, MeshLambertNodeMaterial } from 'three/webgpu';
import type { BufferGeometry } from 'three/webgpu';
import {
  Fn, If, abs, attribute, clamp, exp2, float, floor, fract, log2, fwidth, length, max, min, mix, mod, mx_noise_float, normalGeometry, normalView, normalWorld, positionGeometry,
  positionWorld, select, sin, smoothstep, sqrt, step, texture, uv, vec2, vec3,
} from 'three/tsl';
import { P } from './kit';
import type { Kit } from './kit';
import { air, cellNoise, inkTime, ticks, view, within } from './shade';
import type { Node } from './shade';
import { signTexture } from './signs';

/** One-pixel lines at whole numbers of c; far lines melt into an even grey that the dither can show. */
const rule = (c: Node, width: Node): Node => {
  const distance = abs(fract(c.add(0.5)).sub(0.5));
  return mix(step(distance, width.mul(0.5)), 0.16, smoothstep(0.15, 0.28, width));
};

/** Short dashes strewn over a surface: 1 on a dash and 0 off it. */
const flecks = (p: Node, width: Node, size: [number, number], density: Node | number): Node => {
  const c = p.div(vec2(...size));
  const w = width.div(vec2(...size));
  const cell = floor(c);
  const f: Node = fract(c);
  const noise = cellNoise(cell);
  const dash = step(abs(f.y.sub(0.5)), max(0.1, w.y.mul(0.5)))
    .mul(step(f.x, noise.mul(7.3).fract().mul(0.6).add(0.3)))
    .mul(step(float(1).sub(density), noise));
  return mix(dash, float(density).mul(0.25), smoothstep(0.4, 0.8, max(w.y, w.x)));
};

/** Leaf marks: one small hanging arc in each cell, 1 on the stroke and 0 off it. */
const leafMarks = (c: Node, width: Node, density: Node): Node => {
  const cell = floor(c);
  const n = cellNoise(cell);
  const q = fract(c).sub(vec2(n.mul(0.3).add(0.35), fract(n.mul(7.7)).mul(0.24).add(0.5))).toVar();
  const ring = abs(length(q.mul(vec2(1, 1.25))).sub(0.3));
  return step(ring, max(0.05, width.mul(0.6))).mul(step(q.y, fract(n.mul(3.3)).mul(0.2).sub(0.02))).mul(step(fract(n.mul(13.7)), density));
};

/** Thin wandering lines where a noise field crosses zero, such as the veins of marble. */
const veins = (field: Node, px: Node, steepness: number): Node => step(abs(field), px.mul(steepness));

/** Light in a room, from 0 to 1: more lamps burn when the night gets darker. */
const roomLight = (n: Node): Node => step(fract(n.mul(53.7)), air.lamps.mul(0.6));

/** Content of a window and its light, as a pair: q is metres from the middle of the sill line, n picks what is behind the glass. */
const glass = (q: Node, n: Node, half: number, top: number): Node => {
  const m = fract(n.mul(17.31));
  const height = q.y.div(top);
  // Reflections: one broad and one thin diagonal stroke.
  const slant = fract(q.x.add(q.y).mul(0.75).add(m));
  const shine = max(within(slant, 0.1, 0.24), within(slant, 0.3, 0.35)).mul(step(m, 0.6));
  const blind = step(0.42, height).mul(step(0.45, fract(q.y.div(0.1))));
  const drape = step(float(0.22).add(float(1).sub(height).mul(0.12)), abs(q.x).div(half * 2))
    .mul(step(0.3, fract(q.x.div(0.075))));
  // A person in a lit room.
  const head = step(length(q.sub(vec2(m.sub(0.5).mul(0.3), top * 0.5))), 0.13);
  const body = step(length(q.sub(vec2(m.sub(0.5).mul(0.3), top * 0.12)).mul(vec2(1, 0.8))), 0.26);
  const room = float(1).sub(max(head, body));
  // A pot plant on the sill.
  const plant = max(step(length(q.sub(vec2(0.12, 0.36)).mul(vec2(1, 0.8))), 0.16), within(q.x, 0.03, 0.21).mul(step(q.y, 0.18)));
  const day = select(n.lessThan(0.3), shine,
    select(n.lessThan(0.48), blind,
      select(n.lessThan(0.74), max(drape, shine.mul(step(abs(q.x), half * 0.5))),
        select(n.lessThan(0.86), max(plant, shine), room))));
  // A lamp in the room shows who is at home, between the drapes and before the plants.
  const night = min(room, max(drape, plant).mul(step(m, 0.7)).oneMinus());
  const lamp = roomLight(n);
  return vec2(mix(day, night, lamp), lamp.mul(night));
};

/**
 * Highlight of the sun or the moon on a smooth surface: the GGX lobe with the Fresnel part of Schlick.
 * The roughness is from 0 to 1, and the normal may carry ripples.
 */
const gloss = (normal: Node, roughness: number): Node => {
  const way = view.eye.sub(positionWorld).normalize();
  const half = way.add(air.way).normalize();
  const a = roughness ** 4;
  const facing = max(normal.dot(half), 0);
  const lobe = float(a).div(facing.mul(facing).mul(a - 1).add(1).pow2().mul(Math.PI));
  const fresnel = float(0.04).add(max(way.dot(half), 0).oneMinus().pow(5).mul(0.96));
  return lobe.mul(fresnel).div(4);
};

/** Draws the surface: the tone from 0 for ink to 1 for paper, and the part of it that shines by itself. */
const engrave = (): Node => {
  const ink: Node = attribute('ink', 'vec4');
  const kind: Node = ink.x.mul(64).round().toVar();
  const tone: Node = ink.y;
  const p: Node = uv().toVar();
  const w: Node = fwidth(p).toVar();
  const px: Node = max(w.x, w.y).toVar();
  const ground: Node = positionGeometry.xz.toVar();
  const gw: Node = fwidth(ground).toVar();
  const gpx: Node = max(gw.x, gw.y).toVar();
  const body: Node = positionGeometry;
  const bpx: Node = length(fwidth(body)).toVar();
  // Letters of a sign, 1 on a letter; a texture must be read outside of the branches.
  const letters: Node = smoothstep(0.35, 0.6, texture(signTexture, p).x).toVar();
  const out: Node = tone.toVar();
  const glow: Node = float(0).toVar();
  const is = (id: number): Node => kind.equal(id);
  // Grime gathers where a wall meets the ground.
  const foot: Node = float(1).sub(smoothstep(0.05, 1.5, p.y)).mul(0.3).toVar();

  If(is(P.brick), () => {
    const size = vec2(0.64, 0.27);
    const row = p.y.div(size.y);
    const column = p.x.div(size.x).add(mod(floor(row), 2).mul(0.5));
    const n = cellNoise(vec2(floor(column), floor(row)));
    const lines = max(rule(row, w.y.div(size.y)), rule(column, w.x.div(size.x)));
    const hatch = step(fract(p.x.add(p.y).div(0.085)), 0.45).mul(within(n, 0.8, 0.88));
    const dark = step(0.88, n).mul(0.55);
    // The engraver leaves some of the wall blank.
    const bare = smoothstep(0.12, 0.2, mx_noise_float(vec3(p.mul(0.45), 3))).mul(0.85);
    const detail = float(1).sub(smoothstep(0.05, 0.1, px));
    const course = float(1).sub(lines.mul(float(1).sub(bare)));
    out.assign(tone.mul(course).mul(float(1).sub(max(dark, hatch.mul(detail)))).sub(foot));
  }).ElseIf(is(P.ashlar), () => {
    const size = vec2(1.15, 0.58);
    const row = p.y.div(size.y);
    const column = p.x.div(size.x).add(mod(floor(row), 2).mul(0.5));
    const f = fract(vec2(column, row));
    const n = cellNoise(vec2(floor(column), floor(row)));
    const lines = max(rule(row, w.y.div(size.y)), rule(column, w.x.div(size.x)));
    const near = float(1).sub(smoothstep(0.03, 0.06, px));
    // Worn lower and right edge of each block.
    const shade = max(within(f.y, 0.05, 0.16), within(f.x, 0.88, 0.95)).mul(0.55).mul(near);
    const pits = flecks(p.add(n.mul(9)), w, [0.17, 0.07], 0.2).mul(step(n, 0.55)).mul(near);
    const dark = step(0.86, n).mul(0.4);
    out.assign(tone.mul(float(1).sub(lines)).mul(float(1).sub(max(max(shade, pits), dark))).sub(foot));
  }).ElseIf(is(P.windows).or(is(P.arcade)), () => {
    const c = vec2(p.x.div(1.6).add(0.5), p.y.div(2.4));
    const cell = floor(c);
    const q = vec2(fract(c.x).sub(0.5).mul(1.6), fract(c.y).mul(2.4)).toVar();
    const n = cellNoise(cell.add(floor(ground.mul(0.02))));
    const side = abs(q.x);
    const curve = (radius: number): Node => sqrt(max(0, float(radius * radius).sub(q.x.mul(q.x)))).add(1.55);
    const round = is(P.arcade);
    const frameTop = select(round, curve(0.54), 2.05);
    const glassTop = select(round, curve(0.42), 1.93);
    const frame = step(side, 0.54).mul(within(q.y, 0.6, frameTop));
    const border = max(step(abs(side.sub(0.54)), w.x.mul(0.5)).mul(within(q.y, 0.6, frameTop)), step(abs(q.y.sub(frameTop)), w.y.mul(0.5)).mul(step(side, 0.56)));
    const opening = step(side, 0.42).mul(within(q.y, 0.72, glassTop));
    const bars = max(step(side, max(0.025, w.x.mul(0.5))), step(abs(q.y.sub(1.4)), max(0.025, w.y.mul(0.5))));
    const room = glass(q.sub(vec2(0, 0.72)), n, 0.42, 1.2);
    const inside = max(room.x, bars);
    const sill = step(side, 0.64).mul(within(q.y, 0.46, 0.6));
    const under = step(side, 0.6).mul(within(q.y, 0.36, 0.46));
    const key = step(side, 0.1).mul(within(q.y, frameTop, frameTop.add(0.2)));
    const light = step(0.12, tone);
    const courses = max(rule(c.y, w.y.div(2.4)), step(abs(q.y.sub(0.16)), w.y.mul(0.5)));
    const speckle = flecks(p, w, [0.5, 0.12], 0.1);
    const wall = mix(speckle, tone.mul(float(1).sub(courses)).sub(speckle.mul(0.8)), light).toVar();
    wall.assign(mix(wall, mix(0, wall, 0.2), under));
    wall.assign(mix(wall, 1, max(max(sill, key), frame)));
    wall.assign(mix(wall, 0, border));
    const fine = mix(wall, inside, opening);
    const simple = mix(tone, float(1).sub(tone), step(side, 0.43).mul(within(q.y, 0.67, 2.0)));
    const reach = w.x.div(1.6).toVar();
    const middle = mix(fine, simple, smoothstep(0.045, 0.07, reach));
    out.assign(mix(middle, mix(tone, float(1).sub(tone), 0.3), smoothstep(0.3, 0.6, reach)));
    const open = step(side, 0.43).mul(within(q.y, 0.67, 2.0));
    glow.assign(mix(mix(room.y.mul(opening).mul(bars.oneMinus()), roomLight(n).mul(open), smoothstep(0.045, 0.07, reach)), 0, smoothstep(0.3, 0.6, reach)));
  }).ElseIf(is(P.pane), () => {
    const room = glass(p, fract(abs(ink.z).mul(97.31)), 0.42, 1.15);
    out.assign(room.x);
    glow.assign(room.y);
  }).ElseIf(is(P.lantern), () => {
    out.assign(1);
    glow.assign(step(0.02, air.lamps));
  }).ElseIf(is(P.shingle), () => {
    const size = vec2(0.46, 0.42);
    const row = p.y.div(size.y);
    const column = p.x.div(size.x).add(mod(floor(row), 2).mul(0.5));
    const f = fract(vec2(column, row));
    const across = f.x.sub(0.5).mul(2);
    // Each tile hangs down as a round scale.
    const lip = f.y.sub(across.mul(across).mul(0.5));
    const scale = step(abs(lip), max(0.06, w.y.div(size.y).mul(0.6)));
    const seam = step(abs(across).oneMinus().abs(), w.x.div(size.x)).mul(step(0.45, f.y));
    const n = cellNoise(vec2(floor(column), floor(row)));
    const shade = tone.add(step(0.86, n).mul(0.35)).sub(step(n, 0.12).mul(0.25));
    const far = smoothstep(0.16, 0.3, max(w.y.div(size.y), w.x.div(size.x)));
    const lines = max(scale, seam);
    // Slate that is nearly black shows its edges in white.
    out.assign(mix(select(tone.lessThan(0.3), max(shade, lines.mul(0.8)), shade.mul(float(1).sub(lines))), tone.mul(0.75).add(0.08), far));
  }).ElseIf(is(P.stripes), () => {
    const c = p.x.div(0.7);
    const f = fract(c);
    const pin = step(abs(f.sub(0.25)), max(0.035, w.x));
    out.assign(mix(max(step(0.5, f), pin), 0.5, smoothstep(0.2, 0.5, w.x.div(0.7))));
  }).ElseIf(is(P.darkMarble), () => {
    const q = vec2(ground.x.add(ground.y.mul(0.6)).add(body.y), ground.y.add(body.y.mul(2)));
    const bend = mx_noise_float(vec3(q.mul(vec2(0.35, 0.6)), 1));
    const strokes = flecks(q.add(vec2(0, bend.mul(0.9))), max(gw, w), [0.9, 0.24], 0.42);
    const cloud = smoothstep(-0.15, 0.25, mx_noise_float(vec3(q.mul(0.28), 7)));
    out.assign(max(strokes.mul(cloud), veins(bend.sub(0.05), gpx.add(px), 0.5).mul(float(1).sub(smoothstep(0.1, 0.2, gpx)))).add(gloss(normalWorld, 0.3)));
  }).ElseIf(is(P.lightMarble), () => {
    const q = vec3(ground.x.sub(body.y.mul(0.5)), body.y.mul(0.8), ground.y);
    const field = mx_noise_float(q.mul(0.42)).add(mx_noise_float(q.mul(1.5)).mul(0.28));
    const thin = float(1).sub(smoothstep(0.08, 0.16, gpx.add(px).mul(0.5)));
    const line = max(veins(field, gpx.add(px), 0.3), veins(field.sub(0.19), gpx.add(px), 0.3).mul(step(0, mx_noise_float(q.mul(0.9)))));
    const dust = flecks(q.xz, max(gw, w), [0.5, 0.2], 0.05);
    out.assign(tone.sub(max(line, dust).mul(thin)));
  }).ElseIf(is(P.cobble), () => {
    // The road is a chessboard; tone 0.5 marks the pavement with smaller slabs.
    const size = select(tone.lessThan(0.6), float(1), float(2)).toVar();
    const c = ground.div(size);
    const cw = gw.div(size);
    const cell: Node = floor(c);
    const f: Node = fract(c);
    const odd = mod(cell.x.add(cell.y), 2);
    const n = cellNoise(cell);
    const lines = max(rule(c.x, cw.x), rule(c.y, cw.y));
    const setts = max(rule(c.x.mul(4).add(mod(floor(c.y.mul(4)), 2).mul(0.5)), cw.x.mul(4)), rule(c.y.mul(4), cw.y.mul(4)));
    const rim = max(abs(f.x.sub(0.5)), abs(f.y.sub(0.5)));
    const inset = step(abs(rim.sub(0.4)), max(cw.x, cw.y).mul(0.5));
    const diamond = step(abs(abs(f.x.sub(0.5)).add(abs(f.y.sub(0.5))).sub(0.3)), max(cw.x, cw.y).mul(0.7));
    const crack = veins(mx_noise_float(vec3(ground.mul(0.8), 2)), gpx, 0.5).mul(step(0.7, fract(n.mul(5.7))));
    const near = float(1).sub(smoothstep(0.05, 0.09, gpx));
    const road = tone.greaterThan(0.6);
    const ornament = select(road, select(n.lessThan(0.22), setts, select(n.lessThan(0.34), max(inset, diamond), crack)), crack.mul(step(0.5, n)));
    const base = select(road, mix(float(1), 0.84, odd), mix(float(1), 0.94, odd));
    out.assign(base.mul(float(1).sub(max(lines, ornament.mul(near)))));
  }).ElseIf(is(P.water), () => {
    // Ripples are short pieces of contour lines in a noise field that moves in steps.
    const drift = ticks(4);
    const q = vec3(ground.x.mul(0.42), drift.mul(0.12), ground.y.mul(0.42));
    const swell = mx_noise_float(q);
    const pieces = mx_noise_float(vec3(ground.mul(0.31), 9));
    const line = veins(swell.sub(0.12), gpx, 0.42).mul(step(0.02, pieces));
    const echo = veins(swell.sub(0.24), gpx, 0.36).mul(step(0.2, pieces));
    // The sun and the moon lay a path of glints on the waves.
    const path = clamp(gloss(normalWorld, 0.42), 0, 0.8).toVar();
    const glint = flecks(ground.add(vec2(drift.mul(0.3), 0)), gw, [2.6, 0.5], path.mul(0.6).add(0.05));
    const rough = mx_noise_float(vec3(ground.mul(0.025), 3)).mul(0.06).add(0.07);
    out.assign(mix(max(max(line, echo), glint), rough.add(path.mul(0.5)), smoothstep(0.12, 0.4, gpx)));
    glow.assign(glint.mul(step(0.12, path)).mul(air.day.oneMinus()));
  }).ElseIf(is(P.foam), () => {
    // uv.y runs from the shore out to sea.
    const drift = ticks(3);
    const wave = mx_noise_float(vec3(ground.mul(0.8), drift.mul(0.25))).mul(0.45);
    const at = p.y.add(wave);
    const front = within(at, 0.42, float(0.5).add(gpx));
    const second = within(at, 0.85, float(0.88).add(gpx)).mul(step(0, mx_noise_float(vec3(ground.mul(1.7), 5))));
    out.assign(max(step(at, 0.12), max(front, second)));
  }).ElseIf(is(P.planks), () => {
    const c = p.x.div(0.42);
    const board = floor(c);
    const n = cellNoise(vec2(board, 3));
    const joint = rule(p.y.div(2.6).add(n), w.y.div(2.6));
    const near = float(1).sub(smoothstep(0.03, 0.06, px));
    const grain = flecks(vec2(p.y.add(n.mul(5)), p.x), vec2(w.y, w.x), [0.7, 0.1], 0.22).mul(near);
    out.assign(tone.mul(float(1).sub(max(rule(c, w.x.div(0.42)), max(joint, grain)))).sub(step(0.8, n).mul(0.25).mul(near)));
  }).ElseIf(is(P.grass), () => {
    const near = float(1).sub(smoothstep(0.06, 0.12, gpx));
    const blades = flecks(ground.yx, gw.yx, [0.42, 0.16], 0.26);
    const bloom = step(length(fract(ground.div(0.9)).sub(0.5).add(cellNoise(floor(ground.div(0.9))).sub(0.5).mul(0.5))), 0.07)
      .mul(step(0.86, cellNoise(floor(ground.div(0.9)).add(4)))).mul(near);
    const patch = smoothstep(-0.2, 0.3, mx_noise_float(vec3(ground.mul(0.35), 0))).mul(0.2);
    out.assign(max(tone.sub(patch).sub(blades), bloom));
  }).ElseIf(is(P.siding), () => {
    const c = p.y.div(0.32);
    const row = floor(c);
    const joint = rule(p.x.div(2.2).add(cellNoise(vec2(row, 1))), w.x.div(2.2)).mul(0.9);
    const under = step(fract(c), 0.16).mul(0.4);
    const near = float(1).sub(smoothstep(0.04, 0.08, px));
    out.assign(tone.mul(float(1).sub(max(rule(c, w.y.div(0.32)), max(joint, under).mul(near)))).sub(foot));
  }).ElseIf(is(P.leaves), () => {
    // The lit side stays blank, the middle carries black leaf marks, and the folds are ink with white marks.
    const n = abs(normalGeometry);
    const flat = select(n.y.greaterThan(0.7), body.xz, select(n.x.greaterThan(n.z), body.zy, body.xy));
    const cell = exp2(clamp(floor(log2(bpx.div(0.022))), 0, 2)).mul(0.24).toVar();
    const q = flat.div(cell);
    const wide = bpx.div(cell).mul(0.7);
    const shade = mx_noise_float(body.mul(1.5)).mul(0.5).add(float(0.46).sub(normalView.y.mul(0.42)).add(normalView.x.mul(0.2))).toVar();
    const density = smoothstep(0.1, 0.55, shade);
    const marks = max(leafMarks(q, wide, density), leafMarks(q.add(vec2(0.5, 0.37)), wide, density.mul(0.8)));
    const fold = step(0.7, shade);
    const fine = mix(float(1).sub(marks), marks, fold);
    out.assign(tone.mul(mix(fine, float(1).sub(smoothstep(0.2, 0.95, shade).mul(0.75)), smoothstep(0.1, 0.2, bpx))));
  }).ElseIf(is(P.checker), () => {
    const c: Node = floor(p.div(0.4).add(0.001));
    out.assign(mix(mod(c.x.add(c.y), 2), 0.5, smoothstep(0.35, 0.7, max(w.x, w.y).div(0.4))));
  }).ElseIf(is(P.frieze), () => {
    // Groups of three bars between rosettes, over a row of dentils.
    const c = p.x.div(0.9);
    const f = fract(c).mul(0.9);
    const bars = step(f, 0.36).mul(step(0.45, fract(f.div(0.12)))).mul(within(p.y, 0.16, 0.6));
    const d = length(vec2(f.sub(0.63), p.y.sub(0.36)));
    const rose = max(within(d, 0.1, float(0.12).add(px)), step(d, 0.045));
    const dentil = step(p.y, 0.11).mul(step(0.5, fract(p.x.div(0.15))));
    const far = smoothstep(0.03, 0.07, px);
    out.assign(abs(tone.sub(mix(max(max(bars, rose), dentil), 0.3, far))));
  }).ElseIf(is(P.mail), () => {
    const size = vec2(0.085, 0.07);
    const row = p.y.div(size.y);
    const column = p.x.div(size.x).add(mod(floor(row), 2).mul(0.5));
    const f = fract(vec2(column, row));
    const ring = length(vec2(f.x.sub(0.5), f.y.sub(0.35)));
    const loop = within(ring, 0.28, float(0.42).add(w.x.div(size.x).mul(0.3)));
    out.assign(mix(abs(tone.sub(loop)), 0.5, smoothstep(0.2, 0.4, w.y.div(size.y))));
  }).ElseIf(is(P.cloth), () => {
    const c = vec2(p.x.add(p.y), p.x.sub(p.y)).div(0.3);
    const f = fract(c).sub(0.5);
    const lines = max(rule(c.x, px.mul(1.4).div(0.3)), rule(c.y, px.mul(1.4).div(0.3)));
    const star = step(abs(f.x).mul(abs(f.y)), 0.006).mul(step(length(f), 0.26));
    out.assign(mix(abs(tone.sub(max(lines, star))), mix(tone, 0.5, 0.4), smoothstep(0.03, 0.07, px)));
  }).ElseIf(is(P.ermine), () => {
    const c = vec2(p.x, p.y).div(vec2(0.16, 0.2));
    const shifted = vec2(c.x.add(mod(floor(c.y), 2).mul(0.5)), c.y);
    const f = fract(shifted).sub(0.5);
    const tail = step(abs(f.x).mul(2.4).add(abs(f.y)), 0.3);
    out.assign(mix(float(1).sub(tail), 0.88, smoothstep(0.03, 0.06, px)));
  }).ElseIf(is(P.goods), () => {
    // Shelves behind a shop window, with jars, boxes and cones.
    const c = p.div(vec2(0.42, 0.56));
    const n = cellNoise(floor(c).add(floor(ground.mul(0.1))));
    const q = fract(c).sub(vec2(0.5, 0)).mul(vec2(0.42, 0.56)).toVar();
    const jar = step(length(q.sub(vec2(0, 0.17)).mul(vec2(1, 0.8))), 0.12).add(step(abs(q.x), 0.05).mul(within(q.y, 0.25, 0.34)));
    const pack = step(abs(q.x), 0.14).mul(within(q.y, 0.06, n.mul(0.2).add(0.2))).mul(step(0.02, abs(q.y.sub(0.2))));
    const cone = step(abs(q.x), float(0.4).sub(q.y).mul(0.4)).mul(within(q.y, 0.06, 0.4));
    const item: Node = select(n.lessThan(0.28), jar, select(n.lessThan(0.6), pack, select(n.lessThan(0.82), cone, float(0))));
    const shelf = step(q.y, 0.05);
    const slant = fract(p.x.add(p.y).mul(0.5));
    const shine = within(slant, 0.1, 0.15);
    out.assign(mix(max(max(clamp(item, 0, 1), shelf), shine), 0.35, smoothstep(0.06, 0.12, px)));
    // At night the shop window is light, and the goods stand before the light.
    const lit = step(0.5, air.lamps);
    out.assign(mix(out, out.oneMinus(), lit));
    glow.assign(lit.mul(out));
  }).ElseIf(is(P.sign), () => {
    out.assign(mix(float(1).sub(letters), letters, step(tone, 0.5)));
    // White letters shine by themselves, so that shop signs stay legible in the shade.
    glow.assign(step(tone, 0.5).mul(letters));
  }).ElseIf(is(P.door), () => {
    // Two columns of raised panels.
    const q = vec2(fract(p.x.div(0.56).add(0)).sub(0.5).mul(0.56), fract(p.y.div(0.82)).sub(0.5).mul(0.82));
    const edge = max(abs(q.x).sub(0.19), abs(q.y).sub(0.3));
    const lines = max(step(abs(edge), px.mul(0.5)), step(abs(edge.add(0.06)), px.mul(0.5)));
    out.assign(mix(abs(tone.sub(lines)), tone.mul(0.8).add(0.1), smoothstep(0.03, 0.06, px)));
  }).ElseIf(is(P.metal), () => {
    const c = p.div(1.2);
    const lines = max(rule(c.x, w.x.div(1.2)), rule(c.y, w.y.div(1.2)));
    const f: Node = fract(c).mul(1.2);
    const inner = min(min(f.x, float(1.2).sub(f.x)), min(f.y, float(1.2).sub(f.y)));
    const stud = fract(p.div(0.3)).sub(0.5).mul(0.3);
    const rivet = step(length(stud), 0.035).mul(step(inner, 0.2));
    const near = float(1).sub(smoothstep(0.03, 0.06, px));
    const streak = step(0.45, mx_noise_float(vec3(p.x.mul(3), p.y.mul(0.3), 2))).mul(0.3);
    out.assign(abs(tone.sub(max(lines, rivet.mul(near)))).sub(streak).add(gloss(normalWorld, 0.4)));
  }).ElseIf(is(P.fluted), () => {
    const lines = rule(p.x.div(0.17), w.x.div(0.17));
    out.assign(tone.mul(float(1).sub(lines)));
  }).ElseIf(is(P.rock), () => {
    const q = body.mul(vec3(0.05, 0.16, 0.05));
    const strata = mx_noise_float(q).add(mx_noise_float(q.mul(3)).mul(0.4));
    out.assign(tone.sub(step(0.1, strata).mul(0.35)).sub(step(0.35, strata).mul(0.3)));
  }).ElseIf(is(P.dirt), () => {
    // Trodden earth: pebbles, cracks and wheel ruts along the second axis.
    const grit = mx_noise_float(vec3(p.mul(vec2(2.2, 1.1)), 1)).add(mx_noise_float(vec3(p.mul(6), 4)).mul(0.4)).toVar();
    const rut = step(abs(abs(p.x.add(mx_noise_float(vec3(p.y.mul(0.2), 2, 5)).mul(0.5))).sub(0.75)), 0.16);
    const tread = step(0.5, fract(p.y.div(0.16))).mul(float(1).sub(smoothstep(0.03, 0.06, px))).mul(0.5).add(0.35);
    const pebble = step(0.52, grit).mul(0.8);
    out.assign(tone.sub(step(grit, -0.28).mul(0.35)).sub(pebble).sub(rut.mul(tread)));
  }).ElseIf(is(P.steel), () => {
    // Polished plate: hard bands of light that follow the form.
    const s = normalView.y.mul(0.75).sub(normalView.x.mul(0.65));
    const white = float(1).sub(within(s, -0.5, -0.3).mul(0.9)).sub(step(s, -0.62).mul(0.45));
    const black = step(0.72, s).add(within(s, 0.48, 0.55)).add(within(s, -0.75, -0.6).mul(0.5));
    out.assign(select(tone.lessThan(0.12), black, white));
  });
  return vec2(clamp(out, 0, 1), clamp(glow, 0, 1));
};

/** Tones from this number on shine by themselves; the ink pass takes the number off again. */
export const SHINE = 2;

/**
 * Material with the engraving as its colour; the gain is a factor on the brightness. Red carries the tone, and green is full,
 * so that the lit picture has only the light in its green part. The ink pass brings the two together.
 */
function engraved(gain: number): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial();
  // The shadow pass needs only the form, so its shader leaves out the patterns.
  material.colorNode = Fn((builder: Node) => {
    if (builder.material.isShadowPassMaterial) return vec3(1);
    const drawn = engrave().toVar();
    return vec3(drawn.x.mul(gain).add(step(0.5, drawn.y).mul(SHINE)), 1, 0);
  })();
  return material;
}

/** Material for everything that moves; more than full white keeps the figures brighter than the walls behind them. */
export const inkMaterial = engraved(1.35);

/** Frame around a square: the distance to the middle of its sides, and the width and height of a side. */
export function outline(k: Kit, reach: number, w: number, h: number): void {
  const length = reach * 2 + w;
  for (const s of [-1, 1]) {
    k.box([s * reach, 0, 0], [w, h, length], P.checker, 1);
    k.box([0, 0, s * reach], [length, h, w], P.checker, 1);
  }
}

/** Mesh for many copies of one form that moves; it is always drawn, because its owner leaves out the copies that nobody sees. */
export function instances(form: BufferGeometry, room: number, castShadow = true): InstancedMesh {
  return Object.assign(new InstancedMesh(form, inkMaterial, room), { frustumCulled: false, castShadow });
}

/**
 * Material for the city. Solids that are smaller than a few pixels shrink to a point, so that distant
 * detail does not turn into noise, and loose props disappear between the camera and the hero.
 */
export const cityMaterial = engraved(1);
cityMaterial.positionNode = Fn(() => {
  const part: Node = attribute('part', 'vec4');
  const size: Node = length(part.xyz.sub(view.eye)).mul(view.pixel).mul(view.thrift);
  // Only a loose prop has a radius; it makes room when it stands between the camera and the hero.
  const radius = part.w;
  const way = view.hero.sub(view.eye);
  const along = clamp(part.xyz.sub(view.eye).dot(way).div(max(way.dot(way), 0.01)), 0, 1);
  const aside = length(part.xyz.sub(view.eye.add(way.mul(along))));
  const blocks = radius.greaterThan(0).and(along.lessThan(0.86)).and(aside.lessThan(radius.mul(0.62).add(0.35)));
  const ink: Node = attribute('ink', 'vec4');
  const tiny = size.greaterThan(ink.w).and(ink.w.lessThan(0.99));
  // Leaves go with the wind: the crown of a tree moves as one, and more at its top.
  const leaf = ink.x.mul(64).round().equal(P.leaves);
  const beat = ticks(8).mul(air.wind.mul(2).add(1));
  const bend: Node = sin(beat.add(part.x).add(part.z.mul(0.7))).add(0.6).mul(air.wind).mul(max(positionGeometry.y.sub(0.4), 0)).mul(0.05);
  const swept = positionGeometry.add(vec3(bend, 0, bend.mul(-0.4)).mul(leaf.toFloat()));
  return mix(swept, part.xyz, select(tiny.or(blocks), 1, 0));
})();
