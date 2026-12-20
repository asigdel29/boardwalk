// The controller: its sticks and buttons in each frame, its names for the buttons, and its motors.
import { on } from './flags.ts';
import { say } from './words.ts';

/** Part of the way of a stick that does nothing, because an old stick does not come back to the middle. */
const DEAD = 0.15;

/** Two axes, each from -1 to 1; y points up. */
export type Tilt = { x: number; y: number };

/** Places of the buttons in the standard layout of browsers. */
export const PAD = { south: 0, east: 1, west: 2, north: 3, leftBumper: 4, rightBumper: 5, leftTrigger: 6, rightTrigger: 7, back: 8, start: 9, leftStick: 10, up: 12, down: 13, left: 14, right: 15 };

/** Names of the four buttons on the right, from the south button on, for each maker. */
const NAMES: [RegExp, () => string[]][] = [
  [/054c|sony|dualsense|dualshock/i, () => [say('Cross'), say('Circle'), say('Square'), say('Triangle')]],
  [/057e|nintendo|joy-con/i, () => ['B', 'A', 'Y', 'X']],
  [/./, () => ['A', 'B', 'X', 'Y']],
];

/** Takes the dead middle out of a stick. Small moves are finer than large ones. */
export function curve(x: number, down: number): Tilt {
  const length = Math.min(1, Math.hypot(x, down));
  if (length < DEAD) return { x: 0, y: 0 };
  const force = ((length - DEAD) / (1 - DEAD)) ** 2 / Math.hypot(x, down);
  return { x: x * force, y: -down * force };
}

/** The game controller, read one time for each frame. */
export class Pad {
  /** Left stick, right stick, and the triggers: gas is more than 0, and the brake is less. */
  move: Tilt = { x: 0, y: 0 };
  look: Tilt = { x: 0, y: 0 };
  gas = 0;
  /** Buttons that are down. */
  private down = new Set<number>();
  /** The controller at the last reading, or null. */
  private pad: Gamepad | null = null;

  /** Reads the controller, and returns the buttons that went down since the last frame. */
  poll(): number[] {
    this.pad = !on('pad') ? null : navigator.getGamepads?.().find((pad) => pad?.mapping === 'standard') ?? null;
    const { axes = [], buttons = [] } = this.pad ?? {};
    const [x = 0, y = 0, lookX = 0, lookY = 0] = axes;
    this.move = curve(x, y);
    this.look = curve(lookX, lookY);
    this.gas = (buttons[PAD.rightTrigger]?.value ?? 0) - (buttons[PAD.leftTrigger]?.value ?? 0);
    const before = this.down;
    this.down = new Set(buttons.flatMap((button, i) => (button.pressed ? [i] : [])));
    return [...this.down].filter((i) => !before.has(i));
  }

  /** True while a button is down. */
  holds(button: number): boolean {
    return this.down.has(button);
  }

  /** Name of one of the four buttons on the right. */
  name(button: number): string {
    const id = this.pad?.id ?? '';
    return NAMES.find(([maker]) => maker.test(id || '-'))![1]()[button];
  }

  /** Runs the motors for a time, with a force from 0 to 1. */
  rumble(milliseconds: number, force: number): void {
    const effect = { duration: milliseconds, strongMagnitude: force, weakMagnitude: force / 2 };
    // A browser refuses the effect when the controller is gone or has no motors.
    void this.pad?.vibrationActuator?.playEffect('dual-rumble', effect).catch(() => {});
  }
}
