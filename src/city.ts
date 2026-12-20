// City plan: the tile map, the shape of the ground, and the walkability and path queries.
// The map is "StephCity", an example save of amilich/isometric-city (MIT licence), with a chess square, a garage,
// a dirt track and an avenue to the north bridge added.

/** Side of one board square in metres. */
export const TILE = 8;

/** Side of one chunk of the city mesh in tiles. */
export const CHUNK = 7;

/** Kerb height of a plot above the street, in metres. */
export const KERB = 0.2;

/** One character per tile; the first tile of a large building holds its letter, the rest are '.'. */
const ROWS = [
  'w,T~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~TThhww,wW.',
  ',H.H.~~~~~~~~~~~~~~~~~~t##==#=======#~~b.TA.A.hz..',
  ',....h~~~~~~~~~~~~~~~~~dp~~~=~~~~~~~###..h....hzS.',
  'TA.hhh#~~~~~~~~~~~~~~~~~~~~~=~~~~~~~~y.TA.whhhhP..',
  'h..hTh#f~~~~~~~~~~~~~~~~~~~~=~~~~~~~P..k..hhhH.Fww',
  '~S.H.h#ffwwW.W.hhhP#W.W.W.,w#TTwTW.W.FB.S.Fhh..H.w',
  '~....h#fwwT....TThh#......wh#wwww....T....,A.A...w',
  '~~TzTh#fK..K..fffH.#sM..sL..#sssM..sM..M..#....b.P',
  '~~~kS.#g......fff..#h...s...#Fss...p......#A.A...~',
  '~~~~..#f......ffK..#h...s...#sss...s......#....TT~',
  '~~~~~h#K..fH.fff...#hssss,ss#H.sss,M..ssss#A.A.F~~',
  '~~~~~h#...f..K.....#hhhhhhss#..ssS....sM..#....~~~',
  '~~~~~k#...K.....,,f#hhhhhhss#sssP.....p...#y.T~~~~',
  '~~~~~h#,Pf......,,f#hA.hA.###sssM..ssss...#..~~~~~',
  '~~~~~T#K.....fffK..#h..,..#M..ss...shhhhps#h+~~~~~',
  '~~~~~+#...FfffA....#A.A.hh#...S....shhhhD.#,+~~~~~',
  '~~~~~+#...ffff.....#....hh#.....sssshhhh..#,+~~~~~',
  '~~~~~+#######################################~~~~~',
  '~~~~~+#ss#hhhhhA.hh#A.A.h,xffffhhh#+++++++++#~~~~~',
  '~~~~~+#ss#iU..P..hh#....h,xffffhW.#A.A.A.hhh#~~~~~',
  '~~~~~+#ss#h...S.khh#hA.H.hxwssFP..#......A.h#~~~~~',
  '~~~~~+#ss#h.....kww#h....hxssssX..#A.A.hh..h#~~~~~',
  '~~~~~+#ss#hhhhhhH.h#hpha.hxM..s...#....hhhww#~~~~~',
  '~~~~~+#s#S.hH.hF..h#Fgh..hx...s...#A.A.ha.W.#~~~~~',
  '~~~~~+#s#..h..phhh,#hhhhhhx...sGPF#....h....#~~~~~',
  '~~~~~+#######################################~~~~~',
  '~~~~~+#S.#A.A.ha.hh#A.A.FFA.PhhhhhS.thhha.a.#~~~~~',
  '~~~~~+#..#....h..Ph#....hh..thS.H...tS.h....#~~~~~',
  '~~~~~+#A.#PhhhFha.h#A.hhU..cC.....pdd..hhL..#~~~~~',
  '~~~~~+#..#hH.hhh..h#..A....P..ppp~~~~~~~h...#~~~~~',
  '~~~~~+#hh#h..A.hhhT#hh.....O.iS.d~~~~~~~~...#~~~~~',
  '~~~~~+#hh#hhh..hhh~~~hhhTTo..p..#========####~~~~~',
  '~~~~~##hw#hH.TT~~~~~~~Tpb.topp###~~~~~~~~hhh#~~~~~',
  '~~~~~+#hw#h..P~~~~~~~~~d..~~~~#o~~~~~~~~,m..#~~~~~',
  '~~~~~+#ss#sshh~~~~~~~~~d~~~~~~=~~~~~~~~~h...#~~~~~',
  '~~~~~+#ss#####~~~~~~~~~~~~~~~~=~~~~~~~~dh...#~~~~~',
  '~~~~++#H.Pssp#~~~~~~~~~~~~~~~~=~~p~~h~dphhhh#~~~~~',
  '~~~~+##..sssh#~~~~~~~~~~~~~~~~=~~TpT#########~~~~~',
  '~~d~+#sU..ssh##~~~~~~~p~~~~~~~=~~~TP#N.t#Q..#h~~~~',
  '~b.~+#s...ssFp#h~~~~~Pzz~~~~~~=~~hgh#..t#...#hw~~~',
  ',..~+#s...ssFz#hU..wwL..~~~~~~=~~hgw#B.i#...#hW.~~',
  'l.nw+#ssssssPP#h...S....~~~~~~=~~hH.#..p#fff#h..d~',
  '..nw+#ssssssS.#h........hhhhho#,hh..#ssF#########T',
  'r..T+#S.,wW...#######################ssw#hhfR...#h',
  '...w+#..Pw..hh#hhhhhhhhhhhhhhwThhThT#sss#fff....#h',
  '...w+##########S.hh~~~~~~~~~~~~~~~~~#####U......#w',
  'E...+fK..fffffh..h~~~~~~~~~~~~~~~~~~~shh#.......#h',
  '....+f...fffffW.i~~~~~~~~~~~~~~~~~~~~~ss#...ffff#h',
  '....wf...fH.ff..~~~~~~~~~~~~~~~~~~~~~~~s#########h',
  '....wfffff..ff~~~~~~~~~~~~~~~~~~~~~~~~~~Thhhhhhhhh',
];

