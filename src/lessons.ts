// The short lessons about the controls: one at a time, each at the moment when it helps.
import type { Game } from './game';
import type { Hand } from './hands';
import { PAD } from './pad';
import { say } from './words';

/** Seconds for which a lesson stays if the player does not do what it says. */
const PATIENCE = 20;

/** A lesson: the text for what the player holds, when it helps, and when it is learned. */
type Lesson = { text: (game: Game) => Record<Hand, string>; now: (game: Game) => boolean; learned: (game: Game) => boolean };

/** Every lesson, the first one first. */
const LESSONS: Lesson[] = [
  {
    text: ({ hands: { keys } }) => ({ keys: say('Walk with {0}, or click a square', keys.walk), touch: say('Walk with the stick, or tap a square'), pad: say('Walk with the left stick') }),
    now: () => true, learned: ({ walked, ride }) => walked > 4 || ride !== null,
  },
  {
    text: () => ({ keys: say('Drag to look around'), touch: say('Drag to look around'), pad: say('Look around with the right stick') }),
    now: ({ ride }) => !ride, learned: ({ eye }) => eye.looked > 0,
  },
  {
    text: () => {
      const arrow = say('The arrow leads to a black pawn');
      return { keys: arrow, touch: arrow, pad: arrow };
    },
    now: ({ ride }) => !ride, learned: ({ streets }) => streets.pawns.some(({ burst }) => burst > 0),
  },
  {
    text: ({ hands: { keys, pad } }) => {
      const jump = (button: string): string => say('Ride at a ramp, and press {0} at its edge', button);
      return { keys: jump(keys.name('strike')), touch: say('Ride at a ramp, and tap Jump at its edge'), pad: jump(pad.name(PAD.south)) };
    },
    now: ({ ride }) => ride !== null, learned: ({ ride }) => ride !== null && ride.air > 0.8,
  },
];

/** Hints for a new player. Each one shows when it helps, and goes when the player has done what it says. */
export class Lessons {
  /** Lessons that are not learned, and the seconds for which the first one that fits has been there. */
  private left = LESSONS;
  private patience = 0;

  /** First lesson that helps now. */
  private first(game: Game): Lesson | undefined {
    return this.left.find((lesson) => lesson.now(game));
  }

  /** Text of the lesson that helps now, or nothing. */
  text(game: Game): string {
    return this.first(game)?.text(game)[game.hands.kind] ?? '';
  }

  /** Forgets the lessons that the player knows, and the one that has been there too long. */
  step(game: Game, dt: number): void {
    const before = this.first(game);
    this.patience += dt;
    this.left = this.left.filter((lesson) => !lesson.learned(game) && !(lesson === before && this.patience > PATIENCE));
    if (this.first(game) !== before) this.patience = 0;
  }
}
