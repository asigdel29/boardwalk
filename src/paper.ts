// The loading screen: a printed page that covers the city, and that the player tears open.
// It needs no library, so that it hangs while the city is still on its way.
import type { CoverCopy } from './coverCopy';
import { HORSE } from './horse';
import { Sheet } from './sheet';
import { typeface } from './typeface';
import { say } from './words';

/** Cells of the paper across the window, if each one has at least 22 pixels. */
const CELLS = 34;

/** Tears times cell size, as a part of the short side of the window, that open the page. */
const ENOUGH = 1.2;

/** Places of the corners of two triangles in a cell. */
const CORNERS = [0, 1, 2, 0, 2, 3];

/** Passes over the sheet: its shadow on the city, a black rim, and the paper. Each has an offset in pixels. */
const PASSES: [kind: number, x: number, y: number][] = [[0, 9, 13], [1, -1, 0], [1, 1, 0], [1, 0, -1], [1, 0, 1], [2, 0, 0]];

/** Shader that puts the points of the sheet on the window. */
const VERTEX = `#version 300 es
in vec3 place; in vec2 print;
uniform vec2 size, offset; uniform int kind;
out vec3 at; out vec2 uv;
void main() {
  at = place; uv = print;
  vec2 p = (place.xy - size * .5) * (1. + place.z * .0012) + offset;
  gl_Position = vec4(p.x / size.x * 2., -p.y / size.y * 2., kind == 2 ? -place.z * .001 : .6, 1);
}`;

