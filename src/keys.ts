// The keys of the game: the action of each key, and the changes that the player makes. It has no graphics, so a test can drive it.
import { recall, remember } from './store.ts';
import { say } from './words.ts';

/** First key of each action, by its place on the keyboard. */
const FIRST = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', run: 'ShiftLeft', strike: 'Space', use: 'KeyE',
  iso: 'KeyI', pixels: 'KeyP', photo: 'KeyF', map: 'KeyC', tour: 'KeyT', sound: 'KeyM', music: 'KeyN',
};

/** Thing that the player can order with a key or a button. */
export type Action = keyof typeof FIRST;

/** All actions, in the order of the dialog. */
export const ACTIONS = Object.keys(FIRST) as Action[];

/** Second keys that always work. */
const SPARE: Record<string, Action> = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'run' };

/** Keys that the browser and the dialogs need. */
const TAKEN = /^(Escape|Tab|Enter|Meta|Control|Alt|Arrow|F\d|ShiftRight)/;

/** Directions of the movement keys, as [right, forward]. */
export const WAYS: Partial<Record<Action, [number, number]>> = { forward: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };

/** The key of each action, with the changes of the player. */
export class Keys {
  /** Code of the key for each action. */
  private codes: Record<Action, string> = { ...FIRST };
  /** Letters on the keys of this keyboard, by place: the first letter row starts with Q, A or another letter. */
  private readonly letters = new Map<string, string>();

  constructor() {
    const kept = recall<Record<string, unknown>>('keys', {});
    for (const action of ACTIONS) {
      const code = kept[action];
      if (typeof code === 'string' && !TAKEN.test(code)) this.put(action, code);
    }
  }

  /** Action of a key, if it has one. */
  action(code: string): Action | undefined {
    return ACTIONS.find((action) => this.codes[action] === code) ?? SPARE[code];
  }

  /** Gives an action a key. An action that had this key gets the old one. */
  private put(action: Action, code: string): void {
    const other = ACTIONS.find((a) => this.codes[a] === code);
    if (other) this.codes[other] = this.codes[action];
    this.codes[action] = code;
  }

  /** Changes the key of an action, also for the next visit. The result is false for a key that is not free to use. */
  change(action: Action, code: string): boolean {
    if (TAKEN.test(code)) return false;
    this.put(action, code);
    remember('keys', this.codes);
    return true;
  }

  /** Gives all actions their first keys again. */
  reset(): void {
    this.codes = { ...FIRST };
    remember('keys', {});
  }

  /** Learns the letter on a key. */
  learn(code: string, letter: string): void {
    if (letter.length === 1 && letter !== ' ') this.letters.set(code, letter.toUpperCase());
  }

  /** Name of the key of an action. */
  name(action: Action): string {
    const code = this.codes[action];
    if (code === 'Space') return say('Space');
    return this.letters.get(code) ?? code.replace(/^(Key|Digit)|(?<=Shift)Left$/, '');
  }

  /** Names of the four keys that move the player. */
  get walk(): string {
    return (['forward', 'left', 'back', 'right'] as const).map((action) => this.name(action)).join(' ');
  }
}
