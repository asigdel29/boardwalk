// The page of the game: the canvas with large picture pixels, and a menu bar, dialogs and touch controls in the style of the period.
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { centre } from './city';
import { City } from './cityMesh';
import { Dialog, Help, Question } from './Dialogs';
import { Game, RIVALS, START } from './game';
import type { Hud, Order } from './game';
import { KeysPage } from './KeysPage';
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

/** Dialog that is open. */
type Open = Page | 'keys' | null;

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

/** Dialog over the city: the options, the keys, the help or the end of the hunt. */
function Pages({ open, hud, options, onOpen }: { open: Open; hud: Hud; options: ReactNode; onOpen: (open: Open) => void }) {
  const close = (): void => onOpen(null);
  if (open === 'keys') return <KeysPage keys={game.keys} onDone={() => onOpen('options')} />;
  if (open === 'help') return <Help game={game} hand={hud.hand} onDone={close} />;
  if (open === 'options') {
    return (
      <Dialog side title="Options" done="Done" onDone={close}>
        <SkyChoice sky={game.sky} />
        {options}
        {hud.hand !== 'touch' && <button type="button" className="plain" onClick={() => onOpen('keys')}>Keys...</button>}
      </Dialog>
    );
  }
  if (hud.captured < RIVALS) return null;
  return (
    <Dialog title="Board cleared" done="Play again" onDone={() => game.restart()}>
      <p>You took all {RIVALS} black pawns.</p>
    </Dialog>
  );
}

/** Controls over the picture: the stick, the two buttons, and the line about the game of chess. */
function Controls({ hud: { chess, near, riding, useKey } }: { hud: Hud }) {
  const onFoot = near && USE[near];
  const use = chess !== null ? 'Leave board' : riding ? 'Get off' : onFoot;
  return (
    <>
      {chess === null ? <Stick /> : (
        <p className="status" role="status">
          {chess}
          <button type="button" onClick={() => game.match.reset()}>New game</button>
        </p>
      )}
      <div className="pad">
        {use && <button type="button" onClick={() => game.use()}>{use} <kbd>{useKey}</kbd></button>}
        {chess === null && <button type="button" className="touch" onPointerDown={() => game.strikeOrHop()}>{riding ? 'Jump' : 'Sword'}</button>}
      </div>
    </>
  );
}

function App({ paper }: { paper: Paper }) {
  const [iso, setIso] = useState(false);
  const [fine, setFine] = useState(true);
  const [shut, setShut] = useState(true);
  const [open, setOpen] = useState<Open>(null);
  const [hud, setHud] = useState<Hud>(() => game.hud());
  const [broken, setBroken] = useState(false);
  const [sound, setSound] = useState(game.feel.sound.on);
  const [given, setGiven] = useState(lastAnswer);
  const stage = useRef<HTMLElement>(null);
  useWindowHeight();
  // With a controller, the focus always has a frame.
  document.body.dataset.hand = hud.hand;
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
    const press = (e: KeyboardEvent): void => {
      if (e.code === 'Escape') setOpen(null);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const orders: Partial<Record<Order, () => void>> = {
    iso: () => setIso(!iso), pixels: () => setFine(!fine), sound: () => hear(!sound), options: () => setOpen('options'),
  };
  game.onOrder = (order) => orders[order]?.();
  const commands = [
    { name: 'Isometric', key: game.keys.name('iso'), on: iso, run: orders.iso! },
    { name: 'Big pixels', key: game.keys.name('pixels'), on: !fine, run: orders.pixels! },
  ];
  const options = (
    <>
      <label className="tick"><input type="checkbox" checked={sound} onChange={(e) => hear(e.target.checked)} /> Sound</label>
      {asks && given && (
        <label className="tick"><input type="checkbox" checked={given === 'yes'} onChange={(e) => decide(e.target.checked ? 'yes' : 'no')} /> Cookies and recording</label>
      )}
    </>
  );
  return (
    <>
      <Menu hud={hud} view={commands} open={open} onOpen={(page) => setOpen(open === page ? null : page)} />
      <main ref={stage} />
      <Controls hud={hud} />
      {asks && !shut && !given
        ? <Question onAnswer={decide} />
        : !shut && hud.lesson && <p className="question" role="status">{hud.lesson}</p>}
      {broken ? (
        <Dialog title="The picture stopped" done="Try again" onDone={() => location.reload()}>
          <p>The graphics processor of this device is not available to the page.</p>
        </Dialog>
      ) : <Pages open={open} hud={hud} options={options} onOpen={setOpen} />}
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
