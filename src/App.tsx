// The page of the game: the canvas with large picture pixels, and a menu bar, dialogs and touch controls in the style of the period.
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { render } from 'preact';
import type { ComponentChildren, TargetedPointerEvent } from 'preact';
import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import { START, centre } from './city';
import { CityMap } from './CityMap';
import { City } from './cityMesh';
import { Dialog, Help, Question } from './Dialogs';
import { load, on } from './flags';
import { Game } from './game';
import type { Hud } from './game';
import type { Order } from './hands';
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
import { SignPage, firstWords } from './SignPage';
import { SkyChoice } from './SkyChoice';
import { STOPS, signText } from './stops';
import type { SignId } from './stops';
import { PAWNS } from './streets';
import { answer, asks, lastAnswer, noted } from './visitor';
import type { Answer } from './visitor';
import { LANGUAGES, choose, first, say } from './words';
import type { Language } from './words';

/** Rows of the picture with big pixels. */
const CHUNKY = 450;

/** Dialog that is open. */
type Open = Page | SignId | 'keys' | 'map' | null;

/** Names of the things in reach, as the button shows them. */
const USE = { horse: 'Ride horse', bike: 'Ride bike', chess: 'Play chess', sign: 'Read' } as const;

// The threads of the city start at once. The game waits for the typeface of the signs and for the switches.
const city = new City(centre(START.x, START.y));
await Promise.all([drawSigns(), load()]);
const game = new Game(city, new Match());
const picture = new Picture(game);

/** Draws the page again when the window gets a new height, which sets the size of a picture pixel. */
function useWindowHeight(): void {
  const [, changed] = useReducer(() => innerHeight, innerHeight);
  useEffect(() => {
    const look = (): void => changed(null);
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  }, []);
}

/** Round pad for the thumb; it sets the stick of the game. */
function Stick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const set = (x: number, y: number): void => {
    Object.assign(game.hands.stick, { x, y: -y });
    setKnob({ x, y });
  };
  // The stick goes away when a game of chess starts, also under a thumb.
  useEffect(() => () => { Object.assign(game.hands.stick, { x: 0, y: 0 }); }, []);
  const move = (e: TargetedPointerEvent<HTMLDivElement>): void => {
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
  await hand(postcard(picture.snap(), framed ? [place, clock] : null), `boardwalk-${squareOf(game.hero)}-${clock.replace(':', '-')}.png`);
}

/** Dialog over the city: the map, the options, the keys, the help or the end of the hunt. */
function Pages({ open, hud, options, onOpen }: { open: Open; hud: Hud; options: ComponentChildren; onOpen: (open: Open) => void }) {
  const close = (): void => onOpen(null);
  if (open === 'map') return <CityMap game={game} onDone={close} />;
  if (open === 'keys') return <KeysPage keys={game.hands.keys} onDone={() => onOpen('options')} />;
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
  const sign = STOPS.find(({ id }) => id === open);
  if (sign) return <SignPage id={sign.id} onDone={close} />;
  if (hud.captured < PAWNS) return null;
  return (
    <Dialog title={say('Board cleared')} done={say('Play again')} onDone={() => game.streets.restart()}>
      <p>{say('You took all {0} black pawns.', PAWNS)}</p>
    </Dialog>
  );
}

/** What the guide says, and the orders for the guide. Without the text, the name of the sign stays. */
function Guide({ tour: { id, here }, useKey }: { tour: NonNullable<Hud['tour']>; useKey: string }) {
  const [words, setWords] = useState('');
  useEffect(() => {
    setWords('');
    firstWords(id).then(setWords).catch(report);
  }, [id]);
  return (
    <section className="status guide" aria-label={say('Guided tour')}>
      <p role="status">{here ? words || signText(id) : say('Next sign: {0}', signText(id))}</p>
      {here && <button type="button" onClick={() => game.order('use')}>{say('Read')} <kbd>{useKey}</kbd></button>}
      <button type="button" onClick={() => game.skip()}>{say('Next')}</button>
      <button type="button" onClick={() => game.order('tour')}>{say('Stop')}</button>
    </section>
  );
}

/** Calls the guide. */
const TourButton = () => on('tour') && <button type="button" onClick={() => game.order('tour')}>{say('Guided tour')} <kbd>{game.hands.keys.name('tour')}</kbd></button>;

/** Controls over the picture: the stick, the buttons, and the line about the game of chess; or the guide. */
function Controls({ hud: { chess, near, riding, useKey, tour } }: { hud: Hud }) {
  if (tour) return <Guide tour={tour} useKey={useKey} />;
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
        {chess === null && <TourButton />}
        {use && <button type="button" onClick={() => game.order('use')}>{use} <kbd>{useKey}</kbd></button>}
        {chess === null && <button type="button" className="touch" onPointerDown={() => game.order('strike')}>{say(riding ? 'Jump' : 'Sword')}</button>}
      </div>
    </>
  );
}

/** Question or line at the top of the picture. The question waits until the end of the tour. A controller has no pointer for the question, so its player finds the choice in Options. */
function Notice({ given, hud, onAnswer }: { given: Answer; hud: Hud; onAnswer: (given: 'yes' | 'no') => void }) {
  if (asks && !given && !hud.tour && !hud.news && hud.hand !== 'pad') return <Question onAnswer={onAnswer} />;
  return hud.lesson && <p className="question" role="status">{hud.lesson}</p>;
}

