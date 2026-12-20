// Light of all lamps: a map of the city from above with the light that each place gets.
// Every surface reads its light from this one picture, so the number of lamps costs nothing.
import {
  AdditiveBlending, InstancedMesh, LinearFilter, Matrix4, MeshBasicNodeMaterial, OrthographicCamera, PlaneGeometry, RedFormat, RenderTarget, Scene, Vector3,
} from 'three/webgpu';
import type { WebGPURenderer } from 'three/webgpu';
import { smoothstep, texture, uv, vec2, vec4 } from 'three/tsl';
import { COLS, DEPTH, TILE } from './city';
import type { Point } from './city';
import type { Lamp } from './kit';
import { air, inkTime } from './shade';
import type { Node } from './shade';
import { CARS } from './streets';

/** Pixels on a side of the map, room for lamps that stand and for the lights of the cars and of the player, and the size of a headlight. */
const SIDE = 512;
const STANDING = 1800;
const MOVING = CARS + 1;
const BEAM = new Vector3(7, 1, 17);

/** Width and depth of the city in metres. */
const [WIDE, DEEP] = [COLS * TILE, DEPTH * TILE];

/** Round pool of light on the ground: the inverse square of the distance to a lamp at a third of the reach, with a soft end. */
const pool = (): Node => {
  const far: Node = uv().sub(0.5).length().mul(2);
  const fall = far.mul(far).mul(9).add(1).pow(-1.5);
  return fall.mul(smoothstep(0.55, 1, far).oneMinus()).mul(1.5);
};

/** Pools of light on the map, up to a number of them. */
function pools(room: number): InstancedMesh {
  const material = new MeshBasicNodeMaterial({ blending: AdditiveBlending, premultipliedAlpha: true, transparent: true, depthTest: false, depthWrite: false });
  material.fragmentNode = vec4(pool(), 0, 0, 1);
  return Object.assign(new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, room), { frustumCulled: false, count: 0 });
}

/** Light of the lamps and headlights at night, drawn from above into one small picture of the map. One picture costs less than a light for each lamp. */
export class Lamps {
  /** The picture, the camera that looks down on the map, and the pools of light. */
  private readonly map = new RenderTarget(SIDE, SIDE, { format: RedFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  private readonly eye = new OrthographicCamera(-WIDE / 2, WIDE / 2, DEEP / 2, -DEEP / 2, 1, 100);
  private readonly standing = pools(STANDING);
  private readonly moving = pools(MOVING);
  private readonly scene = new Scene().add(this.standing, this.moving);
  private readonly matrix = new Matrix4();

  constructor() {
    this.eye.position.set(WIDE / 2, 50, DEEP / 2);
    this.eye.up.set(0, 0, -1);
    this.eye.lookAt(WIDE / 2, 0, DEEP / 2);
  }

  /** Draws the map, with a long pool before each thing that moves. The list of lamps that stand grows while the city comes. */
  draw(renderer: WebGPURenderer, lamps: Lamp[], things: { at: Point; heading: number }[]): void {
    const { standing, moving } = this;
    for (; standing.count < Math.min(lamps.length, STANDING); standing.count++) {
      const [x, z, reach] = lamps[standing.count];
      standing.setMatrixAt(standing.count, this.matrix.makeScale(reach * 2, 1, reach * 2).setPosition(x, 0, z));
      standing.instanceMatrix.needsUpdate = true;
    }
    moving.count = things.length;
    things.forEach(({ at, heading }, i) => {
      moving.setMatrixAt(i, this.matrix.makeRotationY(heading).scale(BEAM).setPosition(at.x + Math.sin(heading) * 8, 0, at.z + Math.cos(heading) * 8));
    });
    moving.instanceMatrix.needsUpdate = true;
    renderer.setRenderTarget(this.map);
    renderer.render(this.scene, this.eye);
    renderer.setRenderTarget(null);
  }

  /**
   * Light at a place in the world, from 0 to 1. The tilt is the upward part of the normal there.
   * Above the height of a lamp the walls get less light, and the roofs get none.
   */
  at(place: Node, tilt: Node): Node {
    const here = (texture(this.map.texture, place.xz.div(vec2(WIDE, DEEP))) as Node).level(0).x;
    // The flame of a gas lamp is never quite still.
    const flicker = inkTime.mul(7).sin().mul(inkTime.mul(11.3).sin()).mul(0.05).add(1);
    return here.mul(smoothstep(5, 11, place.y.add(tilt.max(0).mul(5))).oneMinus()).mul(tilt.mul(0.2).add(0.8)).mul(air.lamps).mul(flicker);
  }
}
