// The signs of the tour: a board over the street on two posts, with an emblem on top that fits what the sign tells.
import { P } from './kit';
import type { Corner, Kit, Triple } from './kit';
import { barrel, chessPiece } from './props';
import { signText } from './stops';
import type { SignId } from './stops';

/** Draws an emblem that stands on the board and is about two metres high. */
type Emblem = (k: Kit) => void;

/** Emblem of each sign. */
const EMBLEMS: Record<SignId, Emblem> = {
  'anu-sigdel': (k) => chessPiece(k, 'knight', [0, 0, 0], 0.42, false),
  'how-i-lead': (k) => {
    // A king with two pawns.
    chessPiece(k, 'king', [0, 0, 0], 0.4, false);
    for (const s of [-1, 1]) chessPiece(k, 'pawn', [s * 1.3, 0, 0], 0.26, s > 0);
  },
  'software-factory': (k) => {
    // Works with a saw-tooth roof and a chimney that smokes.
    k.box([0, 0, 0], [3, 0.9, 1.1], P.brick, 1);
    for (const x of [-1, 0, 1]) k.place(x, 0.9, 0, 1, () => k.gable([0, 0, 0], [1.1, 0.55, 1], P.shingle, 0.4));
    k.tube([1.9, 0, 0], 0.2, 0.28, 2.4, P.brick, 1, 10);
    k.mark(1.9, 2.5, 0);
  },
  'open-source': (k) => {
    // A branch that leaves the trunk and comes back.
    const [low, high, out]: Triple[] = [[-0.6, 0.3, 0], [-0.6, 1.9, 0], [0.7, 1.1, 0]];
    for (const [a, b] of [[low, high], [low, out], [out, high]]) k.beam(a, b, 0.1, P.plain, 0.02, 8);
    for (const at of [low, high, out]) k.ball(at, 0.3, P.plain, at === out ? 0.02 : 1, 1, 12);
  },
  kathmandu: (k) => {
    // Stupa: dome, box with eyes, spire of rings, and prayer flags.
    k.box([0, 0, 0], [2.6, 0.24, 1.4], P.ashlar, 1);
    k.turned([0, 0.24, 0], [[1, 0], [0.94, 0.34], [0.7, 0.62], [0.3, 0.76]], P.plain, 1, 18);
    k.box([0, 0.96, 0], [0.56, 0.42, 0.56], P.plain, 1);
    for (const z of [-0.29, 0.29]) for (const x of [-0.13, 0.13]) k.box([x, 1.16, z], [0.14, 0.08, 0.02], P.plain, 0.02);
    for (let i = 0; i < 6; i++) k.tube([0, 1.38 + i * 0.13, 0], 0.27 - i * 0.04, 0.3 - i * 0.04, 0.09, P.plain, i % 2 ? 0.02 : 1, 12);
    for (const s of [-1, 1]) {
      k.beam([0, 2.1, 0], [s * 2.6, 0.1, 0], 0.02, P.plain, 0.02, 4);
      for (let i = 1; i < 6; i++) k.box([s * i * 0.43, 1.84 - i * 0.33, 0], [0.26, 0.2, 0.02], i % 2 ? P.plain : P.stripes, 1);
    }
  },
  'tiered-kv-cache': (k) => {
    // Three tiers: few fast places at the top, and many slow ones below.
    for (let tier = 0; tier < 3; tier++) {
      const count = 5 - tier * 2;
      for (let i = 0; i < count; i++) k.box([(i - (count - 1) / 2) * 0.66, tier * 0.66, 0], [0.58, 0.58, 0.58], [P.darkMarble, P.stripes, P.plain][tier], tier ? 1 : 0);
    }
  },
  'triton-kernel-optimizer': (k) => {
    // The trident of Triton.
    k.beam([0, 0, 0], [0, 2.3, 0], 0.07, P.plain, 0.02, 8);
    k.beam([-0.6, 1.1, 0], [0.6, 1.1, 0], 0.07, P.plain, 0.02, 8);
    for (const s of [-1, 0, 1]) {
      if (s) k.beam([s * 0.6, 1.1, 0], [s * 0.6, 1.9, 0], 0.07, P.plain, 0.02, 8);
      k.tube([s * 0.6, s ? 1.8 : 2.2, 0], 0, 0.2, 0.42, P.plain, 0.02, 8);
    }
  },
  homecrew: (k) => {
    for (const x of [-0.8, 0.8]) barrel(k, x, 0);
    k.place(0, 0.95, 0, 0, () => barrel(k, 0, 0));
  },
  'robot-dog': (k) => {
    // The dog stands in profile on its board.
    k.box([0, 0.62, 0], [1.5, 0.56, 0.6], P.metal, 1);
    for (const x of [-0.55, 0.55]) for (const z of [-0.2, 0.2]) k.box([x, 0, z], [0.2, 0.7, 0.18], P.plain, 0.02);
    k.box([0.95, 1.05, 0], [0.7, 0.6, 0.62], P.plain, 1);
    k.box([1.32, 1.1, 0], [0.3, 0.26, 0.4], P.plain, 0.02);
    for (const z of [-1, 1]) {
      k.box([0.8, 1.5, z * 0.27], [0.18, 0.42, 0.1], P.plain, 0.02);
      k.box([1.08, 1.36, z * 0.32], [0.14, 0.14, 0.02], P.plain, 0.02);
    }
    k.beam([-0.7, 1.1, 0], [-1.1, 1.7, 0], 0.05, P.plain, 0.02, 6);
    k.ball([-1.1, 1.74, 0], 0.12, P.plain, 1, 1, 8);
  },
  'say-hello': (k) => {
    // A letter.
    k.box([0, 0.1, 0], [2.7, 1.7, 0.16], P.plain, 1);
    for (const z of [-0.1, 0.1]) for (const s of [-1, 1]) {
      k.beam([s * 1.3, 1.75, z], [0, 0.85, z], 0.04, P.plain, 0.02, 4);
      k.beam([s * 1.3, 0.14, z], [s * 0.4, 1.1, z], 0.025, P.plain, 0.02, 4);
    }
  },
};

