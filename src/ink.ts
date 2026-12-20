// The 1-bit look: the pass that brings paint and light together, traces ink lines, and turns the frame into pure ink and paper.
import { NearestFilter, RGFormat, RenderPipeline, Vector2, Vector3 } from 'three/webgpu';
import type { PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import {
  Fn, If, abs, atan, attribute, diffuseColor, float, floor, fract, max, min, mix, mod, mrt, mx_noise_float, normalView, normalWorld, output, pass, positionView,
  screenCoordinate, screenSize, screenUV, select, sign, smoothstep, sqrt, step, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { fall, haze, hazeTone, mirror, ray, rings, sky } from './atmosphere';
import type { Lamps } from './lamps';
import { air, cellNoise, view } from './shade';
import type { Node } from './shade';
import { SHINE } from './surface';

/** Ordered 2x2 threshold, the seed of the classic dither matrix. */
const bayer2 = (a: Node): Node => {
  const f: Node = floor(a);
  return fract(f.x.div(2).add(f.y.mul(f.y).mul(0.75)));
};

/** Light below which the ink lines turn white, because black lines would not show. */
const GLOOM = 0.36;

/** Height in metres between the water and the land. */
const SHORE = -0.6;

/** Draws the scene, traces ink lines and reduces the frame to pure black and white. */
export class InkPass {
  /** The pass over the whole picture. */
  private readonly pipeline: RenderPipeline;
  /** Start of the dither grid in pixels, and the distance in metres at which the lines become weak. */
  private readonly anchor = uniform(new Vector2());
  private readonly fadeFrom = uniform(110);
  /** Middle of the star of a hit in picture pixels, and its size; no size means no star. */
  private readonly hit = uniform(new Vector3());

  /** Canvas, for the size of the picture. */
  private readonly canvas: HTMLCanvasElement;

  constructor(renderer: WebGPURenderer, scene: Scene, private readonly camera: PerspectiveCamera, private readonly lamps: Lamps) {
    this.canvas = renderer.domElement;
    const scenePass: Node = pass(scene, camera, { samples: 0, minFilter: NearestFilter, magFilter: NearestFilter });
    const id = attribute('ink', 'vec4').z;
    // Walls that face east or west are shaded with strokes to one side, north and south walls with strokes to the other.
    const stroke = step(0.95, abs(normalWorld.x)).add(step(0.95, abs(normalWorld.z)).mul(2));
    const trace = vec4(normalView.xy, id.add(sign(id).mul(stroke)), positionView.z.negate());
    // Paint and light stay apart until the ink pass, which knows what lies on the surface and what hangs in the air.
    scenePass.setMRT(mrt({ output: vec4(diffuseColor.x, output.y, 0, 1), trace }));
    this.pipeline = new RenderPipeline(renderer, this.compose(scenePass));
    this.pipeline.outputColorTransform = false;
  }

  /**
   * Aligns the dither grid and the sky with the camera, so that patterns turn with the world.
   * Flat is 1 in the isometric view, where no prop needs to make room for the hero.
   */
  aim(yaw: number, pitch: number, flat: number, hero: Vector3): void {
    const { camera, canvas: { height } } = this;
    const fov = (camera.fov * Math.PI) / 180;
    const perRadian = height / fov;
    const wrap = (n: number): number => ((Math.round(n) % 8) + 8) % 8;
    this.anchor.value.set(wrap(-yaw * perRadian * (1 - flat)), wrap(pitch * perRadian * (1 - flat)));
    this.fadeFrom.value = 110 + flat * 4000;
    view.yaw.value = yaw;
    view.pitch.value = pitch;
    view.fov.value = fov;
    view.turn.value.copy(camera.matrixWorld);
    view.project.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.eye.value.copy(camera.position);
    view.pixel.value = (2 * Math.tan(fov / 2)) / height;
    view.hero.value.copy(flat > 0 ? camera.position : hero).y += 1.4;
  }

  /** Shows the star of a hit at a place in the world, or no star. */
  star(at: Vector3 | null): void {
    const { value } = this.hit;
    if (!at) {
      value.z = 0;
      return;
    }
    const { camera, canvas: { width, height } } = this;
    const far = at.distanceTo(camera.position);
    value.copy(at).project(camera);
    value.set((value.x * 0.5 + 0.5) * width, (0.5 - value.y * 0.5) * height, (3.2 * height) / (2 * far * Math.tan((camera.fov * Math.PI) / 360)));
  }

  /** Draws one frame. */
  render(): void {
    this.pipeline.render();
  }

  /**
   * Covers the ground with what the weather left there: snow, water and puddles. It changes the paint in place,
   * and returns the mirror image on the surface as its tone and its strength.
   */
  private ground(paint: Node, place: Node, up: Node, way: Node, distance: Node, reflect: (bounce: Node) => Node): Node {
    const shine: Node = vec2(0).toVar();
    const flat = smoothstep(0.6, 0.85, up).toVar();
    const land = step(SHORE, place.y).toVar();
    If(air.cover.greaterThan(0.01).and(flat.greaterThan(0)).and(land.greaterThan(0)), () => {
      const drifts = mx_noise_float(place.mul(0.4)).mul(0.5).add(mx_noise_float(place.mul(1.7)).mul(0.25)).add(0.5);
      const prints = step(0.975, cellNoise(floor(place.xz.mul(4)))).mul(step(distance, 40)).mul(0.6);
      paint.assign(mix(paint, prints.oneMinus(), step(air.cover.mul(1.25).oneMinus(), drifts).mul(step(0.5, flat))));
    });
    const soaked = flat.mul(land).mul(step(place.y, 2)).mul(air.wet).toVar();
    const water = flat.mul(land.oneMinus()).toVar();
    If(max(soaked, water).greaterThan(0.05), () => {
      const puddle = smoothstep(0.08, 0.16, mx_noise_float(vec3(place.xz.mul(0.16), 4)).add(soaked.mul(0.2)).sub(0.1)).mul(soaked).toVar();
      const ring = rings(place, distance).mul(max(puddle, water)).toVar();
      const swell = mx_noise_float(vec3(place.xz.mul(0.9), air.wind)).mul(water.mul(0.05).add(0.012)).add(ring.mul(0.05));
      const seen = reflect(vec3(way.x.add(swell), way.y.negate(), way.z.add(swell)).normalize()).toVar();
      // The flatter the view, the more a surface sends back (Schlick).
      const fresnel = way.normalize().y.abs().oneMinus().pow(5).mul(0.96).add(0.04);
      paint.mulAssign(soaked.mul(0.45).oneMinus());
      const open = mix(0.06, 0.9, air.day).mul(water.oneMinus());
      const strength: Node = max(puddle.mul(0.75), soaked.mul(fresnel)).mul(0.9).add(water.mul(seen.y).mul(0.6));
      const tone: Node = max(mix(open, seen.x, seen.y), ring);
      const part: Node = min(max(strength, ring), 1);
      shine.assign(vec2(tone, part));
    });
    return shine;
  }

  /** Builds the full-screen shader. */
  private compose(scenePass: Node): Node {
    const colour = scenePass.getTextureNode('output');
    const trace = scenePass.getTextureNode('trace');
    const depth = scenePass.getTextureNode('depth');
    // Paint and light are two numbers. The format of the trace is a copy of this one, so the change comes after it.
    colour.value.format = RGFormat;
    const SKY = 9999;

    // Each sample is (normal.x, normal.y, id and stroke, distance); the sky counts as one far surface.
    const sampleAt = (dx: number, dy: number): Node => {
      const at = screenUV.add(vec2(dx, dy).div(screenSize));
      const t = trace.sample(at);
      return mix(t, vec4(0, 0, 0, SKY), step(1, depth.sample(at).x)).toVar();
    };
    const normalOf = (t: Node): Node => vec3(t.xy, sqrt(max(0, float(1).sub(t.xy.dot(t.xy)))));
    const idOf = (t: Node): Node => sign(t.z).mul(fract(abs(t.z)));
    /** Tone of a place in the picture for a mirror image. */
    const toneAt = (at: Node): Node => {
      const { x, y } = colour.sample(at).level(0);
      return select(x.greaterThan(SHINE - 0.1), 1, min(x.mul(y), 1));
    };

    return Fn(() => {
      const here = sampleAt(0, 0);
      const left = sampleAt(-1, 0);
      const right = sampleAt(1, 0);
      const up = sampleAt(0, -1);
      const down = sampleAt(0, 1);
      const size = here.w.mul(view.pixel);
      const edge: Node = float(0).toVar();
      const outline: Node = float(0).toVar();

      // A line belongs to the nearer surface, or to the right and lower pixel at equal distance: one pixel wide.
      const trail = (near: Node, opposite: Node, tie: boolean): void => {
        const other = abs(idOf(near).sub(idOf(here))).greaterThan(0.004);
        const crease = normalOf(near).dot(normalOf(here)).lessThan(0.45);
        const bend = abs(near.w.add(opposite.w).sub(here.w.mul(2)));
        const jump = bend.greaterThan(max(0.3, size.mul(14)));
        const gap = near.w.sub(here.w);
        const slack = max(0.02, size.mul(3));
        const owns = tie ? gap.greaterThanEqual(slack.negate()) : gap.greaterThan(slack);
        If(other.or(crease).or(jump).and(owns), () => { edge.assign(1); });
      };
      trail(left, right, false);
      trail(right, left, true);
      trail(up, down, false);
      trail(down, up, true);

      // Figures and buildings get a second pixel of ink where they stand far in front of their background.
      const deep = max(2.5, here.w.mul(0.12));
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
        If(sampleAt(dx, dy).w.sub(here.w).greaterThan(deep), () => { outline.assign(1); });
      }
      outline.mulAssign(float(1).sub(smoothstep(45, 46, here.w)));

      const way = ray().toVar();
      const place = view.eye.add(way.mul(here.w)).toVar();
      const tilt = view.turn.mul(vec4(normalOf(here), 0)).y.toVar();
      const both = colour.sample(screenUV).toVar();
      const glows = step(SHINE - 0.1, both.x);
      const paint: Node = both.x.sub(glows.mul(SHINE)).toVar();
      const light = both.y.add(this.lamps.at(place, tilt)).add(air.flash.mul(0.9)).toVar();
      const shine = this.ground(paint, place, tilt, way, here.w, (bounce) => mirror(place, bounce, trace, toneAt)).toVar();
      const lit = mix(max(min(paint.mul(light), 1), glows), shine.x, shine.y);
      const dark = max(step(here.z, 0), step(light, GLOOM));
      const mist = haze(here.w, place.y).toVar();
      const fade = float(1).sub(smoothstep(this.fadeFrom, this.fadeFrom.mul(2.6), here.w)).mul(smoothstep(0.5, 0.75, mist).oneMinus());
      const tone = mix(mix(lit, hazeTone(), mist), dark, max(edge, outline).mul(fade)).toVar();

      const at = floor(screenCoordinate.xy).add(this.anchor).toVar();
      const dots = bayer2(at.mul(0.5)).mul(0.25).add(bayer2(at)).add(1 / 32);
      const strokes = floor(abs(here.z));
      const rising = mod(at.x.add(at.y), 4).add(0.5).div(4);
      const falling = mod(at.x.sub(at.y).add(4096), 4).add(0.5).div(4);
      const threshold = select(strokes.equal(1), rising, select(strokes.equal(2), falling, dots));
      const shade = step(threshold, tone).toVar();
      // The sky costs more than all the rest. The pixels beside it take part, because the rim of a cloud compares neighbours.
      If(max(here.w, left.w, right.w, up.w, down.w).greaterThan(SKY - 1), () => {
        // Fog hides the sky near the horizon, one dot after the other.
        const fog = air.fog.mul(smoothstep(-0.05, 0.75, way.normalize().y).oneMinus());
        const drawn = select(dots.lessThan(fog), step(dots.add(0.3).fract(), hazeTone()), sky(at));
        shade.assign(mix(shade, drawn, step(SKY - 1, here.w)));
      });
      fall(shade, here.w);
      // For a few frames, a star with eleven points turns ink to paper and paper to ink around a hit.
      If(this.hit.z.greaterThan(0), () => {
        const from = screenCoordinate.xy.sub(this.hit.xy).toVar();
        const point = abs(fract(atan(from.y, from.x).mul(11 / (2 * Math.PI))).sub(0.5)).mul(2);
        shade.assign(mix(shade, shade.oneMinus(), step(from.length(), this.hit.z.mul(point.mul(0.55).add(0.45)))));
      });
      return vec4(vec3(shade), 1);
    })();
  }
}
