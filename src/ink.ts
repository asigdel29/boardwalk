// The 1-bit look: the pass that traces ink lines and turns the frame into pure ink and paper.
import { NearestFilter, RedFormat, RenderPipeline, Vector2, Vector3 } from 'three/webgpu';
import type { PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import {
  Fn, If, abs, atan, attribute, cos, float, floor, fract, max, min, mix, mod, mrt, mx_noise_float, normalView, normalWorld, output, pass, positionView,
  screenCoordinate, screenSize, screenUV, select, sign, sin, smoothstep, sqrt, step, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { view } from './surface';
import type { Node } from './surface';

/** Ordered 2x2 threshold, the seed of the classic dither matrix. */
const bayer2 = (a: Node): Node => {
  const f: Node = floor(a);
  return fract(f.x.div(2).add(f.y.mul(f.y).mul(0.75)));
};

/** Draws the scene, traces ink lines and reduces the frame to pure black and white. */
export class InkPass {
  private readonly pipeline: RenderPipeline;
  private readonly anchor = uniform(new Vector2());
  private readonly fadeFrom = uniform(110);
  /** Yaw and pitch of the view, and its height as an angle. */
  private readonly yaw = uniform(0);
  private readonly pitch = uniform(0);
  private readonly fov = uniform(1);
  /** Middle of the star of a hit in picture pixels, and its size; no size means no star. */
  private readonly hit = uniform(new Vector3());

  private readonly canvas: HTMLCanvasElement;

  constructor(renderer: WebGPURenderer, scene: Scene, camera: PerspectiveCamera) {
    this.canvas = renderer.domElement;
    const scenePass: Node = pass(scene, camera, { samples: 0, minFilter: NearestFilter, magFilter: NearestFilter });
    const id = attribute('ink', 'vec4').z;
    // Walls that face east or west are shaded with strokes to one side, north and south walls with strokes to the other.
    const stroke = step(0.95, abs(normalWorld.x)).add(step(0.95, abs(normalWorld.z)).mul(2));
    const trace = vec4(normalView.xy, id.add(sign(id).mul(stroke)), positionView.z.negate());
    scenePass.setMRT(mrt({ output, trace }));
    this.pipeline = new RenderPipeline(renderer, this.compose(scenePass));
    this.pipeline.outputColorTransform = false;
  }

  /**
   * Aligns the dither grid and the sky with the camera, so that patterns turn with the world.
   * Flat is 1 in the isometric view, where no prop needs to make room for the hero.
   */
  aim(yaw: number, pitch: number, camera: PerspectiveCamera, height: number, flat: number, hero: Vector3): void {
    const fov = (camera.fov * Math.PI) / 180;
    const perRadian = height / fov;
    const wrap = (n: number): number => ((Math.round(n) % 8) + 8) % 8;
    this.anchor.value.set(wrap(-yaw * perRadian * (1 - flat)), wrap(pitch * perRadian * (1 - flat)));
    this.fadeFrom.value = 110 + flat * 4000;
    this.yaw.value = yaw;
    this.pitch.value = pitch;
    this.fov.value = fov;
    view.eye.value.copy(camera.position);
    view.pixel.value = (2 * Math.tan(fov / 2)) / height;
    view.hero.value.copy(flat > 0 ? camera.position : hero).y += 1.4;
  }

  /** Shows the star of a hit at a place in the world, or no star. */
  star(at: Vector3 | null, camera: PerspectiveCamera): void {
    const { value } = this.hit;
    if (!at) {
      value.z = 0;
      return;
    }
    const { width, height } = this.canvas;
    const far = at.distanceTo(camera.position);
    value.copy(at).project(camera);
    value.set((value.x * 0.5 + 0.5) * width, (0.5 - value.y * 0.5) * height, (3.2 * height) / (2 * far * Math.tan((camera.fov * Math.PI) / 360)));
  }

  /** Draws one frame. */
  render(): void {
    this.pipeline.render();
  }

  /** Engraved sky: ruled lines that close up with height, and clouds that the lines go around. */
  private sky(at: Node): Node {
    const aspect = screenSize.x.div(screenSize.y);
    const azimuth = this.yaw.sub(screenUV.x.sub(0.5).mul(aspect).mul(this.fov));
    const height = float(0.5).sub(screenUV.y).mul(this.fov).sub(this.pitch).toVar();
    const bank = (lift: number): Node => {
      const p = vec3(cos(azimuth).mul(3.4), height.add(lift).mul(10), sin(azimuth).mul(3.4));
      return mx_noise_float(p).add(mx_noise_float(p.mul(2.7)).mul(0.45)).add(mx_noise_float(p.mul(6.5)).mul(0.2))
        .sub(smoothstep(0.2, 0.6, height).mul(0.5)).sub(smoothstep(0.07, 0.0, height).mul(0.6)).sub(0.08);
    };
    const cloud = bank(0).toVar();
    const above = bank(0.035).toVar();
    const gap = mix(mix(float(8), 4, step(0.16, height)), 2, step(0.42, height));
    const ruled = step(1, mod(at.y, gap));
    const rim = step(abs(cloud), cloud.fwidth().mul(0.7));
    // The belly of a cloud has the cloud above it.
    const belly = step(0.16, above.sub(cloud)).mul(step(mod(at.y.add(at.x), 4), 0.5));
    const puff = float(1).sub(max(rim, belly));
    return mix(ruled, puff, step(0, cloud));
  }

  /** Builds the full-screen shader. */
  private compose(scenePass: Node): Node {
    const colour = scenePass.getTextureNode('output');
    const trace = scenePass.getTextureNode('trace');
    const depth = scenePass.getTextureNode('depth');
    // The tone is one number. The format of the trace is a copy of this one, so the change comes after it.
    colour.value.format = RedFormat;
    const SKY = 9999;

    // Each sample is (normal.x, normal.y, id and stroke, distance); the sky counts as one far surface.
    const sampleAt = (dx: number, dy: number): Node => {
      const at = screenUV.add(vec2(dx, dy).div(screenSize));
      const t = trace.sample(at);
      return mix(t, vec4(0, 0, 0, SKY), step(1, depth.sample(at).x)).toVar();
    };
    const normalOf = (t: Node): Node => vec3(t.xy, sqrt(max(0, float(1).sub(t.xy.dot(t.xy)))));
    const idOf = (t: Node): Node => sign(t.z).mul(fract(abs(t.z)));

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

      const lit = min(colour.sample(screenUV).x, 1);
      const dark = step(here.z, 0);
      const fade = float(1).sub(smoothstep(this.fadeFrom, this.fadeFrom.mul(2.6), here.w));
      const tone = mix(lit, dark, max(edge, outline).mul(fade)).toVar();

      const at = floor(screenCoordinate.xy).add(this.anchor).toVar();
      const dots = bayer2(at.mul(0.5)).mul(0.25).add(bayer2(at)).add(1 / 32);
      const strokes = floor(abs(here.z));
      const rising = mod(at.x.add(at.y), 4).add(0.5).div(4);
      const falling = mod(at.x.sub(at.y).add(4096), 4).add(0.5).div(4);
      const threshold = select(strokes.equal(1), rising, select(strokes.equal(2), falling, dots));
      const shade = step(threshold, tone).toVar();
      // The sky costs more than all the rest. The pixels beside it take part, because the rim of a cloud compares neighbours.
      If(max(here.w, left.w, right.w, up.w, down.w).greaterThan(SKY - 1), () => { shade.assign(mix(shade, this.sky(at), step(SKY - 1, here.w))); });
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