/** Choices about sound, music and language; the children come after them. */
function Choices({ sound, onSound, onLanguage, children }: { sound: boolean; onSound: (on: boolean) => void; onLanguage: (language: Language) => void; children: ComponentChildren }) {
  const [music, setMusic] = useState(game.feel.music.on);
  const [language, setLanguage] = useState(first);
  const speak = (next: Language): void => {
    choose(next).then(() => {
      setLanguage(next);
      onLanguage(next);
    }).catch(report);
  };
  return (
    <>
      <label className="tick"><input type="checkbox" checked={sound} onChange={(e) => onSound(e.currentTarget.checked)} /> {say('Sound')}</label>
      {on('music') && <label className="tick"><input type="checkbox" checked={music} disabled={!sound} onChange={(e) => {
        game.feel.music.on = e.currentTarget.checked;
        setMusic(e.currentTarget.checked);
      }} /> {say('Music')}</label>}
      <label>
        {say('Language')}
        <select value={language} onChange={(e) => speak(e.currentTarget.value as Language)}>
          {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
        </select>
      </label>
      {children}
    </>
  );
}

/** Switch of the player for cookies. It is off before the first answer. */
function Cookies({ given, onAnswer }: { given: Answer; onAnswer: (given: 'yes' | 'no') => void }) {
  if (!asks) return null;
  return <label className="tick"><input type="checkbox" checked={given === 'yes'} onChange={(e) => onAnswer(e.currentTarget.checked ? 'yes' : 'no')} /> {say('Cookies and recording')}</label>;
}

/** True if the page follows an order: in the photo mode only what belongs to a picture, and no photo mode without its switch. */
function allowed(order: Order, photo: boolean): boolean {
  return photo ? ['photo', 'shot', 'pixels', 'sound', 'music'].includes(order) : order !== 'photo' || on('photo');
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
  // A new language draws the page again.
  const [, setLanguage] = useState<Language | null>(null);
  const [framed, setFramed] = useState(true);
  const stage = useRef<HTMLElement>(null);
  useWindowHeight();
  // With a controller, the focus always has a frame.
  document.body.dataset.hand = hud.hand;
  game.eye.iso = iso;
  picture.scale = devicePixelRatio / blockFor(fine ? FINE : CHUNKY);

  /** Switches the sound. */
  const hear = (on: boolean): void => {
    game.feel.sound.on = on;
    setSound(on);
  };

  /** Shows the new answer at once, and keeps it when the server has it. */
  const decide = (next: 'yes' | 'no'): void => {
    setGiven(next);
    answer(next, game.heat).catch(report);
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
      game.welcome();
      // The question must not show before the first picture of the tour.
      setHud(game.hud());
      // A yes from the last visit still counts; the server makes the cookie new.
      if (asks && lastAnswer() === 'yes') answer('yes', game.heat).catch(report);
    });
    const press = (e: KeyboardEvent): void => {
      if (e.code !== 'Escape') return;
      setOpen(null);
      if (game.eye.photo) game.togglePhoto();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const orders: Partial<Record<Order, () => void>> = {
    iso: () => setIso(!iso), pixels: () => setFine(!fine), sound: () => hear(!sound), music: () => { game.feel.music.on = !game.feel.music.on; }, options: () => setOpen('options'), map: () => setOpen('map'),
    photo: () => {
      setIso(false);
      game.togglePhoto();
    },
    shot: () => void shoot(framed).catch((e: unknown) => {
      report(e);
      game.tell(say('The picture was not saved'));
    }),
  };
  game.onOrder = (order) => {
    if (allowed(order, hud.photo)) orders[order]?.();
  };
  game.onRead = setOpen;
  const { keys } = game.hands;
  const commands = [
    { name: say('Isometric view'), key: keys.name('iso'), on: iso, run: orders.iso! },
    { name: say('Big pixels'), key: keys.name('pixels'), on: !fine, run: orders.pixels! },
    { name: say('Photo mode'), key: keys.name('photo'), on: hud.photo, run: orders.photo!, gone: !on('photo') },
    { name: say('Map'), key: keys.name('map'), on: open === 'map', run: orders.map! },
  ];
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
      ) : <Pages open={open} hud={hud} options={<Choices sound={sound} onSound={hear} onLanguage={setLanguage}><Cookies given={given} onAnswer={decide} /></Choices>} onOpen={setOpen} />}
    </>
  );
}

// Fingers mean a phone or a tablet: it draws less of the small detail.
if (matchMedia('(pointer: coarse)').matches) view.thrift.value = 1.6;

/** Shows the game behind the paper. */
export function start(paper: Paper): void {
  render(<App paper={paper} />, document.getElementById('root')!);
  // Vercel counts visits and measures loading times without cookies. The numbers wait until the page is there.
  if (import.meta.env.DEV || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
  const names = import.meta.env.VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG;
  void paper.opened.then(() => {
    inject({}, names);
    injectSpeedInsights({}, names);
  });
}
