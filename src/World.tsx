// The picture of the world: draws the city, the player and everything that moves, and sends it through the ink pass.
import { useFrame, useThree } from '@react-three/fiber/webgpu';
import { useEffect, useMemo, useRef } from 'react';
import { Frustum, Matrix4, Mesh, Sphere, Vector3 } from 'three/webgpu';
import type { DirectionalLight, PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu';
import { Scenery, Traffic, turnTo } from './actors';
import { centre, groundHeight, toTile } from './city';
import { Troop } from './figures';
import type { Role } from './figures';
import { RIVALS } from './game';
import type { Game, Hud } from './game';
import { InkPass } from './ink';
import { Kit, P } from './kit';
import { Stable } from './mounts';
import { inkMaterial, inkTime, view } from './surface';

/** Roles of the people on the streets. */
const CROWD: Role[] = ['pawn', 'queen', 'bishop', 'rook', 'king'];

/** Largest number of other players in one world; server/world.go has the limit. */
const GUESTS = 100;

/** Direction to the sun, the half width of the area with shadows in metres (street and isometric view), and the shadow pixels on a side. */
const SUN = new Vector3(90, 170, 118).normalize();
const SHADE = { street: 80, isometric: 150 };
const SHADOW_SIZE = 2048;

/** Frame that flashes on the chosen square. */
function selectionGeometry() {
  const k = new Kit();
  for (const s of [-1, 1]) {
    k.box([s * 3.7, 0, 0], [0.5, 0.12, 7.9], P.checker, 1);
    k.box([0, 0, s * 3.7], [7.9, 0.12, 0.5], P.checker, 1);
  }
  return k.merge();
}

/** Arrow that shows where the knight is in the isometric view; it draws through buildings. */
function markerMesh(): Mesh {
  const k = new Kit();
  k.reshape((a) => a.tube([0, 0, 0], 0, 1.5, 3, P.plain, 0.02, 4), (g) => g.rotateX(Math.PI));
  k.box([0, 0, 0], [0.9, 2.2, 0.9], P.plain, 0.02);
  const material = inkMaterial.clone();
  material.colorNode = inkMaterial.colorNode;
  material.depthTest = false;
  const mesh = new Mesh(k.merge(), material);
  mesh.renderOrder = 1;
  return mesh;
}

/** Moves the sun with the player, in whole shadow pixels so that the edges of the shadows stay still. */
function followSun(sun: DirectionalLight, game: Game): void {
  const reach = SHADE.street + (SHADE.isometric - SHADE.street) * game.flat;
  // On the street the area with shadows lies before the camera.
  const ahead = SHADE.street * 0.55 * (1 - game.flat);
  const at = new Vector3(Math.sin(game.yaw) * ahead, 0, Math.cos(game.yaw) * ahead).add(game.hero);
  const lens = sun.shadow.camera;
  if (lens.right !== reach) {
    Object.assign(lens, { left: -reach, right: reach, top: reach, bottom: -reach });
    lens.updateProjectionMatrix();
  }
  const right = new Vector3(0, 1, 0).cross(SUN).normalize();
  const up = SUN.clone().cross(right);
  const texel = (reach * 2) / SHADOW_SIZE;
  const snap = (axis: Vector3): Vector3 => axis.clone().multiplyScalar(Math.round(at.dot(axis) / texel) * texel);
  sun.target.position.copy(snap(right)).add(snap(up)).addScaledVector(SUN, at.dot(SUN));
  sun.position.copy(sun.target.position).addScaledVector(SUN, 260);
  sun.target.updateMatrixWorld();
  sun.shadow.needsUpdate = true;
}

/** Props of the world: the game to draw, and a callback for the texts around the picture. */
type WorldProps = { game: Game; onHud: (hud: Hud) => void };

export function World({ game, onHud }: WorldProps) {
  const renderer = useThree((s) => s.renderer) as unknown as WebGPURenderer;
  const scene = useThree((s) => s.scene) as unknown as Scene;
  const camera = useThree((s) => s.camera) as unknown as PerspectiveCamera;

  const parts = useMemo(() => {
    const chosen = new Mesh(selectionGeometry(), inkMaterial);
    chosen.visible = false;
    return {
      chosen,
      marker: markerMesh(),
      hero: new Troop(1, 'hero', false),
      citizens: CROWD.map((role) => new Troop(Math.ceil(game.citizens.length / CROWD.length), role, false)),
      rivals: new Troop(RIVALS, 'pawn', true),
      guests: [false, true].map((black) => new Troop(GUESTS, 'hero', black)),
      stable: new Stable(game.rides.length + GUESTS),
      traffic: new Traffic(),
      scenery: new Scenery(game.city.chimneys),
    };
  }, [game]);

  // Lets a test read positions and find screen points; not in the production build.
  if (import.meta.env.DEV) Object.assign(window, { game, camera, renderer });

  const sun = useRef<DirectionalLight>(null);
  const last = useRef({ shadow: 0, hud: '' });
  const ink = useRef<InkPass | null>(null);
  useEffect(() => {
    ink.current = new InkPass(renderer, scene, camera);
    return () => {
      ink.current?.dispose();
      ink.current = null;
    };
  }, [renderer, scene, camera]);

  useEffect(() => game.listen(renderer.domElement, camera), [renderer, camera, game]);

  useFrame(({ size }, delta) => {
    const dt = Math.min(delta, 0.05);
    const time = performance.now() / 1000;
    inkTime.value = time;
    game.step(dt);
    game.aim(camera, time, dt);
    ink.current?.aim(game.yaw, game.pitch, camera, size.height * renderer.getPixelRatio(), game.flat, game.hero);

    // Moving things are drawn when they are large enough and in the picture, or so near that their shadow can be.
    const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    const sees = (p: Vector3, radius: number): boolean => {
      const distance = p.distanceTo(camera.position);
      return distance * view.pixel.value < 0.16 && (distance < 14 || frustum.intersectsSphere(new Sphere(p, radius + 2)));
    };

    // Limbs move in twelve steps a second, like the hand-drawn frames of the period.
    const frame = (n: number): number => Math.floor(n * 3) / 3;
    parts.stable.clear();
    for (const ride of game.rides) {
      if (ride !== game.ride && sees(new Vector3(ride.at.x, ride.at.y + 1, ride.at.z), 1.5)) parts.stable.put(ride.kind, ride.at, ride);
    }
    const pose = { stride: frame(game.stride), swing: game.swing, burst: 0 };
    parts.hero.clear();
    if (game.ride) parts.hero.seat(parts.stable.put(game.ride.kind, game.ride.at, game.ride), { ...pose, seat: game.ride.kind });
    else parts.hero.put(game.hero, game.heading, pose);

    for (const troop of parts.guests) troop.clear();
    for (const guest of game.link.guests.at(performance.now(), dt)) {
      const at = new Vector3(guest.x, guest.y, guest.z);
      if (!sees(at, 2)) continue;
      const troop = parts.guests[guest.id % 2];
      const look = { stride: guest.speed > 0.5 ? frame(guest.travelled * 1.5) : 0, swing: guest.blow, burst: 0 };
      if (!guest.mount) troop.put(at, guest.heading, look);
      else troop.seat(parts.stable.put(guest.mount, at, { ...guest, air: Number(guest.air), steer: guest.lean }), { ...look, seat: guest.mount });
    }

    for (const troop of parts.citizens) troop.clear();
    game.citizens.forEach((w, i) => {
      w.step(dt, w.at.distanceTo(game.hero) < 1.4);
      if (sees(w.at, 2)) parts.citizens[i % CROWD.length].put(w.at, w.heading, { stride: frame(w.walked * 2.4), swing: 0, burst: 0 });
    });
    parts.rivals.clear();
    game.rivals.forEach(({ walker, burst }, i) => {
      const near = walker.at.distanceTo(game.hero) < 6;
      walker.step(dt, near || burst > 0);
      if (near && !burst) {
        walker.heading = turnTo(walker.heading, Math.atan2(game.hero.x - walker.at.x, game.hero.z - walker.at.z), dt * 6);
      }
      const shake = near && !burst ? 0.12 + Math.abs(Math.sin(time * 7)) * 0.16 : 0;
      if (sees(walker.at, 2)) parts.rivals.put(walker.at, walker.heading, { stride: near ? 0 : frame(walker.walked * 2.4), swing: shake, burst }, i);
    });
    parts.traffic.step(dt, game.hero, camera.position, sees);
    parts.scenery.step(time, camera.position);
    game.match.step(dt, time, game.playing, sees);

    // The frame marks the goal of a walk, or the landing place of a jump.
    const landing = game.ride && game.ride.air > 0.25 ? game.ride.landing() : null;
    const goal = game.playing ? null : landing ?? game.path.at(-1);
    parts.chosen.visible = Boolean(goal) && (landing !== null || Math.floor(time * 5) % 3 !== 0);
    if (goal) {
      const c = landing ?? centre(toTile(goal.x), toTile(goal.z));
      parts.chosen.position.set(c.x, groundHeight(goal) + 0.02, c.z);
      parts.chosen.scale.setScalar(landing ? 0.35 : 1);
    }
    parts.marker.visible = game.flat > 0.6;
    parts.marker.position.set(game.hero.x, 7.5 + Math.floor(Math.abs(Math.sin(time * 3)) * 4) * 0.4, game.hero.z);
    game.city.update(camera.position);

    // Shadows move in steps too: 30 times a second is enough for a picture of 1988.
    const beat = Math.floor(time * 30);
    if (sun.current && beat !== last.current.shadow) followSun(sun.current, game);
    last.current.shadow = beat;

    const hud = game.hud();
    const text = JSON.stringify(hud);
    if (text !== last.current.hud) onHud(hud);
    last.current.hud = text;
  });
  useFrame(() => ink.current?.render(), { phase: 'render' });

  return (
    <>
      <ambientLight intensity={Math.PI * 0.58} />
      <directionalLight
        ref={sun}
        intensity={Math.PI * 1.1}
        castShadow
        shadow-autoUpdate={false}
        shadow-mapSize={[SHADOW_SIZE, SHADOW_SIZE]}
        shadow-camera-near={20}
        shadow-camera-far={480}
        shadow-normalBias={0.12}
        shadow-bias={-0.0006}
      />
      <primitive object={game.city.node} />
      <primitive object={game.match.node} />
      <primitive object={parts.chosen} />
      <primitive object={parts.marker} />
      <primitive object={parts.hero.node} />
      {parts.citizens.map((troop, i) => <primitive key={i} object={troop.node} />)}
      {parts.guests.map((troop, i) => <primitive key={i} object={troop.node} />)}
      <primitive object={parts.rivals.node} />
      <primitive object={parts.stable.node} />
      <primitive object={parts.traffic.node} />
      <primitive object={parts.scenery.node} />
    </>
  );
}
