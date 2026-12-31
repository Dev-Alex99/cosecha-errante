import type { ClipDrawing } from '../drawing.ts';
import { RAMPS, SIGNS } from '../palette.ts';
import { cycle, film, wave, type Halves } from '../parts.ts';
import { ARMS, between } from './bust.ts';
import type { Freed } from './freed.ts';
import type { Tailored } from './queen.ts';

// What a Queen does without her gown: thin, fast and with her horns down. She looks to the right.

const { ready, high, cocked, limp, guard, swept } = ARMS;
const { spark, flash } = SIGNS;
const { linen: BONE } = RAMPS;

/** Her horns point at whoever she goes for, and nothing else of her is in front of them. */
const HORNS: Freed = { low: 20, lean: 0.98, nod: 0.3, up: 3, arms: swept, jaws: 0.5, ruff: 1, eyes: spark };
/** They went into the ground, with both blades. */
const NAILED: Freed = {
  nailed: [
    [40, 5],
    [62, 3],
  ],
};

export function bareClips(tailored: Tailored) {
  const { stage, size, freed, clods } = tailored;
  const { x: X, y: Y } = stage.feet;

  /** What she leaves behind when she goes that fast: lines of air, each time in another place. */
  function rushing(pose: Required<Halves>, frame: number): Halves {
    for (const [up, from, long] of [
      [84, 30, 44],
      [66, 42, 52],
      [44, 52, 40],
      [24, 46, 58],
      [8, 60, 36],
    ]) {
      const back = from + ((frame * 17 + up) % 23),
        end = Math.min(104, back + long);
      pose.glow.tube(
        [
          [X - back * size, Y - up * size],
          [X - end * size, Y - (up + 1) * size],
        ],
        [1.3 * size, 0.2],
        [frame % 2 ? flash : BONE[4]],
      );
    }
    return pose;
  }
  /** Clods that jump at her feet. */
  const dug = (how: Freed, t: number, reach = 46): Halves => {
    const pose = freed(how);
    return { ...pose, glow: clods(pose.glow, t, reach, 3) };
  };

  const running = cycle(8, (turn) => {
    const falls = Math.abs(wave(turn));
    return freed({
      run: turn,
      low: 5 + falls * 5,
      sway: wave(turn * 2) * 1.5,
      lean: 0.42 + falls * 0.08,
      nod: -0.12 - falls * 0.06,
      arms: between(ready, swept, 0.34 + 0.14 * wave(turn)),
      jaws: 0.25,
      lit: 0.55 + falls * 0.25,
    });
  });

  /** She pulls, and slips back in: twice, and twice more a bit further out. */
  const pulls = [0, 0, 3, 3].flatMap((i) => [
    freed({ ...NAILED, low: 24 - i * 3, sway: -5 - i, lean: 0.86 - i * 0.05, nod: 0.3, jaws: 0.9, eyes: null, lit: 1 }),
    freed({ ...NAILED, low: 26 - i * 3, sway: -8 - i, lean: 0.8 - i * 0.05, nod: 0.2, jaws: 1, eyes: null, lit: 0.7 }),
    freed({ ...NAILED, low: 33 - i * 2, sway: 2, lean: 1.12, nod: 0.42, jaws: 0.4, eyes: null, lit: 0.3 }),
  ]);

  return {
    rest: film(
      [
        freed({ low: 2, lean: 0.1, arms: ready }),
        freed({ low: 4, lean: 0.14, arms: ready, lit: 0.8 }),
        freed({ low: 6, lean: 0.18, arms: ready, lit: 1, jaws: 0.35 }),
        freed({ low: 4, lean: 0.14, arms: ready, lit: 0.8 }),
      ],
      { ticks: [7, 4, 7, 4], loop: true },
    ),
    run: film(running, { ticks: 3, loop: true }),
    // She stands up to scream, falls on her blades, and goes back and down until there is nothing left but her horns.
    charge: film(
      [
        freed({ low: 2, lean: 0.05, arms: ready, jaws: 0.4 }),
        freed({ low: -4, lean: -0.4, nod: -0.15, up: 5, arms: high, jaws: 1, ruff: 1, eyes: spark, lit: 1 }),
        freed({ low: -5, lean: -0.46, nod: -0.2, up: 6, arms: cocked, jaws: 1, ruff: 1, eyes: spark, lit: 1 }),
        freed({ low: 10, lean: 0.55, arms: guard, jaws: 0.6, ruff: 0.8, eyes: spark }),
        dug({ ...HORNS, low: 18, lean: 0.8, shift: -3, run: 0.02, lit: 0.7 }, 0.2, 40),
        freed({ ...HORNS, low: 22, shift: -7, run: 0.3, lit: 0.8 }),
        dug({ ...HORNS, low: 25, shift: -10, run: 0.02, lit: 0.9 }, 0.25, 52),
        freed({ ...HORNS, low: 28, shift: -14, run: 0.3, lit: 1 }),
        freed({ ...HORNS, low: 31, shift: -17, lean: 1.06, lit: 1 }),
        rushing(freed({ ...HORNS, low: 14, shift: 6, run: 0.5, lit: 1 }), 0),
        rushing(freed({ ...HORNS, low: 16, shift: 4, run: 0.75, lit: 1 }), 1),
      ],
      { ticks: [3, 4, 5, 3, 3, 3, 3, 3, 3, 2, 2], impact: 9 },
    ),
    dash: film(
      cycle(4, (turn, frame) =>
        rushing(freed({ ...HORNS, low: frame % 2 ? 13 : 18, run: turn, lit: 1, sway: frame % 2 ? 2 : 0 }), frame),
      ),
      { ticks: 2, loop: true },
    ),
    stuck: film(
      [
        dug({ ...NAILED, low: 36, sway: 9, lean: 1.3, nod: 0.5, jaws: 1, ruff: 1, eyes: null, lit: 1 }, 0.25, 62),
        dug({ ...NAILED, low: 34, sway: 6, lean: 1.2, nod: 0.5, jaws: 0.8, ruff: 0.6, eyes: null, lit: 1 }, 0.6, 62),
        ...pulls,
        dug({ low: -3, lean: -0.55, nod: -0.2, sway: -5, arms: high, jaws: 0.9, eyes: null }, 0.3, 50),
        freed({ low: 8, lean: -0.2, sway: -6, arms: limp, jaws: 0.5, eyes: null }),
        freed({ low: 7, lean: 0.3, nod: 0.3, sway: 3, arms: limp, jaws: 0.4, eyes: null }),
        freed({ low: 4, lean: 0.15, arms: ready }),
      ],
      { stays: true, ticks: [3, 4, ...[0, 1, 2, 3].flatMap(() => [4, 4, 4]), 4, 4, 5, 4] },
    ),
    // She has hit somebody: she brakes on four legs, turns her head to one side and to the other and goes on.
    skid: film(
      [
        dug({ low: 24, sway: -9, lean: -0.35, nod: 0.3, arms: high, jaws: 0.8, ruff: 1, eyes: spark }, 0.25, 54),
        dug({ low: 26, sway: -11, lean: -0.42, nod: 0.25, arms: cocked, jaws: 0.8, ruff: 1, eyes: spark }, 0.6, 54),
        freed({ low: 18, sway: -4, lean: 0.1, nod: -0.25, arms: guard, jaws: 1, ruff: 0.7 }),
        freed({ low: 14, lean: 0.3, nod: 0.3, arms: guard, jaws: 0.5, ruff: 0.4 }),
        freed({ low: 6, lean: 0.15, arms: ready }),
      ],
      { stays: true, ticks: [4, 5, 6, 5, 4] },
    ),
    // Over the heart, with both blades in it. The first time she only had her jaws: now she jumps on it.
    gnaw: film(
      [
        freed({ low: 14, lean: 0.5, arms: guard, jaws: 0.4 }),
        freed({ low: 2, lean: -0.2, up: 4, arms: high, jaws: 0.8, ruff: 0.7, lit: 0.8 }),
        ...[0, -2, 0].map((shift) =>
          freed({ low: -4, shift, lean: -0.42, nod: -0.3, up: 7, arms: cocked, jaws: 1, ruff: 1, eyes: spark, lit: 1 }),
        ),
        freed({
          low: 12,
          shift: 10,
          sway: 10,
          lean: 1.1,
          nod: -0.2,
          up: 8,
          nailed: [
            [48, -8],
            [62, -26],
          ],
          jaws: 1,
          ruff: 1,
          eyes: spark,
          lit: 1,
        }),
        freed({
          low: 14,
          shift: 10,
          sway: 10,
          lean: 1.18,
          up: 6,
          nailed: [
            [48, -8],
            [62, -26],
          ],
          jaws: 0,
          lit: 1,
        }),
        freed({ low: 12, shift: 3, lean: 0.4, arms: guard }),
        freed({ low: 4, lean: 0.15, arms: ready }),
      ],
      { ticks: [4, 5, 5, 5, 5, 2, 3, 4, 3], impact: 5 },
    ),
  } satisfies Record<string, ClipDrawing>;
}
