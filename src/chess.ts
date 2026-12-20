// Rules of chess and a small opponent. Squares count from a8 (0) to h1 (63); white pieces are positive numbers.

/** Piece numbers; black pieces have the same numbers with a minus sign. */
const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

/** Position: the squares, the side to move (1 white, -1 black), castling rights, the en passant square, and half moves since the last capture. */
export type Position = { board: Int8Array; side: 1 | -1; rights: number; passant: number; clock: number };

/** Move from one square to another. `victim` is the square of the captured piece, or -1; `rook` is the rook move of a castling. */
export type Move = { from: number; to: number; victim: number; rook: [number, number] | null; queen: boolean };

/** Result of a game, or null while it goes on. */
export type Result = 'white' | 'black' | 'draw' | null;

/** Castling rights: white king side, white queen side, black king side, black queen side. */
const RIGHTS = { 63: 1, 56: 2, 60: 3, 7: 4, 0: 8, 4: 12 } as Record<number, number>;

/** Steps of the bishop, the rook, the knight, and of the queen and the king. */
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const ROYAL = [...DIAGONAL, ...STRAIGHT];

/** Square at a step from another one, or -1 outside the board. */
function at(square: number, dx: number, dy: number): number {
  const x = (square % 8) + dx;
  const y = (square >> 3) + dy;
  return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : y * 8 + x;
}

/** For each piece number and square: the lines on which the piece moves, each as its squares from near to far. A pawn has none. */
const LINES = [[], [], JUMPS, DIAGONAL, STRAIGHT, ROYAL, ROYAL].map((ways, kind) => Array.from({ length: 64 }, (_, from) => ways.map(([dx, dy]) => {
  const line: number[] = [];
  const steps = kind === KNIGHT || kind === KING ? 1 : 7;
  for (let to = at(from, dx, dy); to >= 0 && line.length < steps; to = at(to, dx, dy)) line.push(to);
  return line;
})));

/** Reads the first three fields of a FEN text. */
export function readFen(fen: string): Position {
  const [rows, side, rights] = fen.split(' ');
  const board = new Int8Array(64);
  let at = 0;
  for (const c of rows.replaceAll('/', '')) {
    if (c >= '1' && c <= '8') at += Number(c);
    else board[at++] = (' PNBRQK'.indexOf(c.toUpperCase())) * (c === c.toUpperCase() ? 1 : -1);
  }
  const flags = [...rights].reduce((sum, c) => sum + ({ K: 1, Q: 2, k: 4, q: 8 }[c] ?? 0), 0);
  return { board, side: side === 'w' ? 1 : -1, rights: flags, passant: -1, clock: 0 };
}

/** Position at the start of a game. */
export function opening(): Position {
  return readFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq');
}

/** True if a side attacks a square: a piece on the square that moves like the attacker would meet it. */
function attacked(board: Int8Array, square: number, by: number): boolean {
  if (board[at(square, -1, by)] === by * PAWN || board[at(square, 1, by)] === by * PAWN) return true;
  for (let kind = KNIGHT; kind <= KING; kind++) {
    for (const line of LINES[kind][square]) {
      for (const p of line) {
        if (!board[p]) continue;
        if (board[p] === by * kind) return true;
        break;
      }
    }
  }
  return false;
}

/** True if the king of a side stands in check. */
export function inCheck(p: Position, side: number = p.side): boolean {
  return attacked(p.board, p.board.indexOf(side * KING), -side);
}

/** Position after a move. */
export function play(p: Position, move: Move): Position {
  const board = p.board.slice();
  const piece = board[move.from];
  if (move.victim >= 0) board[move.victim] = 0;
  board[move.from] = 0;
  board[move.to] = move.queen ? p.side * QUEEN : piece;
  if (move.rook) {
    board[move.rook[1]] = board[move.rook[0]];
    board[move.rook[0]] = 0;
  }
  const pawn = Math.abs(piece) === PAWN;
  return {
    board, side: -p.side as 1 | -1,
    rights: p.rights & ~(RIGHTS[move.from] ?? 0) & ~(RIGHTS[move.to] ?? 0),
    passant: pawn && Math.abs(move.to - move.from) === 16 ? (move.to + move.from) / 2 : -1,
    clock: pawn || move.victim >= 0 ? 0 : p.clock + 1,
  };
}

