// The game of chess on the giant board: figures that walk to their squares and fight for them, as on the Macintosh in 1988.
import { Matrix4, Object3D, Vector3 } from 'three/webgpu';
import { KING, KNIGHT, QUEEN, inCheck, keyOf, legalMoves, opening, play, resultOf } from './chess';
import type { Move, Position, Result } from './chess';
import { BOARD, clamp, turnTo } from './city';
import { Troop } from './figures';
import type { Role } from './figures';
import { solid } from './kit';
import { report } from './report';
import { instances, outline } from './surface';
import type { Sight } from './surface';
import { DOWN } from './sword';
import { passes } from './walls';
import { say } from './words';

/** Role of each piece number; the knights look like the hero. */
const ROLES: Role[] = ['pawn', 'hero', 'bishop', 'rook', 'queen', 'king'];

/** Largest number of figures of each role on one side, with promoted pawns. */
const ROOM = [8, 2, 2, 2, 9, 1];

/** Speed of a piece on its way, in metres a second. */
const PACE = 4.6;

/** Figure on the board. `seed` makes its fall differ from the others. */
type Piece = { kind: number; side: 1 | -1; square: number; at: Vector3; heading: number; stride: number; swing: number; burst: number; seed: number };

/** Part of a move: it advances by dt and returns true at its end. */
type Act = (dt: number) => boolean;

/** Middle of a square in metres. */
const spot = (square: number): Vector3 => new Vector3(BOARD.x + ((square % 8) - 3.5) * BOARD.square, BOARD.floor, BOARD.z + ((square >> 3) - 3.5) * BOARD.square);

/** Square under a point on the board, or -1 beside the board. */
function squareAt({ x, z }: Vector3): number {
  const file = Math.floor((x - BOARD.x) / BOARD.square + 4);
  const row = Math.floor((z - BOARD.z) / BOARD.square + 4);
  return Math.min(file, row) < 0 || Math.max(file, row) > 7 ? -1 : row * 8 + file;
}

/** The game on the chess square: the rules, the opponent in a worker, and the figures that act out each move. */
export class Match {
  /** Scene node that holds the figures and the marks. */
  readonly node = new Object3D();
  /** Hears of each blow that takes a piece. */
  onHit: (at: Vector3) => void = () => {};
  /** The position by the rules, the figures, the positions so far, the parts of the move that are not done, and the chosen square (-1 for none). */
  private position: Position = opening();
  private pieces: Piece[] = [];
  private seen: string[] = [];
  private acts: Act[] = [];
  private chosen = -1;
  /** Square under the frame of the keys or the controller; -1 until the player uses it. */
  private cursor = -1;
  /** End of the game, or null while it runs. */
  private result: Result = null;
  /** True while the opponent looks for a move, and its worker. */
  private thinking = false;
  private opponent: Worker | null = null;
  /** Pictures of the figures by piece and side, and of the marks on the squares. */
  private readonly troops = new Map<number, Troop>();
  private readonly marks = instances(solid((k) => outline(k, BOARD.square / 2 - 0.16, 0.24, 0.07)), 32, false);

  constructor() {
    ROLES.forEach((role, i) => {
      for (const side of [1, -1]) {
        const troop = new Troop(ROOM[i], role, side < 0);
        this.troops.set((i + 1) * side, troop);
        this.node.add(troop.node);
      }
    });
    this.node.add(this.marks);
    this.reset();
  }

