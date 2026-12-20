// The windows over the picture: the question about cookies, the help, and the frame that all dialogs share.
import { Fragment } from 'preact';
import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import type { Game, Hud } from './game';
import type { Action } from './keys';
import { PAD } from './pad';
import { say } from './words';
import type { Text } from './words/text';

/** Puts the focus on a button when it comes into the page. */
const focus = (button: HTMLButtonElement | null): void => button?.focus();

/** Window with a title, a content, and one button that closes it. The options stand at the side, and the map is large. */
export function Dialog({ title, done, onDone, kind = '', children }: { title: string; done: string; onDone: () => void; kind?: 'options' | 'map' | 'sign' | ''; children: ComponentChildren }) {
  const id = useId();
  return (
    <dialog open className={`alert ${kind}`} aria-labelledby={id}>
      <h1 id={id}>{title}</h1>
      {children}
      <button type="button" ref={focus} onClick={onDone}>{done}</button>
    </dialog>
  );
}

/** What the keys or the buttons do, as pairs of a name and an action. */
function guide({ hands: { keys, pad } }: Game, hand: Hud['hand']): [string, Text][] {
  const name = (action: Action): string => keys.name(action);
  const [walk, run, strike, use, more] = hand === 'pad'
    ? [say('Left stick'), say('Press it'), pad.name(PAD.south), pad.name(PAD.west), pad.name(PAD.north)]
    : [keys.walk, name('run'), name('strike'), name('use'), (['tour', 'photo', 'map', 'iso', 'pixels', 'sound', 'music'] as const).map(name).join(', ')];
  return [
    [walk, 'walk or steer'], [run, 'run, gallop, wheelie'], [strike, 'sword, or jump on a ride'], [use, 'ride, get off, play chess, read a sign'],
    [more, hand === 'pad' ? 'isometric view' : 'tour, photo, map, isometric view, big pixels, sound, music'],
    ...(hand === 'pad' ? [[say('Left trigger, right trigger'), 'brake, gas'], [say('Back'), 'map'], [say('Left bumper'), 'photo'], [say('Right bumper'), 'tour']] as [string, Text][] : []),
  ];
}

/** How to play. */
export function Help({ game, hand, onDone }: { game: Game; hand: Hud['hand']; onDone: () => void }) {
  return (
    <Dialog title={say('White to move')} done={say('Play')} onDone={onDone}>
      <p>{say('Tap a square to walk there. Tap a black pawn to attack it, or a horse or a bike to ride it. Drag to look around.')}</p>
      {hand !== 'touch' && (
        <dl>
          {guide(game, hand).map(([name, action]) => <Fragment key={action}><dt>{name}</dt><dd>{say(action)}</dd></Fragment>)}
        </dl>
      )}
    </Dialog>
  );
}

/** Question about cookies. Both answers are equally easy to give. */
export function Question({ onAnswer }: { onAnswer: (given: 'yes' | 'no') => void }) {
  return (
    <section className="question" aria-label={say('Cookies')}>
      <p>{say('May this city remember you with a cookie and record your visit?')}</p>
      <details>
        <summary>{say('Details')}</summary>
        <p>{say('A yes sets a cookie with a random number for half a year. PostHog then gets this number, your clicks, your moves in the game and a small film of the picture. With a no, the cookie has only the no. The site then counts visits, loading times and errors, but not who you are. You can change your answer in Options.')}</p>
      </details>
      <button type="button" onClick={() => onAnswer('no')}>{say('No')}</button>
      <button type="button" onClick={() => onAnswer('yes')}>{say('Yes')}</button>
    </section>
  );
}
