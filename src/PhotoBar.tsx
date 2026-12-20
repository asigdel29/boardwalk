// The bar of the photo mode: lens, hour, weather, frame, and the button that takes the picture.
import { useState } from 'preact/hooks';
import type { Game } from './game';
import { LENS } from './photo';
import { SkyChoice } from './SkyChoice';
import { say } from './words';

/** Panel of the photo mode: the lens, the sky, the frame and the button that takes the picture. */
export function PhotoBar({ game, framed, onFrame, onTake, onDone }: { game: Game; framed: boolean; onFrame: (on: boolean) => void; onTake: () => void; onDone: () => void }) {
  const [, redraw] = useState(0);
  const { photo } = game.eye;
  if (!photo) return null;
  return (
    <section className="alert photo" aria-label={say('Photo mode')}>
      <label>
        {say('Lens')}
        <input type="range" min={LENS[0]} max={LENS[1]} value={photo.lens} onInput={(e) => {
          photo.lens = Number(e.currentTarget.value);
          redraw((n) => n + 1);
        }} />
      </label>
      <SkyChoice sky={game.sky} clock={false} />
      <label className="tick"><input type="checkbox" checked={framed} onChange={(e) => onFrame(e.currentTarget.checked)} /> {say('Postcard')}</label>
      <div>
        <button type="button" className="plain" onClick={onDone}>{say('Done')}</button>
        <button type="button" onClick={onTake}>{say('Take picture')}</button>
      </div>
    </section>
  );
}
