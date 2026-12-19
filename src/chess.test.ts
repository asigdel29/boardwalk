// Tests for the rules of chess against known move counts, and for the opponent.
import assert from 'node:assert/strict';
import test from 'node:test';
import { keyOf, legalMoves, opening, play, readFen, resultOf, think } from './chess.ts';
import type { Position } from './chess.ts';

/** Number of move sequences of a length. */
function count(p: Position, depth: number): number {
  const moves = legalMoves(p);
  return depth === 1 ? moves.length : moves.reduce((sum, move) => sum + count(play(p, move), depth - 1), 0);
}

test('move counts agree with the published numbers', () => {
  assert.equal(count(opening(), 4), 197281);
  // Castling, en passant and pins.
  assert.equal(count(readFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), 3), 97862);
  assert.equal(count(readFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'), 4), 43238);
});

test('mate, stalemate and repetition end the game', () => {
  assert.equal(resultOf(readFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq -'), []), 'black');
  assert.equal(resultOf(readFen('7k/5Q2/6K1/8/8/8/8/8 b - -'), []), 'draw');
  const key = keyOf(opening());
  assert.equal(resultOf(opening(), [key, key, key]), 'draw');
  assert.equal(resultOf(opening(), [key]), null);
});

test('the opponent takes a mate in one and a free queen', () => {
  const mate = readFen('6k1/5ppp/8/8/8/8/8/R6K w - -');
  assert.equal(resultOf(play(mate, think(mate, 300)!), []), 'white');
  const free = readFen('3qk3/8/8/8/8/8/8/3RK3 w - -');
  assert.equal(think(free, 300)!.to, 3);
});
