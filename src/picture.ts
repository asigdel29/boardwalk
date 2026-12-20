// The picture of the world: draws the city, the player and everything that moves, and sends it through the ink pass.
import { BasicShadowMap, DirectionalLight, Frustum, HemisphereLight, Matrix4, Mesh, PerspectiveCamera, Scene, Sphere, Vector3, WebGPURenderer } from 'three/webgpu';
import { Scenery, Traffic } from './actors';
import { apart, centre, groundHeight, toTile, turnTo } from './city';
import type { Mount } from './city';
import { CALM } from './feel';
import { on } from './flags';
import { Troop } from './figures';
import type { Role } from './figures';
import { RIVALS } from './game';
import type { Game, Hud } from './game';
import { InkPass } from './ink';
import { P, solid } from './kit';
import { Lamps } from './lamps';
import { PIECES } from './pieces';
import { Stable } from './mounts';
import { air, inkTime, sunlit, view } from './shade';
import { sunAt } from './sky';
import type { Light } from './sky';
import type { Thing } from './space';
import { freeWay, takes } from './streets';
import type { StreetWalker } from './streets';
import { inkMaterial, instances, outline } from './surface';
import { Treasure } from './treasure';

/** Roles of the people on the streets. */
const CROWD: Role[] = ['pawn', 'queen', 'bishop', 'rook', 'king'];

/** Figures for other players. The limit of a world in api/world.ts must not be higher. */
const GUESTS = 100;

/** How another player sounds, on foot or on a ride. */
const GUEST_SOUND: Record<Mount | 'feet', Thing['kind']> = { feet: 'feet', horse: 'hoofs', bike: 'bike' };

/** Strength of the sun and of the light from the sky, at the start of a visit. */
const SUN = Math.PI * 1.1;
const SKY = Math.PI * 0.58;

/** Half width of the area with shadows in metres (street and isometric view), and the shadow pixels on a side. */
const SHADE = { street: 80, isometric: 150 };
const SHADOW_SIZE = 2048;

/** Flag that the guide carries behind the saddle, so that the player sees where to go. Its top stays below the letters of a sign. */
function guideFlag(): Mesh {
  return Object.assign(new Mesh(solid((k) => {
    k.beam([0.5, 1, -0.5], [0.5, 4.5, -0.5], 0.05, P.plain, 0.02, 6);
    k.box([0.5, 3.5, -1.5], [0.05, 1, 1.9], P.checker, 1);
    k.ball([0.5, 4.55, -0.5], 0.12, P.plain, 1, 1, 8);
  }), inkMaterial), { castShadow: true, matrixAutoUpdate: false });
}

/** Limbs move in twelve steps a second, like the hand-drawn frames of the period. */
const twelfth = (n: number): number => Math.floor(n * 3) / 3;

/** Arrow that shows where the knight is in the isometric view; it draws through buildings. */
function markerMesh(): Mesh {
  const material = inkMaterial.clone();
  material.colorNode = inkMaterial.colorNode;
  material.depthTest = false;
  const mesh = new Mesh(solid((k) => {
    k.reshape((a) => a.tube([0, 0, 0], 0, 1.5, 3, P.plain, 0.02, 4), (g) => g.rotateX(Math.PI));
    k.box([0, 0, 0], [0.9, 2.2, 0.9], P.plain, 0.02);
  }), material);
  mesh.renderOrder = 1;
  return mesh;
}

/** The canvas and all that it shows. */
export class Picture {
  /** Picture pixels for each CSS pixel. */
  scale = 1;
  private readonly renderer = new WebGPURenderer();
  private readonly camera = new PerspectiveCamera(52, 1, 0.2, 1500);
  /** The sun by day and the moon at night, and the light from the sky and from the ground. */
  private readonly sun = new DirectionalLight(0xffffff, SUN);
  private readonly dome = new HemisphereLight(0xffffff, 0xffffff, SKY);
  private readonly lamps = new Lamps();
  private readonly ink: InkPass;
  private readonly parts;
  private onHud: (hud: Hud) => void = () => {};
  /** Size and scale of the canvas, time of the last picture, step of the last shadow, and the last texts. */
  private shape = '';
  private last = 0;
  /** Seconds that the moving things have had; they stop in the photo mode. */
  private time = 0;
  private beat = 0;
  private hud = '';

