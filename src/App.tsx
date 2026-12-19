// The page of the game: the canvas with large picture pixels, and a menu bar, dialogs and touch controls in the style of the period.
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PointerEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { centre } from './city';
import { City } from './cityMesh';
import { Dialog, Help, Question } from './Dialogs';
import { Game, RIVALS, START } from './game';
import type { Hud } from './game';
import { Match } from './match';
import { Menu } from './Menu';
import type { Page } from './Menu';
import { FINE, blockFor } from './paper';
import type { Paper } from './paper';
import { Picture } from './picture';
import { report } from './report';
import { view } from './shade';
import { drawSigns } from './signs';
import { SkyChoice } from './SkyChoice';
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

function App({ paper }: { paper: Paper }) {
  const [iso, setIso] = useState(false);
  const [fine, setFine] = useState(true);
  const [shut, setShut] = useState(true);
  const [open, setOpen] = useState<Page | null>(null);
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
      if (e.code === 'Escape') setOpen(null);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const commands = [
    { name: 'Isometric', key: 'I', on: iso, run: () => setIso(!iso) },
    { name: 'Big pixels', key: 'P', on: !fine, run: () => setFine(!fine) },
  ];
  const use = hud.chess !== null ? 'Leave board' : hud.riding ? 'Get off' : hud.near && USE[hud.near];
  return (
    <>
      <Menu hud={hud} view={commands} open={open} onOpen={(page) => setOpen(open === page ? null : page)} />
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
        <Dialog title="The picture stopped" done="Try again" onDone={() => location.reload()}>
          <p>The graphics processor of this device is not available to the page.</p>
        </Dialog>
      )}
      {open === 'options' && (
        <Dialog side title="Options" done="Done" onDone={() => setOpen(null)}>
          <SkyChoice sky={game.sky} />
          <label className="tick"><input type="checkbox" checked={sound} onChange={(e) => hear(e.target.checked)} /> Sound</label>
          {asks && given && (
            <label className="tick"><input type="checkbox" checked={given === 'yes'} onChange={(e) => decide(e.target.checked ? 'yes' : 'no')} /> Cookies and recording</label>
          )}
        </Dialog>
      )}
      {open === 'help' && <Help onDone={() => setOpen(null)} />}
      {won && !open && (
        <Dialog title="Board cleared" done="Play again" onDone={() => game.restart()}>
          <p>You took all {RIVALS} black pawns.</p>
        </Dialog>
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
