// The dialog with the map of the city. A tap on the map sends the player to that place.
import { useEffect, useRef, useState } from 'preact/hooks';
import { COLS, DEPTH, TILE } from './city';
import { Dialog } from './Dialogs';
import { on } from './flags';
import type { Game } from './game';
import { PIECES, squareOf } from './pieces';
import { PLAN, drawMark, drawPlan } from './plan';
import type { Mark } from './plan';
import { STOPS, signFoot } from './stops';
import { PAWNS } from './streets';
import { say } from './words';

/** Milliseconds between two drawings of the marks. */
const BEAT = 200;

/** Everything that has a mark, the player last. */
function marks(game: Game): Mark[] {
  return [
    ...STOPS.map((stop): Mark => ({ kind: 'sign', at: signFoot(stop) })),
    ...(on('pieces') ? PIECES : []).map((at, i): Mark => ({ kind: game.pieces.found.has(i) ? 'found' : 'lost', at })),
    ...game.rides.map(({ at }): Mark => ({ kind: 'ride', at })),
    ...game.streets.standing.map(({ at }): Mark => ({ kind: 'pawn', at })),
    ...game.link.guests.seen.map((at): Mark => ({ kind: 'guest', at })),
    { kind: 'you', at: game.hero, heading: game.heading },
  ];
}

/** Dialog with the map of the city, where the player is, and the time that players spent on each tile. */
export function CityMap({ game, onDone }: { game: Game; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const plan = drawPlan(warm ? game.heat.levels() : null);
    const pen = canvas.current!.getContext('2d')!;
    const draw = (): void => {
      pen.drawImage(plan, 0, 0);
      for (const mark of marks(game)) drawMark(pen, mark);
    };
    draw();
    const timer = setInterval(draw, BEAT);
    return () => clearInterval(timer);
  }, [game, warm]);
  return (
    <Dialog kind="map" title={say('You are on {0}', squareOf(game.hero))} done={say('Done')} onDone={onDone}>
      <canvas
        ref={canvas} {...PLAN} role="img" aria-label={say('Map of the city')}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          game.goTo({ x: ((e.clientX - box.left) / box.width) * COLS * TILE, z: ((e.clientY - box.top) / box.height) * DEPTH * TILE });
          onDone();
        }}
      />
      <p>{say('{0} of {1} lost pieces of White found. {2} of {3} black pawns left. A diamond is a horse or a bike. Tap the map to walk there.', game.pieces.found.size, PIECES.length, game.streets.standing.length, PAWNS)}</p>
      {on('heat') && <label className="tick"><input type="checkbox" checked={warm} onChange={(e) => setWarm(e.currentTarget.checked)} /> {say('Where players go')}</label>}
    </Dialog>
  );
}