  constructor(private readonly game: Game) {
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = BasicShadowMap;
    const { shadow } = this.sun;
    this.sun.castShadow = true;
    shadow.autoUpdate = false;
    shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    Object.assign(shadow.camera, { near: 20, far: 480 });
    Object.assign(shadow, { normalBias: 0.12, bias: -0.0006, filterNode: sunlit });

    const chosen = instances(solid((k) => outline(k, 3.7, 0.5, 0.12)), 1, false);
    chosen.visible = false;
    const parts = {
      chosen,
      marker: markerMesh(),
      hero: new Troop(1, 'hero', false),
      citizens: CROWD.map((role) => new Troop(Math.ceil(game.citizens.length / CROWD.length), role, false)),
      rivals: new Troop(RIVALS, 'pawn', true),
      guide: new Troop(1, 'pawn', false),
      flag: guideFlag(),
      guests: [false, true].map((black) => new Troop(GUESTS, 'hero', black)),
      stable: new Stable(game.rides.length + GUESTS + 1),
      traffic: new Traffic(),
      treasure: new Treasure(),
      scenery: new Scenery(game.city.chimneys),
    };
    this.parts = parts;
    const moving = [parts.hero, ...parts.citizens, ...parts.guests, parts.rivals, parts.guide, parts.stable, parts.traffic, parts.treasure, parts.scenery];
    const scene = new Scene().add(this.dome, this.sun, chosen, parts.marker, parts.flag);
    scene.add(...[game.city, game.match, ...moving].map(({ node }) => node));
    this.ink = new InkPass(this.renderer, scene, this.camera, this.lamps);
    const people = (): StreetWalker[] => [...game.citizens, ...game.rivals.filter(({ burst }) => !burst).map(({ walker }) => walker)];
    game.tour.room = (ride) => freeWay(ride, parts.traffic.cars, people());
    game.tour.taken = (place) => takes(place, [...parts.traffic.cars, ...people()]);
    // Lets a test read positions and find screen points; not in the production build.
    if (import.meta.env.DEV) Object.assign(window, { game, parts, camera: this.camera, renderer: this.renderer });
  }

  /**
   * Puts the canvas in its place in the page and draws from now on. The first callback gets the texts around the picture,
   * and the second one hears that the graphics processor is not there or is gone.
   */
  start(stage: HTMLElement, onHud: (hud: Hud) => void, onLoss: (reason: unknown) => void): void {
    this.onHud = onHud;
    this.renderer.onDeviceLost = ({ api, message }: { api: string; message: string }) => {
      void this.renderer.setAnimationLoop(null);
      onLoss(new Error(`${api} device lost: ${message}`));
    };
    const { domElement } = this.renderer;
    domElement.ariaLabel = 'City on a chessboard';
    stage.append(domElement);
    this.game.listen(domElement, this.camera);
    this.renderer.setAnimationLoop((now: number) => {
      this.fit(stage);
      this.draw(Math.min((now - this.last) / 1000, 0.05));
      this.last = now;
    }).catch(onLoss);
  }

  /** Draws the picture again and gives its canvas. The canvas is empty after this task, so the caller reads it at once. */
  snap(): HTMLCanvasElement {
    this.ink.render();
    return this.renderer.domElement;
  }

  /** Gives the canvas the size of its place. */
  private fit({ clientWidth, clientHeight }: HTMLElement): void {
    const shape = [clientWidth, clientHeight, this.scale].join();
    if (shape === this.shape) return;
    this.shape = shape;
    this.renderer.setPixelRatio(this.scale);
    this.renderer.setSize(clientWidth, clientHeight);
    this.camera.aspect = clientWidth / clientHeight;
  }

  /** Gives the light and the weather of this moment to the lamps of the scene and to the shaders. */
  private weather(light: Light): void {
    const { sun, dome, game } = this;
    const { sky } = game;
    sun.intensity = SUN * light.beam;
    dome.color.setScalar(light.above);
    dome.groundColor.setScalar(light.below);
    air.way.value.set(...light.way);
    air.sun.value.set(...sunAt(sky.hour));
    air.day.value = Math.min(1, light.above);
    air.lamps.value = light.lamps;
    for (const key of ['rain', 'snow', 'fog', 'cloud', 'wind'] as const) air[key].value = sky.air[key];
    air.wet.value = sky.wet;
    air.cover.value = sky.cover;
    air.flash.value = sky.flash && !CALM.matches ? 1 : 0;
    if (light.lamps > 0) this.lamps.draw(this.renderer, game.city.lamps, [...this.parts.traffic.cars, ...(game.ride?.kind === 'bike' ? [game.ride] : [])]);
  }