  /** Line of text about the game. */
  get status(): string {
    if (this.result === 'draw') return say('Draw');
    if (this.result) return say(this.result === 'white' ? 'Checkmate. White wins' : 'Checkmate. Black wins');
    const check = inCheck(this.position) ? `${say('Check.')} ` : '';
    const square = this.cursor < 0 ? '' : `${'ABCDEFGH'[this.cursor % 8]}${8 - (this.cursor >> 3)}. `;
    return square + check + say(this.position.side > 0 ? 'White to move' : 'Black is thinking');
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

  /** Moves the frame of the keys or the controller by squares, as [right, forward]. It starts at the pawn of the king. */
  steer(right: number, forward: number): void {
    const { cursor } = this;
    this.cursor = cursor < 0 ? 52 : clamp((cursor >> 3) - forward, 0, 7) * 8 + clamp((cursor % 8) + right, 0, 7);
  }

  /** Chooses the piece or the target under the frame. */
  pick(): void {
    if (this.cursor >= 0) this.choose(this.cursor);
  }

  /** Chooses a white piece or its target from a tap ray. */
  tap(from: Vector3, way: Vector3): void {
    if (way.y >= 0) return;
    this.cursor = -1;
    // A body hides the squares behind it, so the bodies come first.
    const [body] = this.pieces.filter(({ burst }) => !burst)
      .map(({ square, at }) => ({ square, ...passes(from, way, { x: at.x, y: BOARD.floor + 1.1, z: at.z }) }))
      .filter(({ miss }) => miss <= 0.6).sort((a, b) => a.along - b.along);
    this.choose(body?.square ?? squareAt(from.clone().addScaledVector(way, (BOARD.floor - from.y) / way.y)));
  }

  /** Chooses the white piece on a square, or moves the chosen piece there. */
  private choose(square: number): void {
    if (this.acts.length || this.result || this.position.side < 0) return;
    const move = legalMoves(this.position).find((m) => m.from === this.chosen && m.to === square);
    this.chosen = !move && square >= 0 && this.position.board[square] > 0 ? square : -1;
    if (move) this.make(move);
  }

  /** Advances the figures, and asks the opponent when it has the move. */
  step(dt: number, active: boolean): void {
    while (this.acts.length && this.acts[0](dt)) this.acts.shift();
    for (const piece of this.pieces) if (piece.burst) piece.burst += dt;
    this.pieces = this.pieces.filter((piece) => piece.burst < 1.6);
    if (active && !this.acts.length && this.position.side < 0 && !this.result) this.ask();
  }

  /** Draws the figures and the marks, if the board can be seen. */
  draw(time: number, active: boolean, sees: Sight): void {
    this.node.visible = sees(new Vector3(BOARD.x, BOARD.floor, BOARD.z), BOARD.square * 6);
    if (!this.node.visible) return;
    for (const troop of this.troops.values()) troop.clear();
    for (const { kind, side, at, heading, stride, swing, burst, seed } of this.pieces) {
      this.troops.get(kind * side)!.put(at, heading, { stride: Math.floor(stride * 3) / 3, swing, burst }, seed);
    }
    this.mark(active, !this.acts.length && Math.floor(time * 4) % 4 !== 0);
  }

  /** Shows the frame of the keys, and while `on` the chosen piece with its targets. */
  private mark(active: boolean, on: boolean): void {
    const squares = on && this.chosen >= 0 ? [this.chosen, ...legalMoves(this.position).filter((m) => m.from === this.chosen).map((m) => m.to)] : [];
    const places = squares.map((square) => new Matrix4().setPosition(spot(square)));
    // The frame stands higher than the marks, so both can be on one square.
    if (this.cursor >= 0) places.push(new Matrix4().makeScale(1, 4, 1).setPosition(spot(this.cursor)));
    this.marks.count = active ? places.length : 0;
    places.forEach((place, i) => this.marks.setMatrixAt(i, place));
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
      // Without its opponent the game goes on with any move that the rules allow.
      this.opponent.onerror = (e) => {
        report(new Error(`The chess opponent failed: ${e.message}`));
        this.opponent?.terminate();
        this.opponent = null;
        this.thinking = false;
        this.make(legalMoves(this.position)[0]);
      };
    }
    this.opponent.postMessage({ position: this.position, seen: this.seen });
  }

  /** Plays a move by the rules and orders the figures to act it out. */
  private make(move: Move): void {
    const { from, to, victim, rook, queen } = move;
    const piece = this.standing(from);
    const loser = victim < 0 ? null : this.standing(victim);
    this.position = play(this.position, move);
    this.seen.push(keyOf(this.position));
    this.chosen = -1;
    const leap = piece.kind === KNIGHT;
    if (loser) {
      // The attacker stops in front of the victim and returns to the line after the fight.
      const gap = loser.at.clone().sub(piece.at).setY(0).setLength(1.75);
      this.acts.push(this.go(piece, loser.at.clone().sub(gap), leap), ...this.duel(piece, loser));
    }
    this.acts.push(this.go(piece, spot(to), leap && !loser));
    piece.square = to;
    if (rook) {
      const tower = this.standing(rook[0]);
      this.acts.push(this.go(tower, spot(rook[1]), true));
      tower.square = rook[1];
    }
    this.acts.push(() => {
      if (queen) piece.kind = QUEEN;
      this.finish();
      return true;
    });
  }

  /** The piece that stands on a square. */
  private standing(square: number): Piece {
    return this.pieces.find((piece) => piece.square === square && !piece.burst)!;
  }

  /** Looks for the end of the game. The king of the lost side falls. */
  private finish(): void {
    this.result = resultOf(this.position, this.seen);
    const loser = { white: -1, black: 1, draw: 0 }[this.result ?? 'draw'];
    for (const piece of this.pieces) if (piece.kind === KING && piece.side === loser) piece.burst = 0.001;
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
      // Only the last move of a turn ends with a look at the other side.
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
      if (last && before < DOWN && striker.swing >= DOWN) {
        other.burst = 0.001;
        this.onHit(other.at);
      }
      if (striker.swing < 1) return false;
      striker.swing = 0;
      return true;
    };
    return [blow(attacker, victim, false), blow(victim, attacker, false), blow(attacker, victim, true)];
  }
}
