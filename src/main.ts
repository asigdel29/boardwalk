// Entry point: hangs the paper at once and gets the game behind it.
import { coverCopy } from './coverCopy';
import { fetchCover, savedCover } from './coverFetch';
import { Paper } from './paper';
import { report } from './report';
import './style.css';
import { first, speak } from './words';

/** The game, which loads behind the paper. */
const app = import('./App');
// The paper waits for its language. Without the file of the language, the page is in English.
const language = first();
const edit = fetchCover();
void speak(language).catch(report).then(() => {
  const paper = new Paper(coverCopy(language, savedCover()));
  void edit.then((next) => { if (next) paper.changeCopy(coverCopy(language, next)); });
  app.then(({ start }) => start(paper)).catch((error: unknown) => {
    report(error);
    paper.fail();
  });
});