  /** Moves the sun with the player, in whole shadow pixels so that the edges of the shadows stay still. */
  private followSun(way: Vector3): void {
    const { game, sun } = this;
    const reach = SHADE.street + (SHADE.isometric - SHADE.street) * game.flat;
    // On the street the area with shadows lies before the camera.
    const ahead = SHADE.street * 0.55 * (1 - game.flat);
    const at = new Vector3(Math.sin(game.yaw) * ahead, 0, Math.cos(game.yaw) * ahead).add(game.hero);
    const lens = sun.shadow.camera;
    if (lens.right !== reach) {
      Object.assign(lens, { left: -reach, right: reach, top: reach, bottom: -reach });
      lens.updateProjectionMatrix();
    }
    const right = new Vector3(0, 1, 0).cross(way).normalize();
    const up = way.clone().cross(right);
    const texel = (reach * 2) / SHADOW_SIZE;
    const snap = (axis: Vector3): Vector3 => axis.clone().multiplyScalar(Math.round(at.dot(axis) / texel) * texel);
    sun.target.position.copy(snap(right)).add(snap(up)).addScaledVector(way, at.dot(way));
    sun.position.copy(sun.target.position).addScaledVector(way, 260);
    sun.target.updateMatrixWorld();
    // Below this strength, a shadow changes less than one dot of sixteen.
    sun.shadow.needsUpdate = sun.intensity > SUN * 0.055;
  }

  /** Puts the other players in their places. */
  private drawGuests(frame: number, sees: (p: Vector3, radius: number) => boolean): void {
    const { game, parts } = this;
    for (const troop of parts.guests) troop.clear();
    for (const guest of game.link.guests.at(performance.now(), frame)) {
      const at = new Vector3(guest.x, guest.y, guest.z);
      if (!sees(at, 2)) continue;
      const troop = parts.guests[guest.id % 2];
      const look = { stride: guest.speed > 0.5 ? twelfth(guest.travelled * 1.5) : 0, swing: guest.blow, burst: 0 };
      if (!guest.mount) troop.put(at, guest.heading, look);
      else troop.seat(parts.stable.put(guest.mount, at, { ...guest, air: Number(guest.air), steer: guest.lean }), { ...look, seat: guest.mount });
    }
  }

  /** Puts the guide of the tour in the place ahead of the player. */
  private drawGuide(): void {
    const { game: { tour: { guide, on } }, parts } = this;
    parts.guide.clear();
    parts.flag.visible = on;
    if (!on) return;
    const seat = parts.stable.put('horse', guide.at, guide);
    parts.guide.seat(seat, { stride: 0, swing: 0, burst: 0, seat: 'horse' });
    parts.flag.matrix.copy(seat);
    parts.flag.matrixWorldNeedsUpdate = true;
  }

  /** Puts the frame at the goal of a walk, where it blinks, or at the landing place of a jump. */
  private markGoal(time: number): void {
    const { game: { goal }, parts: { chosen } } = this;
    chosen.visible = goal !== null && (goal.landing || Math.floor(time * 5) % 3 !== 0);
    if (!goal) return;
    const { at, landing } = goal;
    const c = landing ? at : centre(toTile(at.x), toTile(at.z));
    chosen.position.set(c.x, groundHeight(at) + 0.02, c.z);
    chosen.scale.setScalar(landing ? 0.35 : 1);
  }

  /** Gives the ears of the player all that sounds, for a moment of dt seconds, and chooses the music. Only the music goes on in the photo mode. */
  private hear(dt: number, night: boolean): void {
    const { game, parts: { traffic, scenery } } = this;
    const { feel: { music, sound, space }, hero, pieces, sky, city } = game;
    if (!sound.on) return;
    const walks = (key: string, walkers: { at: Vector3 }[]): Thing[] => walkers.map(({ at }, i) => ({ key: key + i, kind: 'feet', at }));
    const things: Thing[] = game.photo || !on('space') ? [] : [
      { key: 'train', kind: 'train', at: scenery.train.position },
      ...traffic.cars.map(({ at }, i): Thing => ({ key: `car${i}`, kind: 'car', at })),
      ...game.link.guests.seen.map((at): Thing => ({ key: `guest${at.id}${at.mount}`, kind: GUEST_SOUND[at.mount ?? 'feet'], at })),
      ...walks('citizen', game.citizens),
      ...walks('pawn', game.rivals.filter(({ burst }) => !burst).map(({ walker }) => walker)),
    ];
    const ear = new Vector3(hero.x, hero.y + 1.7, hero.z);
    const lost = PIECES.filter((_, i) => on('pieces') && !game.photo && !pieces.found.has(i));
    space.step(dt, ear, game.yaw, things, lost, sky, (from, way, limit) => city.castRay(new Vector3(from.x, from.y, from.z), new Vector3(way.x, way.y, way.z), limit));
    const walk = night ? 'night' : 'day';
    music.step(game.playing ? 'chess' : game.ride ? 'ride' : walk, dt);
  }

