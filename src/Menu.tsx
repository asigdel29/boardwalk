// The menu bar at the top of the page, in the style of the period, with what the player must know at a glance.
import { RIVALS } from './game';
import type { Hud } from './game';

/** Command of the menu "View", with its key. A command that is on has a mark. */
export type Command = { name: string; key: string; on: boolean; run: () => void };

/** Dialogs that the menu opens. */
export type Page = 'options' | 'help';

/** Names of the dialogs in the menu. */
const PAGES: Record<Page, string> = { options: 'Options', help: 'Help' };

/** Bar with the menus on the left and the state of the game on the right. */
export function Menu({ hud, view, open, onOpen }: { hud: Hud; view: Command[]; open: string | null; onOpen: (page: Page) => void }) {
  return (
    <nav className="menu" aria-label="Menu">
      <strong>Untitled</strong>
      <button type="button" popoverTarget="view">View</button>
      <div id="view" popover="auto" className="drop" onClick={(e) => e.currentTarget.hidePopover()}>
        {view.map(({ name, key, on, run }) => (
          <button key={name} type="button" aria-pressed={on} onClick={run}>{name} <kbd>{key}</kbd></button>
        ))}
      </div>
      {(Object.keys(PAGES) as Page[]).map((page) => (
        <button key={page} type="button" aria-pressed={open === page} onClick={() => onOpen(page)}>{PAGES[page]}</button>
      ))}
      {hud.hint && <span className="hint">{hud.hint} <i style={{ rotate: `${hud.turn * 22.5}deg` }} /></span>}
      {hud.players > 0 && <span className="players">Players {hud.players}</span>}
      <span className="clock">{hud.clock}</span>
      <output aria-label="Captured pawns">{hud.captured}/{RIVALS}</output>
    </nav>
  );
}
