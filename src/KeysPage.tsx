// The dialog in which the player gives the actions other keys.
import { useEffect, useState } from 'preact/hooks';
import { Dialog } from './Dialogs';
import { ACTIONS } from './keys';
import type { Action, Keys } from './keys';
import { say } from './words';
import type { Text } from './words/text';

/** Names of the actions. */
const NAMES: Record<Action, Text> = {
  forward: 'Walk forward', back: 'Walk back', left: 'Walk left', right: 'Walk right', run: 'Run, gallop, wheelie', strike: 'Sword, or jump',
  use: 'Ride, get off, chess, read', iso: 'Isometric view', pixels: 'Big pixels', photo: 'Photo mode', map: 'Map', tour: 'Guided tour', sound: 'Sound', music: 'Music',
};

/** Table of the actions. A press on a key name waits for the new key. */
export function KeysPage({ keys, onDone }: { keys: Keys; onDone: () => void }) {
  const [asked, setAsked] = useState<Action | null>(null);
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (!asked) return;
    const press = (e: KeyboardEvent): void => {
      e.preventDefault();
      e.stopImmediatePropagation();
      keys.learn(e.code, e.key);
      const changed = keys.change(asked, e.code);
      setRefused(!changed && e.code !== 'Escape');
      if (changed || e.code === 'Escape') setAsked(null);
    };
    window.addEventListener('keydown', press, { capture: true });
    return () => window.removeEventListener('keydown', press, { capture: true });
  }, [asked, keys]);
  const reset = (): void => {
    keys.reset();
    setAsked(null);
    setRefused(false);
  };
  return (
    <Dialog title={say('Keys')} done={say('Done')} onDone={onDone}>
      <p role="status">{say(refused ? 'This key has a different job. Press another one.' : 'Press a button, and then the new key.')}</p>
      <ul className="keys">
        {ACTIONS.map((action) => (
          <li key={action}>
            <span id={`key-${action}`}>{say(NAMES[action])}</span>
            <button type="button" aria-labelledby={`key-${action} key-${action}-name`} aria-pressed={asked === action} onClick={() => setAsked(action)}>
              <span id={`key-${action}-name`}>{asked === action ? '...' : keys.name(action)}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="plain" onClick={reset}>{say('Reset keys')}</button>
    </Dialog>
  );
}
