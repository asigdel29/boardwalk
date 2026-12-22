// Checks that the short about page and city catalog remain independent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { STOPS } from './stops.ts';
import { INTRO, say } from './words.ts';

/** Source file relative to this test. */
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');

test('about contains only the approved introduction, public contacts and a city link', () => {
  const about = read('../about.html');
  assert.ok(about.includes('<title>anu sigdel | about</title>'));
  const paragraphs = about.split('<p>').slice(1, -1).map((part) => part.split('</p>')[0]);
  assert.deepEqual(paragraphs, [
    'hi, i’m anu. i love building things, and i lead engineering at lora.',
    'my background is in computer science, cognitive science and biomedical informatics. i’m curious about minds, machines, and how they shape each other. usually building something, occasionally writing about it.',
    'i made this city so you could wander around instead of scrolling through another portfolio.',
  ]);
  const links = about.split('<a href="').slice(1).map((part) => part.split('</a>')[0]);
  assert.deepEqual(links, [
    'mailto:sigdelanubhav@gmail.com">email',
    'https://github.com/asigdel29">github',
    'https://www.linkedin.com/in/asigdel/">linkedin',
    'https://x.com/sigdel29">x',
    'https://sigdel29.substack.com">writing',
    '/">back to the city',
  ]);
  assert.equal(about.split('<section ').length - 1, 1);
  assert.ok(!about.includes('<h2>'));
});

test('all ten city panels remain available independently of about', () => {
  const catalog = read('../public/panels.txt');
  const sections = catalog.split('<section id="').slice(1);
  assert.deepEqual(sections.map((part) => part.split('"')[0]), STOPS.map(({ id }) => id));
  assert.equal(sections.length, 10);
  for (const section of sections) assert.ok(section.includes('<p>'));
  const source = read('./SignPage.tsx');
  assert.ok(source.includes("const CATALOG = '/panels.txt'"));
  assert.ok(source.includes('fetch(CATALOG)'));
});

test('approved labels do not change the tour shortcut or pawn count', () => {
  assert.equal(say('Skip the game'), 'view portfolio');
  assert.equal(say('Guided tour'), 'take a tour');
  assert.equal(say('Help'), 'how to play');
  assert.equal(INTRO, 'i’m anu. i love building things, and i lead engineering at lora. this city is a way to explore what i’ve made.');
  const app = read('./App.tsx');
  assert.ok(app.includes("{say('Guided tour')} <kbd>{game.hands.keys.name('tour')}</kbd>"));
  assert.ok(read('./Menu.tsx').includes('{hud.captured}/{PAWNS}'));
});
