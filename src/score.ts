// The music as notes: four old pieces that belong to nobody, written again for a few square waves.

/** Moment of the game that has its own piece. */
export type Mood = 'day' | 'night' | 'ride' | 'chess';

/** Note with its start and length in ticks of its piece, and its height as a MIDI number. */
export type Note = { at: number; length: number; height: number };

/** Piece of music. */
export type Score = {
  notes: Note[];
  /** Length of the piece and of one bar in ticks, and seconds of one tick. */
  length: number;
  bar: number;
  tick: number;
  /** Loudness from 0 to 1, and seconds of silence before the piece starts again. */
  loud: number;
  rest: number;
};

/** Steps from C to each note of the scale. */
const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI number of a note name, for example 69 for "A4" and 66 for "F#4". */
export function heightOf(name: string): number {
  const [letter, ...rest] = name;
  const height = STEPS[letter] + (rest[0] === '#' ? 1 : 0) + (Number(rest.at(-1)) + 1) * 12;
  if (Number.isNaN(height)) throw new Error(`"${name}" is not a note`);
  return height;
}

/**
 * Reads one voice. Each word is a note, notes with "+" between them, or "-" for silence, with its length in ticks after ":".
 * A word without a length takes the one before it. The "|" between bars is for the reader, and a bar in the wrong place is an error.
 */
export function voice(text: string, bar: number): Note[] {
  const notes: Note[] = [];
  let [at, length] = [0, 1];
  for (const word of text.trim().split(/\s+/)) {
    if (word === '|') {
      if (at % bar) throw new Error(`A bar ends at tick ${at}`);
      continue;
    }
    const [names, ticks] = word.split(':');
    length = ticks ? Number(ticks) : length;
    if (names !== '-') for (const name of names.split('+')) notes.push({ at, length, height: heightOf(name) });
    at += length;
  }
  return notes;
}

/** Joins voices to a piece. */
function score(voices: Note[][], settings: Omit<Score, 'notes' | 'length'>): Score {
  const notes = voices.flat().sort((a, b) => a.at - b.at);
  const end = Math.max(...notes.map(({ at, length }) => at + length));
  return { notes, length: Math.ceil(end / settings.bar) * settings.bar, ...settings };
}

/** Walk by day: Minuet in G by Christian Petzold, 1725. */
const MINUET = [
  `D5:2 G4:1 A4 B4 C5 | D5:2 G4 G4 | E5:2 C5:1 D5 E5 F#5 | G5:2 G4 G4 | C5:2 D5:1 C5 B4 A4 | B4:2 C5:1 B4 A4 G4 | F#4:2 G4:1 A4 B4 G4 | A4:6 |
   D5:2 G4:1 A4 B4 C5 | D5:2 G4 G4 | E5:2 C5:1 D5 E5 F#5 | G5:2 G4 G4 | C5:2 D5:1 C5 B4 A4 | B4:2 C5:1 B4 A4 G4 | A4:2 B4:1 A4 G4 F#4 | G4:6 |
   B5:2 G5:1 A5 B5 G5 | A5:2 D5:1 E5 F#5 D5 | G5:2 E5:1 F#5 G5 D5 | C#5:2 B4:1 C#5 A4:2 | A4:1 B4 C#5 D5 E5 F#5 | G5:2 F#5 E5 | F#5:2 A4 C#5 | D5:6 |
   D5:2 G4:1 F#4 G4:2 | E5:2 G4:1 F#4 G4:2 | D5:2 C5 B4 | A4:1 G4 F#4 G4 A4:2 | D4:1 E4 F#4 G4 A4 B4 | C5:2 B4 A4 | B4:1 D5 G4:2 F#4 | G4:6`,
  `G3:4 A3:2 | B3:6 | C4:6 | B3:6 | A3:6 | G3:6 | D4:2 B3 G3 | D4:2 D3:1 C4 B3 A3 |
   B3:4 A3:2 | G3:2 B3 G3 | C4:6 | B3:2 C4:1 B3 A3 G3 | A3:4 F#3:2 | G3:4 B3:2 | C4:2 D4 D3 | G3:4 G2:2 |
   G3:6 | F#3:6 | E3:2 G3 E3 | A3:4 A2:2 | A3:6 | B3:2 D4 C#4 | D4:2 F#3 A3 | D4:2 D3 C4 |
   B3:6 | C4:6 | B3:2 A3 G3 | D4:4 -:2 | D3:4 F#3:2 | E3:2 G3 F#3 | G3:2 B2 D3 | G3:2 D3 G2`,
];

