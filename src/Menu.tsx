// The menu bar at the top of the page, in the style of the period, with what the player must know at a glance.
import type { Hud } from './game';
import type { SignId } from './stops';
import { PAWNS } from './streets';
import { say } from './words';
import type { Text } from './words/text';

/** Command of the menu "View", with its key. A command that is on has a mark, and one that is gone does not show. */
export type Command = { name: string; key: string; on: boolean; run: () => void; gone?: boolean };

/** Dialogs that the menu opens. */
export type Page = 'options' | 'help';

/** Names of the dialogs in the menu. */
const PAGES: Record<Page, Text> = { options: 'Options', help: 'Help' };

/** Bar with the menus on the left and the state of the game on the right. */
export function Menu({ hud, view, open, onOpen }: { hud: Hud; view: Command[]; open: string | null; onOpen: (page: Page | SignId) => void }) {
  return (
    <nav className="menu" aria-label={say('Menu')}>
      <button type="button" aria-pressed={open === 'anu-sigdel'} onClick={() => onOpen('anu-sigdel')}>Anu<span> Sigdel</span></button>
      <button type="button" popoverTarget="view">{say('View')}</button>
      <div id="view" popover="auto" className="drop" onClick={(e) => e.currentTarget.hidePopover()}>
        {view.filter(({ gone }) => !gone).map(({ name, key, on, run }) => (
          <button key={name} type="button" aria-pressed={on} onClick={run}>{name} <kbd>{key}</kbd></button>
        ))}
      </div>
      {(Object.keys(PAGES) as Page[]).map((page) => (
        <button key={page} type="button" aria-pressed={open === page} onClick={() => onOpen(page)}>{say(PAGES[page])}</button>
      ))}
      {hud.hint && <span className="hint">{hud.hint} <i style={{ rotate: `${hud.turn * 22.5}deg` }} /></span>}
      {hud.players > 0 && <span className="players">{say('Players {0}', hud.players)}</span>}
      <span className="clock">{hud.clock}</span>
      <output aria-label={say('Captured pawns')}>{hud.captured}/{PAWNS}</output>
    </nav>
  );
}
