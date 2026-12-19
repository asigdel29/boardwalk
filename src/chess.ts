// Rules of chess and a small opponent. Squares count from a8 (0) to h1 (63); white pieces are positive numbers.

/** Piece numbers; black pieces have the same numbers with a minus sign. */
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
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

const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const ROYAL = [...DIAGONAL, ...STRAIGHT];

/** Reads the first four fields of a FEN text. */
export function readFen(fen: string): Position {
  const [rows, side, rights, passant] = fen.split(' ');
  const board = new Int8Array(64);
  let at = 0;
  for (const c of rows.replaceAll('/', '')) {
    if (c >= '1' && c <= '8') at += Number(c);
    else board[at++] = (' PNBRQK'.indexOf(c.toUpperCase())) * (c === c.toUpperCase() ? 1 : -1);
  }
  const flags = [...rights].reduce((sum, c) => sum + ({ K: 1, Q: 2, k: 4, q: 8 }[c] ?? 0), 0);
  return { board, side: side === 'w' ? 1 : -1, rights: flags, passant: passant === '-' ? -1 : 'abcdefgh'.indexOf(passant[0]) + (8 - Number(passant[1])) * 8, clock: 0 };
}

/** Position at the start of a game. */
export function opening(): Position {
  return readFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
}

/** Square at a step from another one, or -1 outside the board. */
function at(square: number, dx: number, dy: number): number {
  const x = (square % 8) + dx;
  const y = (square >> 3) + dy;
  return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : y * 8 + x;
}

/** True if a side attacks a square. */
function attacked(board: Int8Array, square: number, by: number): boolean {
  for (const dx of [-1, 1]) {
    const p = at(square, dx, by);
    if (p >= 0 && board[p] === by * PAWN) return true;
  }
  for (const [dx, dy] of JUMPS) {
    const p = at(square, dx, dy);
    if (p >= 0 && board[p] === by * KNIGHT) return true;
  }
  for (let way = 0; way < 8; way++) {
    const [dx, dy] = ROYAL[way];
    const slider = way < 4 ? BISHOP : ROOK;
    for (let p = at(square, dx, dy), steps = 1; p >= 0; p = at(p, dx, dy), steps++) {
      const piece = board[p] * by;
      if (!board[p]) continue;
      if (piece === slider || piece === QUEEN || (piece === KING && steps === 1)) return true;
      break;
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

/** Moves that follow the way of each piece; some may leave the king in check. */
function candidates(p: Position, capturesOnly: boolean): Move[] {
  const { board, side } = p;
  const moves: Move[] = [];
  const add = (from: number, to: number, victim = board[to] ? to : -1, rook: Move['rook'] = null): void => {
    if (capturesOnly && victim < 0) return;
    moves.push({ from, to, victim, rook, queen: Math.abs(board[from]) === PAWN && (to < 8 || to > 55) });
  };
  for (let from = 0; from < 64; from++) {
    const piece = board[from] * side;
    if (piece <= 0) continue;
    if (piece === PAWN) {
      const one = at(from, 0, -side);
      if (one >= 0 && !board[one]) {
        add(from, one);
        const two = at(one, 0, -side);
        if (from >> 3 === (side > 0 ? 6 : 1) && !board[two]) add(from, two);
      }
      for (const dx of [-1, 1]) {
        const to = at(from, dx, -side);
        if (to < 0) continue;
        if (board[to] * side < 0) add(from, to);
        else if (to === p.passant) add(from, to, to + side * 8);
      }
      continue;
    }
    const ways = piece === KNIGHT ? JUMPS : piece === BISHOP ? DIAGONAL : piece === ROOK ? STRAIGHT : ROYAL;
    for (const [dx, dy] of ways) {
      for (let to = at(from, dx, dy); to >= 0; to = at(to, dx, dy)) {
        if (board[to] * side <= 0) add(from, to);
        if (board[to] || piece === KNIGHT || piece === KING) break;
      }
    }
    if (piece !== KING || capturesOnly || attacked(board, from, -side)) continue;
    const [near, far] = side > 0 ? [1, 2] : [4, 8];
    if (p.rights & near && !board[from + 1] && !board[from + 2] && !attacked(board, from + 1, -side)) add(from, from + 2, -1, [from + 3, from + 1]);
    if (p.rights & far && !board[from - 1] && !board[from - 2] && !board[from - 3] && !attacked(board, from - 1, -side)) add(from, from - 2, -1, [from - 4, from - 1]);
  }
  return moves;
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

/** Worth of the position for the side to move: material, a place in the middle, and advanced pawns. */
function judge(p: Position): number {
  let sum = 0;
  let officers = 0;
  for (const piece of p.board) officers += Math.abs(piece) > PAWN ? 1 : 0;
  for (let i = 0; i < 64; i++) {
    const piece = p.board[i];
    if (!piece) continue;
    const side = Math.sign(piece);
    const kind = Math.abs(piece);
    const middle = 3.5 - Math.max(Math.abs((i % 8) - 3.5), Math.abs((i >> 3) - 3.5));
    const march = side > 0 ? 6 - (i >> 3) : (i >> 3) - 1;
    let worth = WORTH[kind];
    if (kind === PAWN) worth += march * march * 1.5 + middle * 8;
    else if (kind === KING) worth += (officers > 6 ? -1 : 1) * middle * 14;
    else worth += middle * (kind === KNIGHT ? 16 : kind === BISHOP ? 10 : 3) - (kind < ROOK && march < 0 ? 12 : 0);
    sum += side * worth;
  }
  return sum * p.side;
}

const MATE = 100000;

/** Finds a move for the side to move within a time in milliseconds. */
export function think(p: Position, budget: number, seen: string[] = []): Move | null {
  const end = performance.now() + budget;
  let nodes = 0;
  const worthOf = (q: Position, m: Move): number => (m.victim >= 0 ? WORTH[Math.abs(q.board[m.victim])] * 10 - WORTH[Math.abs(q.board[m.from])] : 0) + (m.queen ? 8000 : 0);
  const sorted = (q: Position, moves: Move[]): Move[] => moves.sort((a, b) => worthOf(q, b) - worthOf(q, a));

  const search = (q: Position, depth: number, alpha: number, beta: number, ply: number): number => {
    if (++nodes % 512 === 0 && performance.now() > end) throw new RangeError('time');
    const check = inCheck(q);
    const quiet = depth <= 0 && !check;
    if (quiet || ply > 24) {
      const stand = judge(q);
      if (stand >= beta || ply > 24) return stand;
      alpha = Math.max(alpha, stand);
    }
    if (q.clock >= 100) return 0;
    let any = false;
    for (const move of sorted(q, candidates(q, quiet))) {
      const next = play(q, move);
      if (inCheck(next, q.side)) continue;
      any = true;
      const score = -search(next, depth - 1, -beta, -alpha, ply + 1);
      if (score >= beta) return score;
      alpha = Math.max(alpha, score);
    }
    if (!any && !quiet) return check ? ply - MATE : 0;
    return alpha;
  };

  let moves = sorted(p, legalMoves(p));
  let best = moves[0] ?? null;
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
      best = found;
      moves = [best, ...moves.filter((m) => m !== best)];
      if (Math.abs(alpha) > MATE - 100) break;
    }
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
  }
  return best;
}
