// Entry point: the canvas with large picture pixels, and a menu bar, dialogs and touch controls in the style of the period.
import { Canvas } from '@react-three/fiber/webgpu';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { PointerEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { centre } from './city';
import { City } from './cityMesh';
import { Game, RIVALS, START } from './game';
import type { Hud } from './game';
import { Match } from './match';
import { Paper } from './Paper';
import { drawSigns } from './signs';
import { view } from './surface';
import { World } from './World';
import './style.css';

/** Rows of the picture at each pixel size; the window height is divided by a whole number to get near them. */
const ROWS = { chunky: 450, fine: 900 };

/** Names of the things in reach, as the button shows them. */
const USE = { horse: 'Ride horse', bike: 'Ride bike', chess: 'Play chess' };

// The sign texture is drawn once, so the typeface must be there first.
await drawSigns();
const game = new Game(new City(centre(START.x, START.y)), new Match());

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

function App() {
  const [iso, setIso] = useState(false);
  const [fine, setFine] = useState(true);
  const [shut, setShut] = useState(true);
  const [help, setHelp] = useState(false);
  const [hud, setHud] = useState<Hud>(() => game.hud());
  const height = useWindowHeight() * devicePixelRatio;
  // A whole number of device pixels for each picture pixel keeps the dither clean.
  const block = Math.max(1, Math.round(height / (fine ? ROWS.fine : ROWS.chunky)));
  const won = hud.captured === RIVALS;
  game.iso = iso;

  useEffect(() => {
    const press = (e: KeyboardEvent): void => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      if (e.code === 'KeyI') setIso((on) => !on);
      if (e.code === 'KeyP') setFine((on) => !on);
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
        <span className="hint">{hud.hint}</span>
        {hud.players > 0 && <span className="players">Players {hud.players}</span>}
        <output aria-label="Captured pawns">{hud.captured}/{RIVALS}</output>
      </nav>
      <main>
        <Canvas
          renderer={{ shadows: 'basic', depth: false }}
          dpr={devicePixelRatio / block}
          camera={{ fov: 52, near: 0.2, far: 1500 }}
          aria-label="City on a chessboard"
        >
          <World game={game} onHud={setHud} />
        </Canvas>
      </main>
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
      {shut && <Paper key={height} ready={hud.ready} pixel={block / devicePixelRatio} onOpen={() => setShut(false)} />}
      {help && (
        <dialog open className="alert" aria-labelledby="help-title">
          <h1 id="help-title">White to move</h1>
          <p>Tap a square to walk there. Tap a black pawn to attack it, or a horse or a bike to ride it. Drag to look around.</p>
          <dl>
            <dt>W A S D</dt><dd>walk or steer</dd>
            <dt>Shift</dt><dd>run, gallop, wheelie</dd>
            <dt>Space</dt><dd>sword, or jump on a ride</dd>
            <dt>E</dt><dd>ride, get off, play chess</dd>
            <dt>I, P</dt><dd>isometric view, big pixels</dd>
          </dl>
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

createRoot(document.getElementById('root')!).render(<App />);