/** Map width in tiles. */
export const COLS = ROWS[0].length;

/** Map depth in tiles. */
export const DEPTH = ROWS.length;

/** Footprint side, in tiles, of every building larger than one tile. */
const SIZE: Record<string, number> = {
  A: 2, a: 2, H: 2, S: 2, W: 2, C: 2, O: 2, b: 2, M: 3, U: 3, L: 3, m: 3, K: 3, E: 4, R: 4, B: 2, l: 2, r: 3, N: 2, Q: 3, D: 2, y: 2, X: 3,
};

/** Letters that a walker can cross. */
const OPEN = '#=+,TpgdbxXNBkyzr';

/** Letters whose ground lies at street level; all other plots have a kerb. */
export const LOW = '#=dbx';

/** Way to the front after 0 to 3 quarter turns, as the sine and the cosine: south, east, north, west. */
export const SIDES: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/** A building or ground feature, with its footprint origin and side in tiles. */
export type Lot = { code: string; x: number; y: number; size: number };

/** A point on the ground in metres. */
export type Point = { x: number; z: number };

/** A point in space in metres. */
export type Place = Point & { y: number };

/** Edges of a box on the ground in metres. */
export type Box = { x0: number; x1: number; z0: number; z1: number };

/** Every lot on the map; bare plots have the code '.'. */
export const LOTS: Lot[] = [];

/** The code that covers each tile, with large buildings filled in. */
const cover: string[] = new Array(COLS * DEPTH).fill('');

for (let y = 0; y < DEPTH; y++) {
  for (let x = 0; x < COLS; x++) {
    if (cover[y * COLS + x]) continue;
    // Some meadows hold a giant chess piece, which has a letter of its own.
    const code = ROWS[y][x] === ',' && tileRandom(x, y, 5) < 0.45 ? '*' : ROWS[y][x];
    const size = SIZE[code] ?? 1;
    LOTS.push({ code, x, y, size });
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) cover[(y + j) * COLS + x + i] = code;
    }
  }
}

/** Repeatable pseudo-random number in [0, 1) for a tile, so the city looks the same on each load. */
export function tileRandom(x: number, y: number, salt = 0): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** The map letter that covers a tile, or '~' outside the map. */
export function codeAt(x: number, y: number): string {
  return x < 0 || y < 0 || x >= COLS || y >= DEPTH ? '~' : cover[y * COLS + x];
}

