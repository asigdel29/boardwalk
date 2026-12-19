// The windows over the picture: the question about cookies, the help, and the frame that all dialogs share.
import { useId } from 'react';
import type { ReactNode } from 'react';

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

/** How to play. */
export function Help({ onDone }: { onDone: () => void }) {
  return (
    <Dialog title="White to move" done="Play" onDone={onDone}>
      <p>Tap a square to walk there. Tap a black pawn to attack it, or a horse or a bike to ride it. Drag to look around.</p>
      <dl>
        <dt>W A S D</dt><dd>walk or steer</dd>
        <dt>Shift</dt><dd>run, gallop, wheelie</dd>
        <dt>Space</dt><dd>sword, or jump on a ride</dd>
        <dt>E</dt><dd>ride, get off, play chess</dd>
        <dt>I, P, M</dt><dd>isometric view, big pixels, sound</dd>
      </dl>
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