/** Move of the piece on a square. Without other news, the victim is the piece on the target. */
function move({ board }: Position, from: number, to: number, victim = board[to] ? to : -1, rook: Move['rook'] = null): Move {
  return { from, to, victim, rook, queen: Math.abs(board[from]) === PAWN && (to < 8 || to > 55) };
}

/** Moves of the pawn on a square. */
function pawnMoves(p: Position, from: number): Move[] {
  const { board, side } = p;
  const moves: Move[] = [];
  const one = at(from, 0, -side);
  if (!board[one]) {
    moves.push(move(p, from, one));
    const two = at(one, 0, -side);
    if (from >> 3 === (side > 0 ? 6 : 1) && !board[two]) moves.push(move(p, from, two));
  }
  for (const to of [at(from, -1, -side), at(from, 1, -side)]) {
    if (board[to] * side < 0) moves.push(move(p, from, to));
    else if (to >= 0 && to === p.passant) moves.push(move(p, from, to, to + side * 8));
  }
  return moves;
}

/** Moves of another piece on its lines: to each free square up to the first piece, and to that piece if it is of the other side. */
function lineMoves(p: Position, from: number, kind: number): Move[] {
  const { board, side } = p;
  const moves: Move[] = [];
  for (const line of LINES[kind][from]) {
    for (const to of line) {
      if (board[to] * side <= 0) moves.push(move(p, from, to));
      if (board[to]) break;
    }
  }
  return moves;
}

/** Castlings of the king on a square. */
function castlings(p: Position, from: number): Move[] {
  const { board, side } = p;
  // For each side: its right, the direction of the king, and the steps to the rook.
  const sides = (side > 0 ? [[1, 1, 3], [2, -1, 4]] : [[4, 1, 3], [8, -1, 4]]).filter(([right, way, far]) => p.rights & right
    && !board.subarray(Math.min(from, from + way * far) + 1, Math.max(from, from + way * far)).some(Boolean));
  if (!sides.length || attacked(board, from, -side)) return [];
  return sides.filter(([, way]) => !attacked(board, from + way, -side))
    .map(([, way, far]) => move(p, from, from + 2 * way, -1, [from + way * far, from + way]));
}

/** Moves that follow the way of each piece; some may leave the king in check. */
function candidates(p: Position, capturesOnly: boolean): Move[] {
  const { board, side } = p;
  const moves: Move[] = [];
  for (let from = 0; from < 64; from++) {
    const kind = board[from] * side;
    if (kind <= 0) continue;
    moves.push(...(kind === PAWN ? pawnMoves(p, from) : lineMoves(p, from, kind)));
    if (kind === KING && !capturesOnly) moves.push(...castlings(p, from));
  }
  return capturesOnly ? moves.filter(({ victim }) => victim >= 0) : moves;
}

/** Every legal move of the side to move. */
export function legalMoves(p: Position): Move[] {
  return candidates(p, false).filter((move) => !inCheck(play(p, move), p.side));
}

/** Text that is equal for equal positions, to find repetitions. */
export function keyOf(p: Position): string {
  return `${p.board.join('')}${p.side}${p.rights}${p.passant}`;
}

/** Result of the position; `seen` holds the key of every position of the game. */
export function resultOf(p: Position, seen: string[]): Result {
  if (!legalMoves(p).length) return inCheck(p) ? (p.side > 0 ? 'black' : 'white') : 'draw';
  const key = keyOf(p);
  const force = p.board.reduce((sum, piece) => sum + (Math.abs(piece) === KING ? 0 : [0, 9, 3, 3, 9, 9][Math.abs(piece)]), 0);
  return p.clock >= 100 || force <= 3 || seen.filter((k) => k === key).length >= 3 ? 'draw' : null;
}

/** Worth of each piece in hundredths of a pawn. */
const WORTH = [0, 100, 320, 330, 500, 900, 0];