/** True if a walker can cross the tile. */
export function isOpen(x: number, y: number): boolean {
  return OPEN.includes(codeAt(x, y));
}

/** True for tiles that carry cars. */
export function isStreet(x: number, y: number): boolean {
  const code = codeAt(x, y);
  return code === '#' || code === '=';
}

/** Tile index of a coordinate in metres. */
export function toTile(metres: number): number {
  return Math.floor(metres / TILE);
}

/** Centre of a tile in metres. */
export function centre(x: number, y: number): Point {
  return { x: (x + 0.5) * TILE, z: (y + 0.5) * TILE };
}

/** Metres from the middle of a street to the lane on its right side. */
export const LANE = 1.7;

/** Step from a tile to the one beside it. */
export type Way = readonly number[];

/** Point in a tile where the line that comes in one direction meets the line that leaves in another. Both lines are at a distance on the right side. */
export function bend([x, y]: Way, [ax, ay]: Way, [bx, by]: Way, aside: number): Point {
  const c = centre(x, y);
  const straight = ax === bx && ay === by;
  return { x: c.x - (straight ? ay : ay + by) * aside, z: c.z + (straight ? ax : ax + bx) * aside };
}

/** True if those who walk or drive can cross the street in a tile: at a crossing, or where a street ends and they turn back. */
export function crosses(x: number, y: number): boolean {
  return SIDES.filter(([dx, dy]) => isStreet(x + dx, y + dy)).length !== 2;
}

/** Dirt track: the column of tiles, and the first and last row. */
export const TRACK = { x: 26, from: 18, to: 24 };

/** Height of the track at a distance in metres from its north end, and from its centre line. */
export function trackHeight(along: number, aside: number): number {
  // Each face gets steeper toward its lip, which throws a fast ride into the air.
  const face = (from: number, lip: number, height: number, bend: number): number => {
    const t = (along - from) / (lip - from);
    return t < 0 || t > 1 ? 0 : height * t ** bend;
  };
  // A double jump, four waves, and a table top. Each of them works in both directions.
  const double = face(5, 11, 1.7, 1.5) + face(23, 17, 1.7, 1.5);
  const waves = along > 26 && along < 38 ? 0.45 * Math.sin(((along - 26) * Math.PI) / 3) ** 2 : 0;
  const table = along > 46 && along < 49 ? 1 : face(41, 46, 1, 1.2) + face(54, 49, 1, 1.2);
  return Math.max(double, waves, table) * clamp((3.6 - Math.abs(aside)) / 0.9, 0, 1);
}

/** Wooden ramp in the middle of a street: the low end, and the quarter turns from +z to the way up. */
type Ramp = { x: number; z: number; turns: number };

/** Length, width and height of a wooden ramp in metres. */
export const RAMP = { length: 4.4, width: 1.8, height: 1.3 };

/** Every wooden ramp on the streets. */
export const RAMPS: Ramp[] = [
  { x: 116, z: 204, turns: 1 }, { x: 316, z: 204, turns: 3 }, { x: 108, z: 140, turns: 3 }, { x: 300, z: 140, turns: 1 },
  { x: 156, z: 176, turns: 0 }, { x: 52, z: 164, turns: 2 }, { x: 52, z: 252, turns: 0 }, { x: 148, z: 348, turns: 1 },
  { x: 236, z: 348, turns: 3 }, { x: 356, z: 172, turns: 0 }, { x: 228, z: 68, turns: 2 }, { x: 244, z: 306, turns: 2 },
];

/** Thin wall at the high end of a ramp; it stops those who come from the wrong side. */
export function rampEnd({ x, z, turns }: Ramp): Box {
  const [sin, cos] = SIDES[turns];
  const [endX, endZ] = [x + sin * (RAMP.length + 0.1), z + cos * (RAMP.length + 0.1)];
  const [wide, deep] = [cos ? RAMP.width / 2 : 0.08, cos ? 0.08 : RAMP.width / 2];
  return { x0: endX - wide, x1: endX + wide, z0: endZ - deep, z1: endZ + deep };
}

/** Surface height of a wooden ramp at a fraction of its length. */
export function rampHeight(t: number): number {
  return RAMP.height * t ** 1.5;
}

