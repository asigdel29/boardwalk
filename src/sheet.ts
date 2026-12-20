// A sheet of paper that hangs from its top edge, follows a finger and tears. It has no graphics, so a test can drive it.

/** Distance between neighbouring points must grow by this factor before the paper tears. */
const TEAR = 1.55;

/** Fall of the paper in pixels a second for each second. */
const GRAVITY = 1900;

/** Part of the movement that stays after one step. */
const DRAG = 0.985;

/** Rounds of the solver in one step, and the fixed time of a step in seconds. */
const ROUNDS = 5;
const STEP = 1 / 90;

/** Largest number of tears in one step, so that a hard pull opens a line and not a cloud of scraps. */
const HASTE = 14;

/** Pairs of corners of a cell that keep their distance in cells: four edges and two diagonals. Corners go around the cell. */
const BARS = [[0, 1, 1], [3, 2, 1], [0, 3, 1], [1, 2, 1], [0, 2, Math.SQRT2], [1, 3, Math.SQRT2]];

/** Rectangle of paper made of square cells. Lengths are in pixels, y goes down and z comes toward the viewer. */
export class Sheet {
  /** Height of the window and size of one cell. */
  private readonly height: number;
  readonly cell: number;
  /** Place and earlier place of each point as x, y, z, with room for the points that tears add. */
  readonly place: Float32Array;
  private readonly before: Float32Array;
  /** Place of each point on the printed page, from 0 to 1. */
  readonly print: Float32Array;
  /** Four points of each cell, around the cell from its upper left corner. */
  readonly cells: Uint32Array;
  /** Number of points. */
  count = 0;
  /** Number of tears. */
  tears = 0;
  /** True for the points that hold the sheet. */
  private readonly pins: Uint8Array;
  /** Cells at each point. */
  private readonly owners: number[][] = [];
  private readonly grips = new Map<number, { points: Map<number, [number, number]>; x: number; y: number }>();
  private spare = 0;

