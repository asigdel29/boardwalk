// The game of chess on the giant board: figures that walk to their squares and fight for them, as on the Macintosh in 1988.
import { InstancedMesh, Matrix4, Object3D, Vector3 } from 'three/webgpu';
import { turnTo } from './actors';
import { KING, QUEEN, inCheck, keyOf, legalMoves, opening, play, resultOf } from './chess';
import type { Move, Position, Result } from './chess';
import { BOARD } from './city';
import { Troop } from './figures';
import type { Role } from './figures';
import { Kit, P } from './kit';
import { inkMaterial } from './surface';

/** Role of each piece number; the knights look like the hero. */
const ROLES: Role[] = ['pawn', 'hero', 'bishop', 'rook', 'queen', 'king'];

/** Largest number of figures of each role on one side, with promoted pawns. */
const ROOM = [8, 2, 2, 2, 9, 1];

const PACE = 4.6;

/** Figure on the board. `seed` makes its fall differ from the others. */
type Piece = { kind: number; side: 1 | -1; square: number; at: Vector3; heading: number; stride: number; swing: number; burst: number; seed: number };

/** Part of a move: it advances by dt and returns true at its end. */
type Act = (dt: number) => boolean;

/** Middle of a square in metres. */
const spot = (square: number): Vector3 => new Vector3(BOARD.x + ((square % 8) - 3.5) * BOARD.square, BOARD.floor, BOARD.z + ((square >> 3) - 3.5) * BOARD.square);

export class Match {
  /** Scene node that holds the figures and the marks. */
  readonly node = new Object3D();
  private position: Position = opening();
  private pieces: Piece[] = [];
  private seen: string[] = [];
  private acts: Act[] = [];
  private chosen = -1;
  private result: Result = null;
  private thinking = false;
  private opponent: Worker | null = null;
  private readonly troops = new Map<number, Troop>();
  private readonly marks: InstancedMesh;

  constructor() {
    ROLES.forEach((role, i) => {
      for (const side of [1, -1]) {
        const troop = new Troop(ROOM[i], role, side < 0);
        this.troops.set((i + 1) * side, troop);
        this.node.add(troop.node);
      }
    });
    const k = new Kit();
    const reach = BOARD.square / 2 - 0.16;
    for (const s of [-1, 1]) {
      k.box([s * reach, 0, 0], [0.24, 0.07, reach * 2 + 0.24], P.checker, 1);
      k.box([0, 0, s * reach], [reach * 2 + 0.24, 0.07, 0.24], P.checker, 1);
    }
    this.marks = new InstancedMesh(k.merge(), inkMaterial, 32);
    this.marks.frustumCulled = false;
    this.node.add(this.marks);
    this.reset();
  }

  /** True when the game has a result. */
  get over(): boolean {
    return this.result !== null;
  }

  /** Line of text about the game. */
  get status(): string {
    if (this.result === 'draw') return 'Draw';
    if (this.result) return `Checkmate. ${this.result === 'white' ? 'White' : 'Black'} wins`;
    const check = inCheck(this.position) ? 'Check. ' : '';
    return check + (this.position.side > 0 ? 'White to move' : 'Black is thinking');
  }

  /** Puts all pieces back. */
  reset(): void {
    // The answer of an opponent that still thinks about the old game must not arrive.
    this.opponent?.terminate();
    this.opponent = null;
    this.thinking = false;
    this.position = opening();
    this.seen = [keyOf(this.position)];
    this.acts = [];
    this.chosen = -1;
    this.result = null;
    this.pieces = [];
    this.position.board.forEach((piece, square) => {
      if (!piece) return;
      const side = piece > 0 ? 1 : -1;
      this.pieces.push({ kind: Math.abs(piece), side, square, at: spot(square), heading: side > 0 ? Math.PI : 0, stride: 0, swing: 0, burst: 0, seed: square });
    });
  }

  /** Chooses a white piece or its target from a tap ray. */
  tap(from: Vector3, way: Vector3): void {
    if (this.acts.length || this.result || this.position.side < 0 || way.y >= 0) return;
    // A body hides the squares behind it, so the bodies come first.
    let square = -1;
    let nearest = Infinity;
    for (const piece of this.pieces) {
      if (piece.burst) continue;
      const body = piece.at.clone().setY(BOARD.floor + 1.1).sub(from);
      const along = body.dot(way);
      const miss = body.addScaledVector(way, -along).length();
      if (miss > 0.6 || along > nearest) continue;
      nearest = along;
      square = piece.square;
    }
    const ground = from.clone().addScaledVector(way, (BOARD.floor - from.y) / way.y);
    const file = Math.floor((ground.x - BOARD.x) / BOARD.square + 4);
    const row = Math.floor((ground.z - BOARD.z) / BOARD.square + 4);
    if (square < 0 && file >= 0 && row >= 0 && file < 8 && row < 8) square = row * 8 + file;
    const move = legalMoves(this.position).find((m) => m.from === this.chosen && m.to === square);
    this.chosen = !move && square >= 0 && this.position.board[square] > 0 ? square : -1;
    if (move) this.make(move);
  }