/** Height that a jump adds to the ground at a point; only streets and the track have jumps. */
export function jumpHeight(p: Point): number {
  const x = toTile(p.x);
  const y = toTile(p.z);
  const code = codeAt(x, y);
  if (code === 'x') return trackHeight(p.z - TRACK.from * TILE, p.x - centre(x, y).x);
  if (!isStreet(x, y)) return 0;
  for (const ramp of RAMPS) {
    const dx = p.x - ramp.x;
    const dz = p.z - ramp.z;
    if (dx * dx + dz * dz > RAMP.length ** 2 + 1) continue;
    const [sin, cos] = SIDES[ramp.turns];
    const along = (dx * sin + dz * cos) / RAMP.length;
    if (along >= 0 && along <= 1 && Math.abs(dx * cos - dz * sin) <= RAMP.width / 2) return rampHeight(along);
  }
  return 0;
}

/** Height of the ground at a point: streets are low, plots have a kerb, and the jumps and the chessboard rise. */
export function groundHeight(p: Point): number {
  const code = codeAt(toTile(p.x), toTile(p.z));
  if (LOW.includes(code)) return jumpHeight(p);
  return code === 'X' && Math.max(Math.abs(p.x - BOARD.x), Math.abs(p.z - BOARD.z)) < 10 ? BOARD.floor : KERB;
}

/** Nearest number from low to high. */
export const clamp = (n: number, low: number, high: number): number => Math.max(low, Math.min(high, n));

/** Distance between two points on the map; heights do not count. */
export const apart = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.z - a.z);

/** Turns an angle toward another one by the shorter way. */
export function turnTo(from: number, to: number, amount: number): number {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * Math.min(1, amount);
}

/** Place where the hero starts, in tiles, and his direction in degrees. */
export const START = { x: 34, y: 31, yaw: 235 };

/** Kinds of ride. */
export type Mount = 'horse' | 'bike';

/** Place where a ride waits: position in metres and direction in radians. */
export type Station = { kind: Mount; x: number; z: number; heading: number };

/** Station from a position in tiles and a direction in quarter turns. */
const station = (kind: Mount, x: number, y: number, turns: number): Station => (
  { kind, x: x * TILE, z: y * TILE, heading: (turns * Math.PI) / 2 });

/** Every ride at the start of the game. */
export const STATIONS: Station[] = [
  // Near the start, at the garage, beside the chess square and at the dirt track.
  station('horse', 35.2, 31.86, 1), station('bike', 33.75, 31.14, 1),
  station('bike', 31.25, 25.13, 1), station('bike', 31.55, 25.13, 1), station('bike', 31.85, 25.13, 1),
  station('horse', 34.13, 21.6, 0), station('horse', 34.13, 22.4, 0), station('horse', 34.13, 23.2, 0),
  station('bike', 26.2, 17.14, 1), station('bike', 26.8, 25.86, 3),
  // City hall, stadium, fun fair, airport, the mountain, the north bridge and the west streets.
  station('horse', 19.86, 28.4, 2), station('horse', 19.86, 29, 2), station('bike', 40.14, 39.4, 0), station('horse', 48.14, 44.6, 0),
  station('bike', 6.14, 45.3, 0), station('bike', 3.3, 43.7, 3), station('horse', 3.7, 43.3, 3), station('horse', 28.14, 6.6, 0),
  station('bike', 28.86, 12.4, 2), station('bike', 9.14, 20.6, 0), station('horse', 9.86, 30.4, 2), station('horse', 19.14, 11.4, 0),
];

/** Middle of the giant chessboard, the side of one square, and the height of its floor, in metres. */
export const BOARD = { x: 32.5 * TILE, z: 22.5 * TILE, square: 2.3, floor: KERB + 0.2 };

/** Fun fair: the middle of its lot in metres, its quarter turns, and the hub of its big wheel inside the lot. */
export const FAIR = { x: 46 * TILE, z: 45 * TILE, turns: 1, hub: [-8, 9.4, -8] };

/** Side of a cell of the path finder in metres. */
const CELL = 2;

/** Size of the map in cells. */
const [WIDE, DEEP] = [(COLS * TILE) / CELL, (DEPTH * TILE) / CELL];