/** Height of the lower edge of the board; a rider on a horse passes under it. */
const CLEAR = 4.7;

/** Diamond at the ends of the board. */
const DIAMOND: Corner[] = [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]];

/** Sign over a street that runs along z, to read from both sides. */
export function gantry(k: Kit, id: SignId): void {
  k.loosely(() => {
    for (const s of [-1, 1]) {
      k.box([s * 3.72, 0, 0], [0.5, 0.5, 0.5], P.ashlar, 1);
      k.box([s * 3.72, 0.5, 0], [0.24, CLEAR + 1.6, 0.24], P.plain, 0.02);
      k.beam([s * 3.72, CLEAR - 1.1, 0], [s * 2.7, CLEAR, 0], 0.07, P.plain, 0.02, 5);
      k.ball([s * 3.72, CLEAR + 2.3, 0], 0.24, P.plain, 1, 1, 10);
    }
    k.box([0, CLEAR, 0], [7.2, 1.9, 0.14], P.plain, 0.02);
    k.box([0, CLEAR + 0.06, 0], [7.06, 1.78, 0.18], P.checker, 1);
    for (const turn of [0, 2]) {
      k.place(0, 0, 0, turn, () => {
        k.sign([0, CLEAR + 0.25, 0.1], signText(id), 5.9, 1.4);
        for (const s of [-1, 1]) k.plate([s * 3.2, CLEAR + 0.95, 0.12], DIAMOND.map(([x, y]): Corner => [x * 0.5, y * 0.9]), 0.06, P.plain, 0.02);
      });
    }
    k.place(0, CLEAR + 1.9, 0, 0, () => EMBLEMS[id](k));
  });
}
