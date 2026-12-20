// The hands of the player: keys and a mouse, a screen, or a controller. They give orders and know nothing about the city.
import { Vector2 } from 'three/webgpu';
import { clamp } from './city';
import { covered, guide } from './focus';
import { Keys, WAYS } from './keys';
import type { Action } from './keys';
import { PAD } from './pad';
import type { Pad, Tilt } from './pad';

/** What the player holds. */
export type Hand = 'keys' | 'touch' | 'pad';

/** Order of the player: the action of a key, the dialog that a controller opens, or a picture in the photo mode. */
export type Order = Action | 'options' | 'shot';

/** Orders of the buttons of a controller. */
const BUTTONS: Partial<Record<number, Order>> = {
  [PAD.south]: 'strike', [PAD.west]: 'use', [PAD.north]: 'iso', [PAD.start]: 'options', [PAD.back]: 'map', [PAD.leftBumper]: 'photo', [PAD.rightBumper]: 'tour',
  [PAD.up]: 'forward', [PAD.down]: 'back', [PAD.left]: 'left', [PAD.right]: 'right', [PAD.leftStick]: 'run',
};

/** Speed of the camera at the end of the right stick, in radians for each second: to the side, and up. */
const LOOK = [2.8, 1.5];

/** Pixels that a finger may move in a tap. */
const TAP = 6;

/** The game, which hears the orders. A tap is a point of the picture, from -1 to 1 to the right and up. */
type Ear = {
  order: (order: Order) => void;
  look: (right: number, down: number) => void;
  approach: (factor: number) => void;
  tap: (point: Vector2) => void;
};

/** True for a key that is not for the game: a dialog keeps its keys, a slider too, and a button keeps those that press it. */
function belongsElsewhere({ target, code, metaKey, ctrlKey }: KeyboardEvent): boolean {
  const at = target as Element;
  return metaKey || ctrlKey || covered() || at.matches('input, select') || (at.matches('button') && ['Space', 'Enter'].includes(code));
}

/** All input of the player: keys, mouse, fingers and controller end here as wishes and orders. */
export class Hands {
  /** Starts with the fingers on a screen without a mouse. */
  kind: Hand = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  /** Keys that the player can change. */
  readonly keys = new Keys();
  /** Touch stick: right and forward, from -1 to 1. */
  readonly stick: Tilt = { x: 0, y: 0 };
  /** Actions whose keys are down. */
  private readonly held = new Set<Action>();

  constructor(readonly pad: Pad, private readonly ear: Ear) {}

  /** True while the key of an order is down. */
  presses(order: Action): boolean {
    return this.held.has(order);
  }

  /** True while the key or the button of an order is down. */
  holds(order: Action): boolean {
    return this.presses(order) || Object.entries(BUTTONS).some(([button, one]) => one === order && this.pad.holds(Number(button)));
  }

  /** Movement orders from the keys, the sticks and the buttons, as right and forward from -1 to 1. A window of the page stops them. */
  get wish(): [number, number] {
    if (covered()) return [0, 0];
    let [right, forward] = [this.stick.x + this.pad.move.x, this.stick.y + this.pad.move.y];
    for (const [action, [r, f]] of Object.entries(WAYS)) {
      if (!this.holds(action as Action)) continue;
      right += r;
      forward += f;
    }
    return [clamp(right, -1, 1), clamp(forward, -1, 1)];
  }

  /** The sticks of the screen and of the controller. */
  get sticks(): Tilt[] {
    return [this.stick, this.pad.move];
  }

  /** Takes the orders of the controller, dt seconds after the last time. A window of the page gets them first. */
  poll(dt: number, photo: boolean): void {
    const { pad, ear } = this;
    const pressed = pad.poll();
    if (pressed.length || Math.hypot(pad.move.x, pad.move.y) > 0) this.kind = 'pad';
    for (const button of pressed) {
      const order = photo && button === PAD.east ? 'photo' : BUTTONS[button];
      if (!guide(button) && order) ear.order(order);
    }
    if (pad.look.x || pad.look.y) ear.look(pad.look.x * LOOK[0] * dt, -pad.look.y * LOOK[1] * dt);
  }

  /** Connects the keys, and the drags, the taps and the wheel on the picture. */
  listen(canvas: HTMLElement): void {
    this.listenToKeys();
    this.listenToPointer(canvas);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.ear.approach(Math.exp(e.deltaY * 0.001));
    }, { passive: false });
  }

  /** Connects the keys. */
  private listenToKeys(): void {
    window.addEventListener('keydown', (e) => {
      if (belongsElsewhere(e)) return;
      this.kind = 'keys';
      this.keys.learn(e.code, e.key);
      const action = this.keys.action(e.code);
      if (!action) return;
      e.preventDefault();
      if (!e.repeat) this.ear.order(action);
      this.held.add(action);
    });
    window.addEventListener('keyup', (e) => {
      // A Mac does not tell which keys went up while Command was down.
      if (e.key === 'Meta') this.held.clear();
      this.held.delete(this.keys.action(e.code)!);
    });
    // After a click, the keys belong to the game again; the detail is 0 for a button that a key pressed.
    window.addEventListener('click', (e) => {
      if (e.detail) (e.target as Element).closest<HTMLElement>('button, input')?.blur();
    });
    // The same for a slider or a list, when the player changed it with the pointer and not with keys.
    window.addEventListener('change', ({ target }) => {
      const at = target as HTMLElement;
      if (!at.matches(':focus-visible')) at.blur();
    });
    window.addEventListener('blur', () => this.held.clear());
  }

  /** Connects the drags and the taps. */
  private listenToPointer(canvas: HTMLElement): void {
    let drag: { id: number; x: number; y: number; moved: number } | null = null;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      if (drag) return;
      this.kind = e.pointerType === 'touch' ? 'touch' : 'keys';
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag = { ...drag, x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
      if (drag.moved >= TAP) this.ear.look(dx * 0.005, dy * 0.004);
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    canvas.addEventListener('pointerup', (e) => {
      if (drag?.id !== e.pointerId) return;
      const tapped = drag.moved < TAP;
      drag = null;
      if (!tapped) return;
      const box = canvas.getBoundingClientRect();
      this.ear.tap(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2));
    });
  }
}