/** Shader that gives each pass its ink: a shadow in dots, a black rim, or the printed page. */
const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
in vec3 at; in vec2 uv;
uniform int kind; uniform sampler2D page;
out vec4 ink;
const float bayer[16] = float[](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) & 3;
  if (kind == 0 && ((p.x + p.y) & 1) == 0) discard;
  ink = vec4(0, 0, 0, 1);
  if (kind < 2) return;
  vec3 n = normalize(cross(dFdx(at), dFdy(at)));
  n *= sign(n.z);
  float tone = 1. - max(0., dot(n.xy, vec2(.5, -.75))) * 1.1;
  if (!gl_FrontFacing) tone *= texture(page, uv).r;
  else tone *= .66;
  ink.rgb = vec3(step((bayer[p.y * 4 + p.x] + .5) / 16., tone));
}`;

/** Draws an empty page with a frame of squares. */
function frame(pen: OffscreenCanvasRenderingContext2D): void {
  const { width, height } = pen.canvas;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = '#000';
  const side = 12;
  for (let y = 0; y * side < height; y++) {
    for (let x = 0; x * side < width; x++) {
      const rim = Math.min(x, y, Math.ceil(width / side) - 1 - x, Math.ceil(height / side) - 1 - y);
      if (rim < 2 && (x + y) % 2) pen.fillRect(x * side, y * side, side, side);
    }
  }
  pen.strokeStyle = '#000';
  pen.lineWidth = 2;
  pen.strokeRect(31, 31, width - 62, height - 62);
}

/** Draws the knight on a small board, for the middle and the foot of the board. */
function knight(pen: OffscreenCanvasRenderingContext2D, middle: number, foot: number, scale: number): void {
  pen.beginPath();
  for (const [x, y] of HORSE) pen.lineTo(middle + (x - 0.2) * scale, foot - (y - 1) * scale);
  pen.fill();
  for (const [w, y] of [[2.8, 0.75], [3.2, 0.35], [3.8, 0]]) pen.fillRect(middle - (w / 2) * scale, foot - y * scale - scale * 0.3, w * scale, scale * 0.32);
  pen.fillStyle = '#fff';
  pen.beginPath();
  pen.arc(middle + 0.45 * scale, foot - 2.95 * scale, scale * 0.14, 0, 7);
  pen.fill();
  pen.fillStyle = '#000';
}

/** Height of the letters of the title. With letters of 64 pixels, the title and the frame need 382 pixels. */
function titleSize(width: number, height: number): number {
  if (width < 382) return 48;
  return width < 560 || height < 660 ? 64 : 96;
}

/** Squares in the bar of the page. */
const SQUARES = 16;

/** The keyboard guide is still drawn as key/description pairs. */
const keys = (copy: CoverCopy): [string, string][] => [
  ['W A S D', copy.steer], ['Shift', say('run, gallop, wheelie')],
  [say('Space'), say('sword, or jump on a ride')], ['E', say('ride, get off, play chess, read a sign')],
];

/** Pixels of the stick, drag, tap and jump marks, from left to right. */
const MARKS = [
  ['..#..', '.###.', '..#..', '..#..', '#####'],
  ['.....', '.#.#.', '#####', '.#.#.', '.....'],
  ['..#..', '.....', '#.#.#', '..#..', '..#..'],
  ['..#..', '.###.', '#.#.#', '..#..', '..#..'],
];

/** Writes a line in the page face, optionally fitting it between two margins. */
type Write = (text: string, y: number, size: number, x?: number, align?: CanvasTextAlign, max?: number) => void;

/** Wraps at spaces into at most three lines, which the letterer can fit further. */
function breakCopy(pen: OffscreenCanvasRenderingContext2D, text: string, max: number): string[] {
  const rows = [''];
  for (const word of text.split(/\s+/)) {
    const i = rows.length - 1;
    const line = `${rows[i]} ${word}`.trim();
    if (rows[i] && i < 2 && pen.measureText(line).width > max) rows.push(word);
    else rows[i] = line;
  }
  return rows;
}

/** Integer scale for legible, crisp touch instructions in the low-resolution texture. */
const touchScale = (height: number): number => Math.max(1, Math.round(height / innerHeight));

/** Four touch controls fit in one row, with a small mark and room to wrap each description. */
function drawTouch(pen: OffscreenCanvasRenderingContext2D, write: Write, top: number, copy: CoverCopy): void {
  const scale = touchScale(pen.canvas.height);
  const cell = Math.min(96 * scale, (pen.canvas.width - 76) / 4);
  const touch = [[copy.stick, copy.steer], [copy.drag, copy.look], [copy.tap, copy.go], [copy.jump, copy.ramp]];
  touch.forEach(([label, description], i) => {
    const x = Math.round(pen.canvas.width / 2 + (i - 1.5) * cell);
    MARKS[i].forEach((row, y) => [...row].forEach((pixel, j) => {
      if (pixel === '#') pen.fillRect(x + (j - 2) * scale, top + y * scale, scale, scale);
    }));
    write(label, top + 21 * scale, 16 * scale, x, 'center', cell - 6);
    const size = 12 * scale;
    pen.font = `${size}px ChiKareGo2`;
    breakCopy(pen, description, cell - 6).forEach((text, j) => write(text, top + (35 + j * 13) * scale, size, x, 'center', cell - 6));
  });
}

/** Draws a row of squares. One of them turns black for each part of the city that is ready. */
function drawBar(pen: OffscreenCanvasRenderingContext2D, middle: number, top: number, ready: number): void {
  for (let i = 0; i < SQUARES; i++) {
    const x = middle + (i - SQUARES / 2) * 14;
    pen.strokeRect(x + 1, top + 1, 12, 12);
    if (i < Math.floor(ready * SQUARES)) pen.fillRect(x, top, 14, 14);
  }
}

/** Writes crisp centered text between the sides of the page. */
function letterer(pen: OffscreenCanvasRenderingContext2D): Write {
  const middle = Math.round(pen.canvas.width / 2);
  return (text, y, size, x = middle, align = 'center', max = pen.canvas.width - 76): void => {
    pen.font = `${size}px ChiKareGo2`;
    pen.textAlign = align;
    // A line of odd width moves by half a pixel, so that its letters stay on whole pixels.
    const half = align === 'center' ? (Math.round(pen.measureText(text).width) % 2) / 2 : 0;
    pen.fillText(text, x + half, Math.round(y), max);
  };
}

/** Fits the printed text and artwork above the stack of real DOM actions. */
function pageLayout(width: number, height: number, actionTop: number, touch: boolean) {
  const low = innerHeight < 450;
  const small = low || width < 560;
  const line = low ? 16 : small ? 22 : 33;
  const size = small ? 16 : 32;
  const title = low ? 64 : Math.max(84, height * 0.145);
  const bar = Math.round(actionTop * height / innerHeight) - 35;
  const guides = bar - (low ? 0 : touch ? 72 * touchScale(height) : 87);
  const top = title + height * 0.055;
  const intro = low ? 22 : 40;
  const room = Math.min(height * 0.32, width * 0.5, guides - top - intro - line * 3 - 23);
  return { low, line, size, title, guides, bar, intro, room, foot: Math.round(room >= 40 ? top + room : title) };
}

/** Draws the front of the page for a part of the city that is ready, from 0 to 1. */
function printPage(pen: OffscreenCanvasRenderingContext2D, ready: number, copy: CoverCopy, actionTop: number): void {
  const { width, height } = pen.canvas;
  const middle = Math.round(width / 2);
  const touch = matchMedia('(pointer: coarse)').matches;
  const { low, line, size, title, guides, bar, intro, room, foot } = pageLayout(width, height, actionTop, touch);
  frame(pen);
  const write = letterer(pen);
  write('BOARDWALK', title, low ? 40 : titleSize(width, height));
  if (room >= 40) knight(pen, middle, foot, room / 4.6);

  write(copy.tagline, foot + intro, size);
  write(copy.byline, foot + intro + line, size);
  const bio = foot + intro + line * 2 + Math.round(3 * height / innerHeight);
  write(copy.bioFirst, bio, size);
  write(copy.bioSecond, bio + line, size);
  if (!low) drawGuide(pen, write, guides, touch, copy);
  drawBar(pen, middle, bar, ready);
  if (ready < 1) write(copy.loading, bar + 29, 16);
}

/** Draws the matching guide without changing what any key or gesture does. */
function drawGuide(pen: OffscreenCanvasRenderingContext2D, write: Write, top: number, touch: boolean, copy: CoverCopy): void {
  if (touch) return drawTouch(pen, write, top, copy);
  const middle = Math.round(pen.canvas.width / 2);
  keys(copy).forEach(([key, text], i) => {
    write(key, top + 12 + i * 20, 16, middle - 28, 'right', middle - 68);
    write(text, top + 12 + i * 20, 16, middle - 8, 'left', middle - 32);
  });
}

/** The sheet with its WebGL picture; a small program of its own, because the city is still loading behind it. */
class PaperView {
  /** The paper, the page that is printed on it, and the parts of the WebGL program. */
  readonly sheet: Sheet;
  private readonly page: OffscreenCanvasRenderingContext2D;
  private readonly gl: WebGL2RenderingContext;
  private readonly uniform: (name: string) => WebGLUniformLocation | null;
  private readonly buffers: WebGLBuffer[];
  /** Number of tears at the last time that the triangles were made. */
  private cut = -1;

  constructor(private readonly width: number, private readonly height: number, canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.sheet = new Sheet(width, height, Math.max(22, width / CELLS));
    this.page = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d')!;
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    this.uniform = (name) => gl.getUniformLocation(program, name);
    this.buffers = ['place', 'print'].map((name, i) => {
      const buffer = gl.createBuffer();
      const slot = gl.getAttribLocation(program, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, 3 - i, gl.FLOAT, false, 0, 0);
      return buffer;
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(this.uniform('size'), width, height);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.DEPTH_TEST);
  }

  /** Prints the page again. */
  print(ready: number, copy: CoverCopy, actionTop: number): void {
    const { gl } = this;
    printPage(this.page, ready, copy, actionTop);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, this.page.canvas);
    this.draw();
  }

  /** True when the tears are long enough to let the page fall. */
  get open(): boolean {
    return this.sheet.tears * this.sheet.cell > Math.min(this.width, this.height) * ENOUGH;
  }

  /** Draws the sheet over a clear picture. */
  draw(): void {
    const { gl, sheet } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, sheet.place.subarray(0, sheet.count * 3), gl.DYNAMIC_DRAW);
    const corners = (sheet.cells.length / 4) * 6;
    if (this.cut !== sheet.tears) {
      this.cut = sheet.tears;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[1]);
      gl.bufferData(gl.ARRAY_BUFFER, sheet.print.subarray(0, sheet.count * 2), gl.DYNAMIC_DRAW);
      const index = Uint32Array.from({ length: corners }, (_, i) => sheet.cells[Math.floor(i / 6) * 4 + CORNERS[i % 6]]);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.DYNAMIC_DRAW);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const [kind, x, y] of PASSES) {
      gl.uniform1i(this.uniform('kind'), kind);
      gl.uniform2f(this.uniform('offset'), x, y);
      gl.drawElements(gl.TRIANGLES, corners, gl.UNSIGNED_INT, 0);
    }
  }
}

/** Number of device pixels in one picture pixel, for a window with about so many rows. A whole number keeps the dither clean. */
export const blockFor = (rows: number): number => Math.max(1, Math.round((innerHeight * devicePixelRatio) / rows));

/** Rows of the fine picture, which the paper also has. */
export const FINE = 900;

/** The page in front of the city, with a button for those who do not tear it, and a link for those who only want to read. */
export class Paper {
  /** Ends when the page is gone. */
  readonly opened: Promise<void>;
  /** Elements in front of the city, and the sheet in them (null without WebGL). */
  private readonly box = document.createElement('div');
  private readonly button = document.createElement('button');
  /** The action stack overlays the sheet but leaves the drag area open. */
  private readonly actions = document.createElement('div');
  private readonly cue = document.createElement('span');
  private readonly skip = document.createElement('a');
  /** True after load failure, so a later copy refresh keeps the retry action. */
  private failed = false;
  private view: PaperView | null = null;
  /** Part of the city that is ready, and true from the first touch, when the sheet starts to move. */
  private part = 0;
  private moving = false;
  /** Seconds since the start of the fall; 0 while the page hangs. */
  private falling = 0;
  /** Ends the promise `opened`. */
  private finish = (): void => {};

  constructor(private copy: CoverCopy) {
    this.opened = new Promise((done) => { this.finish = done; });
    this.box.className = 'paper';
    this.box.role = 'dialog';
    this.button.type = 'button';
    this.button.onclick = () => { if (this.part === 1) this.open(); };
    this.skip.href = '/about';
    this.cue.className = 'paper-cue';
    this.actions.className = 'paper-actions';
    this.actions.append(this.button, this.cue, this.skip);
    this.box.append(this.actions);
    document.body.append(this.box);
    this.changeCopy(copy);
    this.button.focus();
    void typeface.then(() => {
      this.hang();
      window.addEventListener('resize', this.hang);
      requestAnimationFrame(this.loop);
    });
  }

  /** Part of the city that is ready, from 0 to 1; the page opens at 1. */
  set ready(part: number) {
    const news = Math.floor(part * SQUARES) !== Math.floor(this.part * SQUARES);
    this.part = part;
    this.updateActions();
    if (news) this.reprint();
  }

  /** Replaces all cover words together, even if the city is still loading. */
  changeCopy(copy: CoverCopy): void {
    if (!this.box.isConnected || this.falling) return;
    this.copy = copy;
    this.box.ariaLabel = copy.label;
    this.cue.textContent = copy.tear;
    this.skip.textContent = copy.skip;
    this.updateActions();
    this.reprint();
  }

  /** Updates the loading action and keeps the tear cue out of the tab order. */
  private updateActions(): void {
    this.button.ariaDisabled = String(this.part < 1 && !this.failed);
    this.button.textContent = this.failed ? this.copy.retry : this.part < 1 ? `${Math.floor(this.part * 100)}%` : this.copy.open;
    this.actions.classList.toggle('paper-ready', this.part === 1 && !this.failed);
  }

  /** Updates the printed part of the cover without resetting the sheet. */
  private reprint(): void {
    this.view?.print(this.part, this.copy, this.actions.offsetTop);
  }

  /** Tells that the city cannot come, with a button for the next try. */
  fail(): void {
    this.failed = true;
    this.updateActions();
    this.reprint();
    this.button.onclick = () => location.reload();
  }

  /** Hangs a new sheet of the size of the window. */
  private readonly hang = (): void => {
    if (this.falling) return;
    this.box.querySelector('canvas')?.remove();
    const canvas = document.createElement('canvas');
    const pixel = blockFor(FINE) / devicePixelRatio;
    canvas.width = Math.round(innerWidth / pixel);
    canvas.height = Math.round(innerHeight / pixel);
    canvas.ariaHidden = 'true';
    this.box.prepend(canvas);
    const gl = canvas.getContext('webgl2', { antialias: false });
    this.view = gl && new PaperView(innerWidth, innerHeight, canvas, gl);
    this.reprint();
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.moving = true;
      this.view?.sheet.grab(e.pointerId, e.clientX, e.clientY);
    };
    canvas.onpointermove = (e) => this.view?.sheet.move(e.pointerId, e.clientX, e.clientY);
    canvas.onpointerup = (e) => {
      this.view?.sheet.release(e.pointerId);
      if (this.part === 1 && this.view?.open) this.open();
    };
    canvas.onpointercancel = canvas.onpointerup;
  };

  /** Lets the whole page fall. */
  private open(): void {
    if (!this.view || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.remove();
      return;
    }
    this.moving = true;
    this.falling ||= 0.001;
    this.view.sheet.drop();
  }

  /** Time of the last frame. */
  private last = performance.now();

  /** Moves the sheet from the first touch to the end of the fall. */
  private readonly loop = (now: number): void => {
    if (!this.box.isConnected) return;
    requestAnimationFrame(this.loop);
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (!this.moving || !this.view) return;
    this.view.sheet.advance(dt);
    this.view.draw();
    if (this.falling) this.falling += dt;
    if (this.falling > 3 || (this.falling && this.view.sheet.gone)) this.remove();
  };

  /** Takes the page away. */
  private remove(): void {
    window.removeEventListener('resize', this.hang);
    this.box.remove();
    this.finish();
  }
}
