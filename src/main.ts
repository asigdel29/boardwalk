// Entry point: hangs the paper at once and gets the game behind it.
import { Paper } from './paper';
import { report } from './report';
import './style.css';

const paper = new Paper();
import('./App').then(({ start }) => start(paper)).catch((error: unknown) => {
  report(error);
  paper.fail();
});
