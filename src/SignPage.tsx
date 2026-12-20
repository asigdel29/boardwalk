// The dialog of a sign. Its text is a section of the page about the maker, so the text has one source and also works without the game.
import { useEffect, useRef } from 'preact/hooks';
import { Dialog } from './Dialogs';
import { report } from './report';
import { signText } from './stops';
import type { SignId } from './stops';
import { say } from './words';

/** Address of the page about the maker. */
const PAGE = '/about';

/** The page, after the first sign that needs it. */
let page: Promise<Document> | null = null;

/** Gets the page one time. After a failure, the next sign tries again. */
function load(): Promise<Document> {
  page ??= fetch(PAGE).then(async (reply) => {
    if (!reply.ok) throw new Error(`The page about the maker answered ${reply.status}`);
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

/** Dialog with the text of a sign. If the text does not come, the link to the page stays. */
export function SignPage({ id, onDone }: { id: SignId; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    section(id).then((parts) => box.current?.replaceChildren(...parts)).catch(report);
  }, [id]);
  return (
    <Dialog kind="sign" title={signText(id)} done={say('Done')} onDone={onDone}>
      <div ref={box} lang="en" />
      <p><a href={PAGE} target="_blank">{say('Everything on one page')}</a></p>
    </Dialog>
  );
}