  constructor(width: number, height: number, cell: number) {
    this.height = height;
    this.cell = cell;
    const columns = Math.ceil(width / cell) + 2;
    const rows = Math.ceil(height / cell) + 2;
    // In the worst case no two cells share a point.
    const room = columns * rows * 4;
    this.place = new Float32Array(room * 3);
    this.before = new Float32Array(room * 3);
    this.print = new Float32Array(room * 2);
    this.pins = new Uint8Array(room);
    this.cells = new Uint32Array(columns * rows * 4);
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        // The sheet is one cell larger than the window on each side.
        const x = (i - columns / 2) * cell + width / 2;
        const y = (j - 1) * cell;
        this.addPoint(x, y, 0, x / width, y / height, j === 0);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const a = j * (columns + 1) + i;
        const c = j * columns + i;
        [a, a + 1, a + columns + 2, a + columns + 1].forEach((point, corner) => {
          this.cells[c * 4 + corner] = point;
          this.owners[point].push(c);
        });
      }
    }
  }

  /** Takes hold of the paper under a finger. */
  grab(finger: number, x: number, y: number): void {
    const points = new Map<number, [number, number]>();
    for (let i = 0; i < this.count; i++) {
      const [dx, dy] = [this.place[i * 3] - x, this.place[i * 3 + 1] - y];
      if (Math.hypot(dx, dy) < this.cell * 1.3) points.set(i, [dx, dy]);
    }
    this.grips.set(finger, { points, x, y });
  }

  /** Moves a finger that holds the paper. */
  move(finger: number, x: number, y: number): void {
    const grip = this.grips.get(finger);
    if (grip) Object.assign(grip, { x, y });
  }

  /** Lets go of the paper. */
  release(finger: number): void {
    this.grips.delete(finger);
  }

  /** Opens all pins, so that the rest of the sheet falls. */
  drop(): void {
    this.pins.fill(0);
    this.grips.clear();
  }

  /** True when no part of the sheet is in the window. */
  get gone(): boolean {
    for (let i = 0; i < this.count; i++) if (this.place[i * 3 + 1] < this.height + this.cell) return false;
    return true;
  }

  /** Advances the paper by some seconds, in steps of a fixed length. */
  advance(seconds: number): void {
    this.spare = Math.min(0.1, this.spare + seconds);
    for (; this.spare >= STEP; this.spare -= STEP) this.step();
  }

  /** Moves the points, pulls neighbours together and tears where that is not enough. */
  private step(): void {
    this.fall();
    for (let round = 0; round < ROUNDS; round++) {
      this.hold();
      // The order from the top to the bottom lets the pins carry the whole sheet in one round.
      for (let c = 0; c < this.cells.length; c += 4) for (const [a, b, rest] of BARS) this.pull(this.cells[c + a], this.cells[c + b], rest * this.cell);
    }
    this.hold();
    this.tear();
  }

  /** Moves each free point by its speed and its weight. */
  private fall(): void {
    const { place, before, pins } = this;
    for (let i = 0; i < this.count; i++) {
      if (pins[i]) continue;
      for (let a = i * 3; a < i * 3 + 3; a++) {
        const now = place[a];
        place[a] += (now - before[a]) * DRAG + (a % 3 === 1 ? GRAVITY * STEP * STEP : 0);
        before[a] = now;
      }
    }
  }

  /** Opens the edges of cells that are too long. */
  private tear(): void {
    let left = HASTE;
    for (let c = 0; c < this.cells.length && left; c += 4) {
      for (let bar = 0; bar < 4 && left; bar++) {
        const [a, b] = [this.cells[c + BARS[bar][0]], this.cells[c + BARS[bar][1]]];
        if (this.distance(a, b) > this.cell * TEAR && (this.split(a, b) || this.split(b, a))) left--;
      }
    }
  }

  /** Puts the points under the fingers where the fingers are, a little toward the viewer. */
  private hold(): void {
    for (const { points, x, y } of this.grips.values()) {
      for (const [i, [dx, dy]] of points) this.place.set([x + dx * 0.7, y + dy * 0.7, this.cell * 0.9], i * 3);
    }
  }

  /** Length of the line between two points. */
  private distance(a: number, b: number): number {
    const p = this.place;
    return Math.hypot(p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]);
  }

  /** Brings two points of one cell back to their distance on flat paper. */
  private pull(a: number, b: number, rest: number): void {
    const { place: p, pins } = this;
    const length = this.distance(a, b) || 1;
    // Paper resists a pull and folds easily.
    const error = ((length - rest) / length) * (length > rest ? 1 : 0.25);
    const [wa, wb] = pins[a] ? [0, pins[b] ? 0 : 1] : pins[b] ? [1, 0] : [0.5, 0.5];
    for (let k = 0; k < 3; k++) {
      const way = (p[b * 3 + k] - p[a * 3 + k]) * error;
      p[a * 3 + k] += way * wa;
      p[b * 3 + k] -= way * wb;
    }
  }

  /** Splits point a, so that its cells on the side of b get a point of their own. False if all cells are on one side. */
  private split(a: number, b: number): boolean {
    const { place: p } = this;
    const way = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]);
    const side = (c: number): boolean => {
      let dot = 0;
      for (let k = 0; k < 3; k++) {
        let middle = 0;
        for (let corner = 0; corner < 4; corner++) middle += p[this.cells[c * 4 + corner] * 3 + k] / 4;
        dot += (middle - p[a * 3 + k]) * way[k];
      }
      return dot > 0;
    };
    const toward = this.owners[a].filter(side);
    if (!toward.length || toward.length === this.owners[a].length) return false;
    const twin = this.addPoint(p[a * 3], p[a * 3 + 1], p[a * 3 + 2], this.print[a * 2], this.print[a * 2 + 1], false);
    this.before.copyWithin(twin * 3, a * 3, a * 3 + 3);
    for (const c of toward) {
      for (let corner = c * 4; corner < c * 4 + 4; corner++) if (this.cells[corner] === a) this.cells[corner] = twin;
    }
    this.owners[a] = this.owners[a].filter((c) => !toward.includes(c));
    this.owners[twin] = toward;
    this.tears++;
    return true;
  }

  /** Adds a point and returns its number. */
  private addPoint(x: number, y: number, z: number, u: number, v: number, pinned: boolean): number {
    const i = this.count++;
    this.place.set([x, y, z], i * 3);
    this.before.set([x, y, z], i * 3);
    this.print.set([u, v], i * 2);
    this.pins[i] = Number(pinned);
    this.owners[i] = [];
    return i;
  }
}