  /** Advances the figures and draws those that can be seen. */
  step(dt: number, time: number, active: boolean, sees: (p: Vector3, radius: number) => boolean): void {
    while (this.acts.length && this.acts[0](dt)) this.acts.shift();
    if (active && !this.acts.length && this.position.side < 0 && !this.result) this.ask();
    const shown = sees(new Vector3(BOARD.x, BOARD.floor, BOARD.z), BOARD.square * 6);
    this.node.visible = shown;
    if (!shown) return;
    for (const troop of this.troops.values()) troop.clear();
    for (const piece of this.pieces) {
      if (piece.burst) piece.burst += dt;
      const stride = Math.floor(piece.stride * 3) / 3;
      this.troops.get(piece.kind * piece.side)!.put(piece.at, piece.heading, { stride, swing: piece.swing, burst: piece.burst }, piece.seed);
    }
    this.pieces = this.pieces.filter((piece) => piece.burst < 1.6);
    this.mark(active && !this.acts.length && Math.floor(time * 4) % 4 !== 0);
  }

  /** Shows the chosen piece and its targets. */
  private mark(on: boolean): void {
    this.marks.count = 0;
    if (!on || this.chosen < 0) return;
    const squares = [this.chosen, ...legalMoves(this.position).filter((m) => m.from === this.chosen).map((m) => m.to)];
    for (const square of squares) this.marks.setMatrixAt(this.marks.count++, new Matrix4().setPosition(spot(square)));
    this.marks.instanceMatrix.needsUpdate = true;
  }

  /** Asks the opponent for a move. */
  private ask(): void {
    if (this.thinking) return;
    this.thinking = true;
    if (!this.opponent) {
      this.opponent = new Worker(new URL('./opponent.worker.ts', import.meta.url), { type: 'module' });
      this.opponent.onmessage = ({ data }: MessageEvent<Move | null>) => {
        this.thinking = false;
        if (data) this.make(data);
      };
    }
    this.opponent.postMessage({ position: this.position, seen: this.seen });
  }

  /** Plays a move by the rules and orders the figures to act it out. */
  private make(move: Move): void {
    const piece = this.pieces.find((p) => p.square === move.from && !p.burst)!;
    const victim = move.victim >= 0 ? this.pieces.find((p) => p.square === move.victim && !p.burst)! : null;
    this.position = play(this.position, move);
    this.seen.push(keyOf(this.position));
    this.chosen = -1;
    const leap = piece.kind === 2;
    if (victim) {
      // The attacker stops in front of the victim and returns to the line after the fight.
      const gap = victim.at.clone().sub(piece.at).setY(0).normalize().multiplyScalar(1.75);
      this.acts.push(this.go(piece, victim.at.clone().sub(gap), leap), ...this.duel(piece, victim));
    }
    this.acts.push(this.go(piece, spot(move.to), leap && !victim));
    piece.square = move.to;
    if (move.rook) {
      const rook = this.pieces.find((p) => p.square === move.rook![0])!;
      this.acts.push(this.go(rook, spot(move.rook[1]), true));
      rook.square = move.rook[1];
    }
    this.acts.push(() => {
      if (move.queen) piece.kind = QUEEN;
      this.result = resultOf(this.position, this.seen);
      // The king of the lost side falls.
      const loser = this.result === 'white' ? -1 : this.result === 'black' ? 1 : 0;
      for (const p of this.pieces) if (p.kind === KING && p.side === loser) p.burst = 0.001;
      return true;
    });
  }

  /** Walks or leaps to a point, and then looks to the other side again. */
  private go(piece: Piece, to: Vector3, leap: boolean): Act {
    let from: Vector3 | null = null;
    let done = 0;
    return (dt) => {
      from ??= piece.at.clone();
      const length = Math.max(0.01, from.distanceTo(to));
      done = Math.min(1, done + (PACE * (leap ? 1.3 : 1) * dt) / length);
      piece.at.lerpVectors(from, to, done);
      if (leap) piece.at.y += Math.sin(done * Math.PI) * 2.6;
      piece.heading = turnTo(piece.heading, Math.atan2(to.x - from.x, to.z - from.z), dt * 14);
      piece.stride += PACE * dt * 1.5;
      if (done < 1) return false;
      piece.stride = 0;
      this.acts.splice(1, 0, this.face(piece));
      return true;
    };
  }

  /** Turns a piece to the other side of the board, if nothing else waits for it. */
  private face(piece: Piece): Act {
    return () => {
      if (this.acts.length <= 2) piece.heading = piece.side > 0 ? Math.PI : 0;
      return true;
    };
  }

  /** Blow, answer, and the blow that decides. */
  private duel(attacker: Piece, victim: Piece): Act[] {
    const look = (a: Piece, b: Piece): void => { a.heading = Math.atan2(b.at.x - a.at.x, b.at.z - a.at.z); };
    const blow = (striker: Piece, other: Piece, last: boolean): Act => (dt) => {
      look(striker, other);
      look(other, striker);
      const before = striker.swing;
      striker.swing += dt / 0.42;
      if (last && before < 0.55 && striker.swing >= 0.55) other.burst = 0.001;
      if (striker.swing < 1) return false;
      striker.swing = 0;
      return true;
    };
    return [blow(attacker, victim, false), blow(victim, attacker, false), blow(attacker, victim, true)];
  }
}