  /** Moves and draws the citizens. */
  private drawCitizens(dt: number, held: (one: StreetWalker) => boolean, sees: (p: Vector3, radius: number) => boolean): void {
    const { game, parts } = this;
    for (const troop of parts.citizens) troop.clear();
    game.citizens.forEach((w, i) => {
      w.step(dt, held(w));
      if (sees(w.at, 2)) parts.citizens[i % CROWD.length].put(w.at, w.heading, { stride: twelfth(w.walked * 2.4), swing: 0, burst: 0 });
    });
  }

  /** Moves and draws the black pawns, which stop and shake when the player comes near. During the tour, they leave him in peace. */
  private drawRivals(dt: number, held: (one: StreetWalker) => boolean, sees: (p: Vector3, radius: number) => boolean): void {
    const { game, parts, time } = this;
    parts.rivals.clear();
    game.rivals.forEach(({ walker, burst }, i) => {
      const near = !game.tour.on && walker.at.distanceTo(game.hero) < 6;
      walker.step(dt, near || burst > 0 || held(walker));
      if (near && !burst) {
        walker.heading = turnTo(walker.heading, Math.atan2(game.hero.x - walker.at.x, game.hero.z - walker.at.z), dt * 6);
      }
      const shake = near && !burst ? 0.12 + Math.abs(Math.sin(time * 7)) * 0.16 : 0;
      if (sees(walker.at, 2)) parts.rivals.put(walker.at, walker.heading, { stride: near ? 0 : twelfth(walker.walked * 2.4), swing: shake, burst }, i);
    });
  }

  /** Moves the world by a number of seconds and draws it. */
  private draw(frame: number): void {
    const { camera, game, parts } = this;
    const dt = game.photo ? 0 : game.feel.pass(frame);
    if (!game.photo) this.time += frame;
    const { time } = this;
    inkTime.value = time;
    game.step(dt, frame);
    game.aim(camera, time, dt);
    this.ink.star(game.feel.star ? game.feel.spot : null, camera);
    this.ink.aim(game.yaw, game.pitch, camera, this.renderer.domElement.height, game.flat, game.hero);

    // Moving things are drawn when they are large enough and in the picture, or so near that their shadow can be.
    const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    const reaches = (p: Vector3, radius: number): boolean => {
      const distance = p.distanceTo(camera.position);
      return distance * view.pixel.value < 0.16 && (distance < 14 || frustum.intersectsSphere(new Sphere(p, radius + 2)));
    };
    // One who touches the eye would fill the picture.
    const sees = (p: Vector3, radius: number): boolean => (camera.position.y > 8 || apart(p, camera.position) > radius * 1.5) && reaches(p, radius);

    parts.stable.clear();
    for (const ride of game.rides) {
      if (ride !== game.ride && sees(new Vector3(ride.at.x, ride.at.y + 1, ride.at.z), 1.5)) parts.stable.put(ride.kind, ride.at, ride);
    }
    const pose = { stride: twelfth(game.stride), swing: game.swing, burst: 0 };
    parts.hero.clear();
    if (game.ride) parts.hero.seat(parts.stable.put(game.ride.kind, game.ride.at, game.ride), { ...pose, seat: game.ride.kind });
    else parts.hero.put(game.hero, game.heading, pose);

    this.drawGuests(frame, sees);
    this.drawGuide();
    const held = game.way();
    this.drawCitizens(dt, held, sees);
    this.drawRivals(dt, held, sees);
    parts.traffic.step(dt, game.hero, game.tour, sees);
    parts.scenery.step(time, camera.position);
    parts.treasure.node.visible = on('pieces');
    parts.treasure.step(time, game.pieces.found, sees);
    game.match.step(dt, time, game.playing, reaches);

    this.markGoal(time);
    parts.marker.visible = game.flat > 0.6;
    parts.marker.position.set(game.hero.x, 7.5 + Math.floor(Math.abs(Math.sin(time * 3)) * 4) * 0.4, game.hero.z);
    game.city.update(camera.position);

    // Shadows move in steps too: 30 times a second is enough for a picture of 1988.
    const beat = Math.floor(performance.now() * 0.03);
    if (beat !== this.beat) {
      const light = game.sky.light();
      this.weather(light);
      this.followSun(new Vector3(...light.way));
      this.hear(Math.min(0.2, (beat - this.beat) / 30), light.lamps > 0.5);
      const hud = game.hud();
      const text = JSON.stringify(hud);
      if (text !== this.hud) this.onHud(hud);
      this.hud = text;
    }
    this.beat = beat;
    this.ink.render();
  }
}