/** Walk at night: start of Gymnopédie No. 1 by Erik Satie, 1888. The second and third voice go to and fro between two chords. */
const SWAY = ['G2:3 | D2:3 | ', '-:1 B3+D4+F#4:2 | -:1 A3+C#4+F#4:2 | '];
const GYMNOPEDIE = [
  `-:12 | -:1 F#5 A5 | G5 F#5 C#5 | B4 C#5 D5 | A4:3 | F#4:12 | -:1 F#5 A5 | G5 F#5 C#5 | B4 C#5 D5 | A4:3 | C#5:3 | F#5:3 | E4:9`,
  `${SWAY[0].repeat(8)}F#2:3 | B2:3 | E2:3 | E2:3 | D2:3`,
  `${SWAY[1].repeat(8)}-:1 A3+C#4+F#4:2 | -:1 B3+D4+F#4:2 | -:1 G3+B3+E4:2 | -:1 B3+D4+G4:2 | -:1 A3+D4+F#4:2`,
];

/** Ride: gallop of the William Tell overture by Gioachino Rossini, 1829. */
const CALL = 'B4:2 B4:1 B4 B4:2 B4:1 B4 | E5:2 F#5 G#5';
const THEME = `${CALL} B4:1 B4 | B4:2 B4:1 B4 E5:2 G#5:1 G#5 | F#5:2 D#5 B4 B4:1 B4 | ${CALL} E5:1 G#5 | B5:5 A5:1 G#5 F#5 | E5:2 G#5 E5`;
const TONIC = 'E3:2 G#3+B3 E3 G#3+B3 | ';
const DOMINANT = 'B2:2 A3+D#4 B2 A3+D#4 | ';
const GALLOP = [
  `-:6 B4:1 B4 | ${THEME} B4:1 B4 | ${THEME} -:2`,
  `-:8 | ${`${TONIC.repeat(3)}${DOMINANT}${TONIC.repeat(2)}${DOMINANT}${TONIC}`.repeat(2)}`,
];

/** Chess: Prelude in C major by Johann Sebastian Bach, 1722. Each bar is one chord of five notes, as MIDI numbers. */
const CHORDS = `60 64 67 72 76|60 62 69 74 77|59 62 67 74 77|60 64 67 72 76|60 64 69 76 81|60 62 66 69 74|59 62 67 74 79|59 60 64 67 72|
57 60 64 67 72|50 57 62 66 72|55 59 62 67 71|55 58 64 67 73|53 57 62 69 74|53 56 62 65 71|52 55 60 67 72|52 53 57 60 65|
50 53 57 60 65|43 50 55 59 65|48 52 55 60 64|48 55 58 60 64|41 53 57 60 64|42 48 57 60 63|44 53 59 60 62|43 53 55 59 62|
43 52 55 60 64|43 50 55 60 65|43 50 55 59 65|43 51 57 60 66|43 52 55 60 67|43 50 55 60 65|43 50 55 59 65|36 48 55 58 64|
36 48 53 57 65|36 47 55 59 65|36 48 52 55 60`;

/** Breaks each chord into the sixteen steps of a bar: the two low notes stay, and the three high ones run over them. */
function prelude(chords: string): Note[] {
  return chords.split('|').flatMap((chord, bar) => {
    const [low, next, ...high] = chord.trim().split(' ').map(Number);
    return [0, 8].flatMap((half) => {
      const at = bar * 16 + half;
      const run = [0, 1, 2, 3, 4, 5].map((i) => ({ at: at + 2 + i, length: 1, height: high[i % 3] }));
      return [{ at, length: 8, height: low }, { at: at + 1, length: 7, height: next }, ...run];
    });
  });
}

/** The piece of each mood. */
export const SCORES: Record<Mood, Score> = {
  day: score(MINUET.map((text) => voice(text, 6)), { bar: 6, tick: 0.27, loud: 0.8, rest: 40 }),
  night: score(GYMNOPEDIE.map((text) => voice(text, 3)), { bar: 3, tick: 0.85, loud: 0.7, rest: 30 }),
  ride: score(GALLOP.map((text) => voice(text, 8)), { bar: 8, tick: 0.1, loud: 0.7, rest: 25 }),
  chess: score([prelude(CHORDS)], { bar: 16, tick: 0.22, loud: 0.75, rest: 20 }),
};