/** Room in metres that a walker needs beside a solid thing. */
const ROOM = 0.6;

/** 1 for every cell that a walker can cross, by row. */
const free = Uint8Array.from({ length: WIDE * DEEP }, (_, i) => Number(isOpen(toTile((i % WIDE) * CELL), toTile(Math.floor(i / WIDE) * CELL))));

/** Number of the cell under a point, or -1 outside the map. */
function cellAt({ x, z }: Point): number {
  return x < 0 || z < 0 || x >= COLS * TILE || z >= DEPTH * TILE ? -1 : Math.floor(z / CELL) * WIDE + Math.floor(x / CELL);
}

/** Centre of a cell in metres. */
function cellCentre(cell: number): Point {
  return { x: ((cell % WIDE) + 0.5) * CELL, z: (Math.floor(cell / WIDE) + 0.5) * CELL };
}

/** Closes the cells around a solid box, so that paths go around it. */
export function closeBox({ x0, x1, z0, z1 }: Box): void {
  for (let y = Math.max(0, Math.floor((z0 - ROOM) / CELL)); y < Math.min(DEEP, (z1 + ROOM) / CELL); y++) {
    for (let x = Math.max(0, Math.floor((x0 - ROOM) / CELL)); x < Math.min(WIDE, (x1 + ROOM) / CELL); x++) free[y * WIDE + x] = 0;
  }
}

/** True if a walker can stand at a point and has room there. */
export function isFree(p: Point): boolean {
  return free[cellAt(p)] === 1;
}

/** True if a straight walk between two points stays on free cells. */
function isClear(a: Point, b: Point): boolean {
  const steps = Math.ceil(apart(a, b));
  const length = steps || 1;
  // Two parallel probes keep the shoulders of the walker clear of corners.
  const nx = ((b.z - a.z) / length) * 0.7;
  const nz = ((a.x - b.x) / length) * 0.7;
  for (let i = 0; i <= steps; i++) {
    const x = a.x + ((b.x - a.x) * i) / length;
    const z = a.z + ((b.z - a.z) * i) / length;
    if (!isFree({ x: x + nx, z: z + nz }) || !isFree({ x: x - nx, z: z - nz })) return false;
  }
  return true;
}

/** For each cell the one before it on a shortest way from the start, or -1. The search ends at the goal. */
function explore(start: number, goal: number): Int32Array {
  const previous = new Int32Array(WIDE * DEEP).fill(-1);
  previous[start] = start;
  const queue = [start];
  for (let head = 0; head < queue.length && previous[goal] < 0; head++) {
    const x = queue[head] % WIDE;
    const y = Math.floor(queue[head] / WIDE);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const next = ny * WIDE + nx;
      if (nx < 0 || nx >= WIDE || !free[next] || previous[next] >= 0) continue;
      previous[next] = queue[head];
      queue.push(next);
    }
  }
  return previous;
}

/** Way points from one point to another, or null if there is no way. An end without room gets a straight step to or from the nearest free cell. */
export function findPath(from: Point, to: Point): Point[] | null {
  const first = nearestFree(from);
  const last = nearestFree(to);
  const start = cellAt(first);
  const goal = cellAt(last);
  const previous = explore(start, goal);
  if (previous[goal] < 0) return null;
  const path: Point[] = [last];
  for (let cell = previous[goal]; cell !== start; cell = previous[cell]) path.push(cellCentre(cell));
  path.reverse();
  const out: Point[] = first === from ? [] : [first];
  let at = first;
  for (let i = 0; i < path.length; i++) {
    // A straight walk skips the way points between its ends.
    while (i + 1 < path.length && isClear(at, path[i + 1])) i++;
    out.push(path[i]);
    at = path[i];
  }
  return last === to ? out : [...out, to];
}

/** The point itself if it is free, or else the centre of the nearest free cell. */
export function nearestFree(p: Point): Point {
  if (isFree(p)) return p;
  let best = p;
  let bestDistance = Infinity;
  for (let cell = 0; cell < free.length; cell++) {
    if (!free[cell]) continue;
    const c = cellCentre(cell);
    const distance = apart(c, p);
    if (distance < bestDistance) {
      best = c;
      bestDistance = distance;
    }
  }
  return best;
}
