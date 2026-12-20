// The time that players spend on each tile of the city. It has no graphics, so a test can drive it.
import { COLS, DEPTH, toTile } from './city.ts';
import type { Point } from './city.ts';

/** Map of the time that players spend on each tile. */
export class Heat {
  /** Seconds on each tile, row by row: of this player and of the players that this page has seen. */
  readonly seconds = new Float32Array(COLS * DEPTH);
  /** Seconds of this player alone, since the last report. */
  private own = new Map<number, number>();

  /** Adds a moment of this player and of the other ones. Places outside the map do not count. */
  add(self: Point, others: Point[], dt: number): void {
    const tile = this.count(self, dt);
    if (tile !== null) this.own.set(tile, (this.own.get(tile) ?? 0) + dt);
    for (const other of others) this.count(other, dt);
  }

  /** Time on each tile as a part of the longest time, from 0 to 1. The root of it also shows the tiles with a short time. */
  levels(): Float32Array {
    const most = this.seconds.reduce((a, b) => Math.max(a, b), 0) || 1;
    return this.seconds.map((seconds) => Math.sqrt(seconds / most));
  }

  /** Full seconds of this player on each tile since the last report, as { "x,y": seconds }; null if there are none. */
  report(): Record<string, number> | null {
    const tiles = [...this.own].map(([tile, seconds]) => [`${tile % COLS},${Math.floor(tile / COLS)}`, Math.round(seconds)] as const).filter(([, seconds]) => seconds > 0);
    this.own.clear();
    return tiles.length ? Object.fromEntries(tiles) : null;
  }

  /** Adds seconds to the tile of a place, and returns its number, or null outside the map. */
  private count({ x, z }: Point, dt: number): number | null {
    const [column, row] = [toTile(x), toTile(z)];
    if (column < 0 || row < 0 || column >= COLS || row >= DEPTH) return null;
    const tile = row * COLS + column;
    this.seconds[tile] += dt;
    return tile;
  }
}
