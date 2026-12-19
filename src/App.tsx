// The page of the game: the canvas with large picture pixels, and a menu bar, dialogs and touch controls in the style of the period.
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PointerEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { centre } from './city';
import { City } from './cityMesh';
import { Game, RIVALS, START } from './game';
import type { Hud } from './game';
import { Match } from './match';
import { FINE, blockFor } from './paper';
import type { Paper } from './paper';
import { Picture } from './picture';
import { report } from './report';
import { drawSigns } from './signs';
import { view } from './surface';
import { answer, asks, lastAnswer, noted } from './visitor';

/** Rows of the picture with big pixels. */
const CHUNKY = 450;

/** Names of the things in reach, as the button shows them. */
const USE = { horse: 'Ride horse', bike: 'Ride bike', chess: 'Play chess' };

// The sign texture is drawn once, so the typeface must be there first.
await drawSigns();
const game = new Game(new City(centre(START.x, START.y)), new Match());
const picture = new Picture(game);

/** Window height, which sets the size of a picture pixel. */
const useWindowHeight = (): number => useSyncExternalStore(
  (changed) => {
    window.addEventListener('resize', changed);
    return () => window.removeEventListener('resize', changed);
  },
  () => window.innerHeight,
);

/** Round pad for the thumb; it sets the stick of the game. */
function Stick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const set = (x: number, y: number): void => {
    Object.assign(game.stick, { x, y: -y });
    setKnob({ x, y });
  };
  // The stick goes away when a game of chess starts, also under a thumb.
  useEffect(() => () => { Object.assign(game.stick, { x: 0, y: 0 }); }, []);
  const move = (e: PointerEvent<HTMLDivElement>): void => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 2 - 1;
    const y = ((e.clientY - box.top) / box.height) * 2 - 1;
    const length = Math.max(1, Math.hypot(x, y));
    set(x / length, y / length);
  };
  return (
    <div
      className="stick"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={move}
      onLostPointerCapture={() => set(0, 0)}
    >
      <i style={{ translate: `${knob.x * 40}px ${knob.y * 40}px` }} />
    </div>
  );
}

/** Question about cookies. Both answers are equally easy to give. */
function Question({ onAnswer }: { onAnswer: (given: 'yes' | 'no') => void }) {
  return (
    <section className="question" aria-label="Cookies">
      <p>May this city remember you with a cookie and record your visit?</p>
      <details>
        <summary>Details</summary>
        <p>
          A yes sets a cookie with a random number for half a year. PostHog then gets this number, your clicks, your moves in the game and a small film of the picture.
          With a no, the cookie has only the no. The site then counts visits, loading times and errors, but not who you are. You can change your answer in Help.
        </p>
      </details>
      <button type="button" onClick={() => onAnswer('no')}>No</button>
      <button type="button" onClick={() => onAnswer('yes')}>Yes</button>
    </section>
  );
}

