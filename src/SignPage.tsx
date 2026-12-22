// The dialog of a city sign, loaded from its own catalog rather than the short about page.
import { useEffect, useRef } from 'preact/hooks';
import { Dialog } from './Dialogs';
import { report } from './report';
import { signText } from './stops';
import type { SignId } from './stops';
import { say } from './words';

/** Static HTML data for all city panels, copied to the build by Vite. */
const CATALOG = '/panels.txt';

/** The catalog, after the first sign that needs it. */
let page: Promise<Document> | null = null;

/** Gets the catalog one time. After a failure, the next sign tries again. */
function load(): Promise<Document> {
  page ??= fetch(CATALOG).then(async (reply) => {
    if (!reply.ok) throw new Error(`The city panels answered ${reply.status}`);
    return new DOMParser().parseFromString(await reply.text(), 'text/html');
  }).catch((error: unknown) => {
    page = null;
    throw error;
  });
  return page;
}

/** Paragraphs of a section, without its title. Its links open beside the game. */
async function section(id: SignId): Promise<Element[]> {
  const parts = [...(await load()).getElementById(id)!.cloneNode(true).childNodes].filter((part) => part instanceof Element).slice(1);
  for (const link of parts.flatMap((part) => [...part.querySelectorAll('a')])) link.target = '_blank';
  return parts;
}

/** First paragraph of a section, which the guide says at the sign. */
export const firstWords = async (id: SignId): Promise<string> => (await section(id))[0].textContent;

/** Dialog with the text of a sign. The about link remains available if loading fails. */
export function SignPage({ id, onDone }: { id: SignId; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    section(id).then((parts) => box.current?.replaceChildren(...parts)).catch(report);
  }, [id]);
  return (
    <Dialog kind="sign" title={signText(id)} done={say('Done')} onDone={onDone}>
      <div ref={box} lang="en" />
      <p><a href="/about" target="_blank">{say('by Anu Sigdel')}</a></p>
    </Dialog>
  );
}
