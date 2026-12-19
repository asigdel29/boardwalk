// The windows over the picture: the question about cookies, the help, and the frame that all dialogs share.
import { Fragment, useId } from 'react';
import type { ReactNode } from 'react';
import type { Game, Hud } from './game';
import type { Action } from './keys';
import { PAD } from './pad';

/** Window with a title, a content, and one button that closes it. */
export function Dialog({ title, done, onDone, side, children }: { title: string; done: string; onDone: () => void; side?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <dialog open className={side ? 'alert options' : 'alert'} aria-labelledby={id}>
      <h1 id={id}>{title}</h1>
      {children}
      <button type="button" autoFocus onClick={onDone}>{done}</button>
    </dialog>
  );
}

/** What the keys or the buttons do, as pairs of a name and an action. */
function guide({ keys, feel: { pad } }: Game, hand: Hud['hand']): [string, string][] {
  const name = (action: Action): string => keys.name(action);
  const [walk, run, strike, use, more] = hand === 'pad'
    ? ['Left stick', 'Press it', pad.name(PAD.south), pad.name(PAD.west), pad.name(PAD.north)]
    : [keys.walk, name('run'), name('strike'), name('use'), ['iso', 'pixels', 'sound'].map((action) => name(action as Action)).join(', ')];
  return [
    [walk, 'walk or steer'], [run, 'run, gallop, wheelie'], [strike, 'sword, or jump on a ride'], [use, 'ride, get off, play chess'],
    [more, hand === 'pad' ? 'isometric view' : 'isometric view, big pixels, sound'],
  ];
}

/** How to play. */
export function Help({ game, hand, onDone }: { game: Game; hand: Hud['hand']; onDone: () => void }) {
  return (
    <Dialog title="White to move" done="Play" onDone={onDone}>
      <p>Tap a square to walk there. Tap a black pawn to attack it, or a horse or a bike to ride it. Drag to look around.</p>
      {hand !== 'touch' && (
        <dl>
          {guide(game, hand).map(([name, action]) => <Fragment key={action}><dt>{name}</dt><dd>{action}</dd></Fragment>)}
        </dl>
      )}
    </Dialog>
  );
}

/** Question about cookies. Both answers are equally easy to give. */
export function Question({ onAnswer }: { onAnswer: (given: 'yes' | 'no') => void }) {
  return (
    <section className="question" aria-label="Cookies">
      <p>May this city remember you with a cookie and record your visit?</p>
      <details>
        <summary>Details</summary>
        <p>
          A yes sets a cookie with a random number for half a year. PostHog then gets this number, your clicks, your moves in the game and a small film of the picture.
          With a no, the cookie has only the no. The site then counts visits, loading times and errors, but not who you are. You can change your answer in Options.
        </p>
      </details>
      <button type="button" onClick={() => onAnswer('no')}>No</button>
      <button type="button" onClick={() => onAnswer('yes')}>Yes</button>
    </section>
  );
}