function App({ paper }: { paper: Paper }) {
  const [iso, setIso] = useState(false);
  const [fine, setFine] = useState(true);
  const [shut, setShut] = useState(true);
  const [help, setHelp] = useState(false);
  const [hud, setHud] = useState<Hud>(() => game.hud());
  const [broken, setBroken] = useState(false);
  const [sound, setSound] = useState(game.feel.sound.on);
  const [given, setGiven] = useState(lastAnswer);
  const stage = useRef<HTMLElement>(null);
  useWindowHeight();
  const won = hud.captured === RIVALS;
  game.iso = iso;
  picture.scale = devicePixelRatio / blockFor(fine ? FINE : CHUNKY);

  /** Switches the sound. */
  const hear = (on: boolean): void => {
    game.feel.sound.on = on;
    setSound(on);
  };

  /** Shows the new answer at once, and keeps it when the server has it. */
  const decide = (next: 'yes' | 'no'): void => {
    setGiven(next);
    answer(next).catch(report);
  };

  useEffect(() => {
    picture.start(stage.current!, (next) => {
      paper.ready = next.ready;
      noted(next);
      setHud(next);
    }, (reason) => {
      report(reason);
      paper.fail();
      game.feel.sound.engine(null);
      setBroken(true);
    });
    void paper.opened.then(() => {
      setShut(false);
      game.open = true;
      game.feel.sound.wake();
      // A yes from the last visit still counts; the server makes the cookie new.
      if (asks && lastAnswer() === 'yes') answer('yes').catch(report);
    });
  }, []);
  useEffect(() => {
    const press = (e: KeyboardEvent): void => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      if (e.code === 'KeyI') setIso((on) => !on);
      if (e.code === 'KeyP') setFine((on) => !on);
      if (e.code === 'KeyM') hear(!game.feel.sound.on);
      if (e.code === 'Escape') setHelp(false);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const use = hud.chess !== null ? 'Leave board' : hud.riding ? 'Get off' : hud.near && USE[hud.near];
  return (
    <>
      <nav className="menu" aria-label="Menu">
        <strong>Untitled</strong>
        <button type="button" aria-pressed={iso} onClick={() => setIso(!iso)}>Isometric</button>
        <button type="button" aria-pressed={!fine} onClick={() => setFine(!fine)}>Big pixels</button>
        <button type="button" aria-pressed={help} onClick={() => setHelp(!help)}>Help</button>
        {hud.hint && <span className="hint">{hud.hint} <i style={{ rotate: `${hud.turn * 22.5}deg` }} /></span>}
        {hud.players > 0 && <span className="players">Players {hud.players}</span>}
        <output aria-label="Captured pawns">{hud.captured}/{RIVALS}</output>
      </nav>
      <main ref={stage} />
      {hud.chess !== null && (
        <p className="status" role="status">
          {hud.chess}
          <button type="button" onClick={() => game.match.reset()}>New game</button>
        </p>
      )}
      {hud.chess === null && <Stick />}
      <div className="pad">
        {use && <button type="button" onClick={() => game.use()}>{use} <kbd>E</kbd></button>}
        {hud.chess === null && <button type="button" className="touch" onPointerDown={() => game.strikeOrHop()}>{hud.riding ? 'Jump' : 'Sword'}</button>}
      </div>
      {asks && !shut && !given
        ? <Question onAnswer={decide} />
        : !shut && hud.lesson && <p className="question" role="status">{hud.lesson}</p>}
      {broken && (
        <dialog open className="alert" aria-labelledby="broken-title">
          <h1 id="broken-title">The picture stopped</h1>
          <p>The graphics processor of this device is not available to the page.</p>
          <button type="button" autoFocus onClick={() => location.reload()}>Try again</button>
        </dialog>
      )}
      {help && (
        <dialog open className="alert" aria-labelledby="help-title">
          <h1 id="help-title">White to move</h1>
          <p>Tap a square to walk there. Tap a black pawn to attack it, or a horse or a bike to ride it. Drag to look around.</p>
          <dl>
            <dt>W A S D</dt><dd>walk or steer</dd>
            <dt>Shift</dt><dd>run, gallop, wheelie</dd>
            <dt>Space</dt><dd>sword, or jump on a ride</dd>
            <dt>E</dt><dd>ride, get off, play chess</dd>
            <dt>I, P, M</dt><dd>isometric view, big pixels, sound</dd>
          </dl>
          <label><input type="checkbox" checked={sound} onChange={(e) => hear(e.target.checked)} /> Sound</label>
          {asks && given && (
            <label><input type="checkbox" checked={given === 'yes'} onChange={(e) => decide(e.target.checked ? 'yes' : 'no')} /> Cookies and recording</label>
          )}
          <button type="button" autoFocus onClick={() => setHelp(false)}>Play</button>
        </dialog>
      )}
      {won && !help && (
        <dialog open className="alert" aria-labelledby="won-title">
          <h1 id="won-title">Board cleared</h1>
          <p>You took all {RIVALS} black pawns.</p>
          <button type="button" autoFocus onClick={() => game.restart()}>Play again</button>
        </dialog>
      )}
    </>
  );
}

// Fingers mean a phone or a tablet: it draws less of the small detail.
if (matchMedia('(pointer: coarse)').matches) view.thrift.value = 1.6;

/** Shows the game behind the paper. */
export function start(paper: Paper): void {
  createRoot(document.getElementById('root')!).render(<App paper={paper} />);
  // Vercel counts visits and measures loading times without cookies. The numbers wait until the page is there.
  if (import.meta.env.DEV || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
  const names = import.meta.env.VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG;
  void paper.opened.then(() => {
    inject({}, names);
    injectSpeedInsights({}, names);
  });
}
