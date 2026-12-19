// The bar of the photo mode: lens, hour, weather, frame, and the button that takes the picture.
import { useState } from 'react';
import type { Game } from './game';
import { LENS } from './photo';
import { SkyChoice } from './SkyChoice';
import { say } from './words';

export function PhotoBar({ game, framed, onFrame, onTake, onDone }: { game: Game; framed: boolean; onFrame: (on: boolean) => void; onTake: () => void; onDone: () => void }) {
  const [, redraw] = useState(0);
  const { photo } = game;
  if (!photo) return null;
  return (
    <section className="alert photo" aria-label={say('Photo mode')}>
      <label>
        {say('Lens')}
        <input type="range" min={LENS[0]} max={LENS[1]} value={photo.lens} onChange={(e) => {
          photo.lens = Number(e.target.value);
          redraw((n) => n + 1);
        }} />
      </label>
      <SkyChoice sky={game.sky} clock={false} />
      <label className="tick"><input type="checkbox" checked={framed} onChange={(e) => onFrame(e.target.checked)} /> {say('Postcard')}</label>
      <div>
        <button type="button" className="plain" onClick={onDone}>{say('Done')}</button>
        <button type="button" onClick={onTake}>{say('Take picture')}</button>
      </div>
    </section>
  );
}