/** Worth of each step toward the middle of the board, for each piece. */
const MIDDLE = [0, 8, 16, 10, 3, 3, 14];

/** Worth of a piece with its place. `march` is the number of rows in front of its first one, and `early` is true while many pieces are left. */
function worthAt(kind: number, middle: number, march: number, early: boolean): number {
  const worth = WORTH[kind] + middle * MIDDLE[kind];
  if (kind === PAWN) return worth + march * march * 1.5;
  // The king hides at first. Knights and bishops must leave their first row.
  if (kind === KING && early) return -worth;
  return kind < ROOK && march < 0 ? worth - 12 : worth;
}

/** Worth of the position for the side to move: material, a place in the middle, and advanced pawns. */
function judge({ board, side }: Position): number {
  let officers = 0;
  for (const piece of board) officers += Math.abs(piece) > PAWN ? 1 : 0;
  let sum = 0;
  for (let i = 0; i < 64; i++) {
    const owner = Math.sign(board[i]);
    if (!owner) continue;
    const row = i >> 3;
    const middle = 3.5 - Math.max(Math.abs((i % 8) - 3.5), Math.abs(row - 3.5));
    sum += owner * worthAt(board[i] * owner, middle, owner > 0 ? 6 - row : row - 1, officers > 6);
  }
  return sum * side;
}

/** Value of a mate, larger than the value of all pieces. */
const MATE = 100000;

/** Finds a move for the side to move within a time in milliseconds. */
export function think(p: Position, budget: number, seen: string[] = []): Move | null {
  const end = performance.now() + budget;
  let nodes = 0;
  /** Counts a position, and ends the search when its time is over. */
  const tick = (): void => {
    if (++nodes % 512 === 0 && performance.now() > end) throw new RangeError('time');
  };
  const worthOf = (q: Position, m: Move): number => (m.victim >= 0 ? WORTH[Math.abs(q.board[m.victim])] * 10 - WORTH[Math.abs(q.board[m.from])] : 0) + (m.queen ? 8000 : 0);
  const sorted = (q: Position, moves: Move[]): Move[] => moves.sort((a, b) => worthOf(q, b) - worthOf(q, a));

  /** Worth of the best of the moves inside the limits, or null if the rules allow none of them. */
  const best = (q: Position, moves: Move[], depth: number, alpha: number, beta: number, ply: number): number | null => {
    let any = false;
    for (const option of moves) {
      const next = play(q, option);
      if (inCheck(next, q.side)) continue;
      any = true;
      alpha = Math.max(alpha, -search(next, depth - 1, -beta, -alpha, ply + 1));
      if (alpha >= beta) break;
    }
    return any ? alpha : null;
  };

  /** Worth of a position for its side to move, `ply` moves after the real one. */
  const search = (q: Position, depth: number, alpha: number, beta: number, ply: number): number => {
    tick();
    if (ply > 24) return judge(q);
    const check = inCheck(q);
    // At the end of the depth only captures count, and a side may also stop to capture.
    const quiet = depth <= 0 && !check;
    const stand = quiet ? judge(q) : alpha;
    if (stand >= beta) return stand;
    if (q.clock >= 100) return 0;
    const floor = Math.max(alpha, stand);
    return best(q, sorted(q, candidates(q, quiet)), depth, floor, beta, ply) ?? (quiet ? floor : check ? ply - MATE : 0);
  };

  let moves = sorted(p, legalMoves(p));
  let choice = moves[0] ?? null;
  try {
    for (let depth = 1; depth < 12 && moves.length > 1; depth++) {
      let alpha = -Infinity;
      let found = moves[0];
      for (const move of moves) {
        const next = play(p, move);
        // A repeated position is worth nothing, so the better side avoids it.
        const score = seen.includes(keyOf(next)) ? 0 : -search(next, depth - 1, -Infinity, -alpha, 1);
        if (score <= alpha) continue;
        alpha = score;
        found = move;
      }
      choice = found;
      moves = [found, ...moves.filter((m) => m !== found)];
      if (Math.abs(alpha) > MATE - 100) break;
    }
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
  }
  return choice;
}
