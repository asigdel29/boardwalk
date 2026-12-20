// The choices of the player about the hour and the weather, for the dialog "Options".
import { useState } from 'preact/hooks';
import { on } from './flags';
import { WEATHERS } from './sky';
import type { Sky, Weather } from './sky';
import { say } from './words';

/** Names of the kinds of weather. */
const SKIES = { clear: 'Clear', rain: 'Rain', storm: 'Storm', snow: 'Snow', fog: 'Fog' } as const satisfies Record<Weather, string>;

/** Hour and weather of the city. The clock stands still after the player sets it, until the player starts it again with the switch that `clock` adds. */
export function SkyChoice({ sky, clock = true }: { sky: Sky; clock?: boolean }) {
  // The sky changes by itself too, so the fields read it at each drawing.
  const [, redraw] = useState(0);
  const set = (change: () => void): void => {
    change();
    redraw((n) => n + 1);
  };
  return (
    <>
      <label>
        {say('Hour')}
        <input type="range" min="0" max="23.9" step="0.1" value={sky.hour} aria-valuetext={`${Math.floor(sky.hour)} h`}
          onInput={(e) => set(() => { sky.hour = Number(e.currentTarget.value); sky.runs = false; })} />
      </label>
      {on('weather') && <label>
        {say('Weather')}
        <select value={sky.choice ?? ''} onChange={(e) => set(() => sky.choose((e.currentTarget.value || null) as Weather | null, true))}>
          <option value="">{say('As it comes')}</option>
          {WEATHERS.map((kind) => <option key={kind} value={kind}>{say(SKIES[kind])}</option>)}
        </select>
      </label>}
      {clock && <label className="tick"><input type="checkbox" checked={sky.runs} onChange={(e) => set(() => { sky.runs = e.currentTarget.checked; })} /> {say('The clock runs')}</label>}
    </>
  );
}
