// The lost pieces in the picture: each one turns and floats over a bright ring until the player finds it.
import { Matrix4, Object3D, Vector3 } from 'three/webgpu';
import type { InstancedMesh } from 'three/webgpu';
import { P, solid } from './kit';
import { PIECES } from './pieces';
import { chessPiece } from './props';
import { instances } from './surface';
import type { Sight } from './surface';

/** Steps of movement in a second, as in the drawn figures. */
const STEPS = 12;

/** Pictures of the lost pieces that wait in the city. */
export class Treasure {
  /** Scene node that holds the pieces. */
  readonly node = new Object3D();
  /** One mesh for each kind of piece. */
  private readonly meshes = new Map<string, InstancedMesh>();

  constructor() {
    for (const kind of new Set(PIECES.map((piece) => piece.kind))) {
      const form = solid((k) => {
        chessPiece(k, kind, [0, 0, 0], 0.42, false);
        k.ring([0, -0.16, 0], 0.62, 0.05, 'y', P.lantern, 1, 24);
      });
      const mesh = instances(form, PIECES.filter((piece) => piece.kind === kind).length);
      this.meshes.set(kind, mesh);
      this.node.add(mesh);
    }
  }

  /** Puts the pieces in their places that nobody has found and that `sees` accepts. */
  step(time: number, found: Set<number>, sees: Sight): void {
    const beat = Math.floor(time * STEPS) / STEPS;
    for (const mesh of this.meshes.values()) mesh.count = 0;
    PIECES.forEach(({ kind, x, y, z }, i) => {
      if (found.has(i) || !sees(new Vector3(x, y, z), 1.5)) return;
      const mesh = this.meshes.get(kind)!;
      mesh.setMatrixAt(mesh.count++, new Matrix4().makeRotationY(beat * 1.6 + i).setPosition(x, y + Math.sin(beat * 2.2 + i) * 0.12, z));
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
}
