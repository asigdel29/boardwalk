// The page of the game: the canvas with large picture pixels, and a menu bar, dialogs and touch controls in the style of the period.
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { centre } from './city';
import { CityMap } from './CityMap';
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
import { PhotoBar } from './PhotoBar';
import { squareOf } from './pieces';
import { Picture } from './picture';
import { hand, postcard } from './postcard';
import { report } from './report';
import { view } from './shade';
import { drawSigns } from './signs';
import { SkyChoice } from './SkyChoice';
import { answer, asks, lastAnswer, noted } from './visitor';
import type { Answer } from './visitor';
import { LANGUAGES, choose, first, say } from './words';
import type { Language } from './words';

/** Rows of the picture with big pixels. */
const CHUNKY = 450;

/** Dialog that is open. */
type Open = Page | 'keys' | 'map' | null;

/** Names of the things in reach, as the button shows them. */
const USE = { horse: 'Ride horse', bike: 'Ride bike', chess: 'Play chess' } as const;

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

/** Takes a picture of the city and gives it to the player. */
async function shoot(framed: boolean): Promise<void> {
  game.feel.click();
  const place = say('Greetings from {0}', squareOf(game.hero));
  const { clock } = game.hud();
  await hand(postcard(picture.snap(), framed ? [place, clock] : null), `untitled-${squareOf(game.hero)}-${clock.replace(':', '-')}.png`);
}

/** Dialog over the city: the map, the options, the keys, the help or the end of the hunt. */
function Pages({ open, hud, options, onOpen }: { open: Open; hud: Hud; options: ReactNode; onOpen: (open: Open) => void }) {
  const close = (): void => onOpen(null);
  if (open === 'map') return <CityMap game={game} onDone={close} />;
  if (open === 'keys') return <KeysPage keys={game.keys} onDone={() => onOpen('options')} />;
  if (open === 'help') return <Help game={game} hand={hud.hand} onDone={close} />;
  if (open === 'options') {
    return (
      <Dialog kind="options" title={say('Options')} done={say('Done')} onDone={close}>
        <SkyChoice sky={game.sky} />
        {options}
        {hud.hand !== 'touch' && <button type="button" className="plain" onClick={() => onOpen('keys')}>{say('Keys...')}</button>}
      </Dialog>
    );
  }
  if (hud.captured < RIVALS) return null;
  return (
    <Dialog title={say('Board cleared')} done={say('Play again')} onDone={() => game.restart()}>
      <p>{say('You took all {0} black pawns.', RIVALS)}</p>
    </Dialog>
  );
}

/** Controls over the picture: the stick, the two buttons, and the line about the game of chess. */
function Controls({ hud: { chess, near, riding, useKey } }: { hud: Hud }) {
  const onFoot = near && say(USE[near]);
  const use = chess !== null ? say('Leave board') : riding ? say('Get off') : onFoot;
  return (
    <>
      {chess === null ? <Stick /> : (
        <p className="status" role="status">
          {chess}
          <button type="button" onClick={() => game.match.reset()}>{say('New game')}</button>
        </p>
      )}
      <div className="pad">
        {use && <button type="button" onClick={() => game.use()}>{use} <kbd>{useKey}</kbd></button>}
        {chess === null && <button type="button" className="touch" onPointerDown={() => game.strikeOrHop()}>{say(riding ? 'Jump' : 'Sword')}</button>}
      </div>
    </>
  );
}

/** Question or line at the top of the picture. A controller has no pointer for the question, so its player finds the choice in Options. */
function Notice({ given, hud, onAnswer }: { given: Answer; hud: Hud; onAnswer: (given: 'yes' | 'no') => void }) {
  if (asks && !given && hud.hand !== 'pad') return <Question onAnswer={onAnswer} />;
  return hud.lesson && <p className="question" role="status">{hud.lesson}</p>;
}

/** Switch of the player for cookies. It is off before the first answer. */
function Cookies({ given, onAnswer }: { given: Answer; onAnswer: (given: 'yes' | 'no') => void }) {
  if (!asks) return null;
  return <label className="tick"><input type="checkbox" checked={given === 'yes'} onChange={(e) => onAnswer(e.target.checked ? 'yes' : 'no')} /> {say('Cookies and recording')}</label>;
}

function App({ paper }: { paper: Paper }) {
  const [iso, setIso] = useState(false);
  const [fine, setFine] = useState(true);
  const [shut, setShut] = useState(true);
  const [open, setOpen] = useState<Open>(null);
  const [hud, setHud] = useState<Hud>(() => game.hud());
  const [broken, setBroken] = useState(false);
  const [sound, setSound] = useState(game.feel.sound.on);
  const [music, setMusic] = useState(game.feel.music.on);
  const [given, setGiven] = useState(lastAnswer);
  const [language, setLanguage] = useState(first);
  const [framed, setFramed] = useState(true);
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

  /** Switches the music. */
  const play = (on: boolean): void => {
    game.feel.music.on = on;
    setMusic(on);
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
      game.feel.sound.end();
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
      if (e.code !== 'Escape') return;
      setOpen(null);
      if (game.photo) game.togglePhoto();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const orders: Partial<Record<Order, () => void>> = {
    iso: () => setIso(!iso), pixels: () => setFine(!fine), sound: () => hear(!sound), music: () => play(!music), options: () => setOpen('options'), map: () => setOpen('map'),
    photo: () => {
      setIso(false);
      game.togglePhoto();
    },
    shot: () => void shoot(framed).catch((e: unknown) => {
      report(e);
      game.tell(say('The picture was not saved'));
    }),
  };
  // In the photo mode, the page does only what belongs to a picture.
  game.onOrder = (order) => {
    if (!hud.photo || ['photo', 'shot', 'pixels', 'sound', 'music'].includes(order)) orders[order]?.();
  };
  const commands = [
    { name: say('Isometric view'), key: game.keys.name('iso'), on: iso, run: orders.iso! },
    { name: say('Big pixels'), key: game.keys.name('pixels'), on: !fine, run: orders.pixels! },
    { name: say('Photo mode'), key: game.keys.name('photo'), on: hud.photo, run: orders.photo! },
    { name: say('Map'), key: game.keys.name('map'), on: open === 'map', run: orders.map! },
  ];
  const options = (
    <>
      <label className="tick"><input type="checkbox" checked={sound} onChange={(e) => hear(e.target.checked)} /> {say('Sound')}</label>
      <label className="tick"><input type="checkbox" checked={music} disabled={!sound} onChange={(e) => play(e.target.checked)} /> {say('Music')}</label>
      <label>
        {say('Language')}
        <select value={language} onChange={(e) => {
          const next = e.target.value as Language;
          choose(next).then(() => setLanguage(next)).catch(report);
        }}>
          {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
        </select>
      </label>
      <Cookies given={given} onAnswer={decide} />
    </>
  );
  return (
    <>
      {!hud.photo && <Menu hud={hud} view={commands} open={open} onOpen={(page) => setOpen(open === page ? null : page)} />}
      <main ref={stage} />
      {hud.photo
        ? <><Stick /><PhotoBar game={game} framed={framed} onFrame={setFramed} onTake={orders.shot!} onDone={orders.photo!} /></>
        : <Controls hud={hud} />}
      {!shut && <Notice given={given} hud={hud} onAnswer={decide} />}
      {broken ? (
        <Dialog title={say('The picture stopped')} done={say('Try again')} onDone={() => location.reload()}>
          <p>{say('The graphics processor of this device is not available to the page.')}</p>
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
