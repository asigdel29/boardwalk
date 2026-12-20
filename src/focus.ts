// Moves through the windows of the page with a controller: the paper, the menu and the dialogs.
import { PAD } from './pad';

/** Windows that take the controls away from the game, the front one first. */
const WINDOWS = ['.paper', '.drop:popover-open', 'dialog[open]'];

/** Steps of the direction buttons: to the next thing or the one before, and whether they go to the side. */
const STEPS: Record<number, [number, boolean]> = { [PAD.up]: [-1, false], [PAD.down]: [1, false], [PAD.left]: [-1, true], [PAD.right]: [1, true] };

/** True while a window covers the game. */
export const covered = (): boolean => WINDOWS.some((name) => document.querySelector(name));

/** Changes the value of a slider or of a list by one step; false for anything else. */
function adjust(at: Element | null, step: number): boolean {
  if (at instanceof HTMLInputElement && at.type === 'range') {
    at[step > 0 ? 'stepUp' : 'stepDown'](5);
    return at.dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (!(at instanceof HTMLSelectElement)) return false;
  at.selectedIndex = Math.max(0, Math.min(at.length - 1, at.selectedIndex + step));
  return at.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Closes a menu or a dialog. */
function close(front: Element): void {
  if (front.matches('[popover]')) (front as HTMLElement).hidePopover();
  else window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
}

/** Moves the focus from the stop with a number to the next one or the one before, or changes the value there. */
function move(stops: HTMLElement[], at: number, [step, sideways]: [number, boolean]): void {
  if (sideways && adjust(stops[at], step)) return;
  const from = at < 0 && step < 0 ? 0 : at;
  stops.at((from + step) % stops.length)?.focus();
}

/** Gives a button of the controller to the front window. The result is false without a window. */
export function guide(button: number): boolean {
  const front = WINDOWS.map((name) => document.querySelector(name)).find(Boolean);
  if (!front) return false;
  const stops = [...front.querySelectorAll<HTMLElement>('a[href], button, input, select, summary')].filter((stop) => stop.checkVisibility());
  const at = stops.findIndex((stop) => stop === document.activeElement);
  if (button in STEPS) {
    move(stops, at, STEPS[button]);
    return true;
  }
  if (button === PAD.east) close(front);
  // The paper has only one button, so it needs no focus.
  if (button === PAD.south) (stops[at] ?? front.querySelector<HTMLElement>('.paper button'))?.click();
  return true;
}
