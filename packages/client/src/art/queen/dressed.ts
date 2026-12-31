import type { ClipDrawing } from '../drawing.ts';
import { RAMPS, SIGNS } from '../palette.ts';
import { blaze, cycle, film, sparks, wave, type Halves } from '../parts.ts';
import { ARMS, between } from './bust.ts';
import { broken } from './ending.ts';
import { DIP, FULL, HIT, LOW, type Queenly, type Tailored } from './queen.ts';

// What a Queen does while she wears her gown. She looks to the right.

const { folded, ready, high, cocked, limp, guard } = ARMS;
const { spark } = SIGNS;
const { leaf: LEAF } = RAMPS;

/** Where she burns: from the middle of her feet, and how tall each one is. */
const FLAMES = [
  [-38, 14, 22],
  [-14, 36, 26],
  [18, 26, 24],
  [38, 8, 16],
  [6, 66, 16],
] as const;

export function dressedClips(tailored: Tailored) {
  const { stage, size, blank, queen, clods, hole, sunk } = tailored;
  const { width, height, feet } = stage,
    { x: X, y: Y } = feet;

  /** Two steps in each turn: her weight falls when a foot does, and what hangs gets there later. */
  const walking = cycle(8, (turn) => {
    const fall = Math.max(0, Math.cos((turn * 2 - 0.1) * Math.PI * 2));
    return queen({
      step: turn,
      flat: 0.03 + fall * 0.16,
      sway: wave(turn) * 2.4,
      swing: wave(turn - 0.17) * -3.4,
      lean: 0.1 + fall * 0.08,
      nod: -fall * 0.07,
      arms: between(folded, ready, 0.12 + 0.2 * Math.max(0, wave(turn * 2 - 0.3))),
    });
  });

  const breathing: Queenly[] = [{}, { up: 1.2 }, { up: 2.2, jaws: 0.35 }, { up: 1.2, looks: 'shut' }];

  /** Over the plant, which is at her feet and in front of her: she stands behind it, with a blade at each side. */
  const EATS = -27;
  const held: Queenly = {
    shift: EATS,
    nailed: [
      [47, 5],
      [15, 7],
    ],
  };
  const leaves = (pose: Halves, t: number): Halves => {
    const glow = pose.glow!;
    for (const [i, [dx, dy]] of (
      [
        [-0.9, -1],
        [-0.3, -1.4],
        [0.5, -1.2],
        [1, -0.6],
        [-1.2, -0.3],
      ] as const
    ).entries()) {
      const at = [4 + dx * (8 + t * 20), -26 + dy * (6 + t * 16) + t * t * 22] as const;
      glow.rect(X + at[0] * size, Y + at[1] * size, 3 - (i % 2), 2, LEAF[2 + (i % 3)]);
    }
    return pose;
  };
  /** Her jaws open over it, shut, and pull until something gives. */
  const bites = [0, 1, 2, 3, 4].flatMap(() => [
    queen({ ...held, sway: 1, lean: 0.85, nod: 0.15, jaws: 1 }),
    queen({ ...held, sway: 6, flat: 0.1, lean: 1.15, nod: 0.25, jaws: 0.1 }),
    leaves(queen({ ...held, sway: 1, lean: 0.62, nod: 0.05, jaws: 0, ruff: 0.4 }), 0.5),
  ]);

  /** Over the edge, first one blade, then the other. Then somebody looks. */
  const grip: Queenly = {
    nailed: [
      [-41, 6],
      [44, 6],
    ],
  };

  /** How she comes out of the ground, and in the opposite order, how she goes. */
  const out = {
    first: sunk(130, 0.35, { nailed: [null, [17, 5]] }),
    both: sunk(118, 0.6, grip),
    crown: sunk(92, 0.75, grip),
    shut: sunk(72, 0.85, { ...grip, eyes: null }),
    looks: sunk(72, 0.85, grip),
    chest: sunk(46, 0.95, { ...grip, jaws: 0.7, lean: 0.12, looks: 'shut' }),
    gown: sunk(24, 1, { ...grip, jaws: 0.9, lean: 0.2, swing: 3, looks: 'shut' }),
  };

  /** All that she is, before a blow and to be heard. */
  const screams: Queenly = { ...FULL, up: 4, lean: -0.3, jaws: 1, ruff: 1, eyes: spark };
  /** Both blades in the ground, as far as she gets. */
  const strikes: Queenly = {
    ...LOW,
    nailed: [
      [-54, 4],
      [54, 4],
    ],
  };
  /** Her jaws go for the heart, and shut on it. */
  const lunges: Queenly = {
    shift: 8,
    sway: 9,
    swing: -4,
    flat: 0.2,
    nailed: [
      [45, -8],
      [58, -26],
    ],
  };

  /** Before that she holds it with both blades, down: with them up in the air it would be her other blow. */
  const grabs: Queenly = { nailed: lunges.nailed };

  /** Something bright goes by so fast that it leaves its way behind. */
  function swipe(pose: Required<Halves>, sides: readonly number[]): Required<Halves> {
    for (const side of sides)
      for (const [r, color] of [
        [3.4, RAMPS.linen[3]],
        [1.6, SIGNS.flash],
      ] as const)
        pose.glow.tube(
          [
            [X + side * 34 * size, Y - 96 * size],
            [X + side * 74 * size, Y - 58 * size],
            [X + side * 47 * size, Y + 2 * size],
          ],
          [0.2, r * size, 0.6],
          [color],
        );
    return pose;
  }

  return {
    rest: film(breathing.map(queen), { ticks: [13, 6, 13, 6], loop: true }),
    walk: film(walking, { ticks: 4, loop: true }),
    climb: film(
      [
        { body: blank() },
        { ...out.first, glow: clods(blank(), 0.25, 34) },
        out.both,
        out.crown,
        out.shut,
        out.looks,
        out.chest,
        out.gown,
        queen({ over: 10, arms: ready, jaws: 0.8, looks: 'shut' }),
        queen({ ...LOW, lean: 0.5, arms: guard, jaws: 0.4 }),
        queen({ ...DIP, lean: -0.1, nod: 0.2, arms: ready, jaws: 0.4 }),
        queen({ ...screams, arms: high }),
        queen({ ...screams, arms: cocked }),
        queen({ arms: between(folded, ready, 0.6), ruff: 0.4 }),
      ],
      { stays: true, ticks: [3, 8, 9, 8, 7, 14, 6, 5, 4, 5, 4, 8, 10, 8] },
    ),
    // Where she is about to come up: she knocks from below three times, each one harder, for as long as she is down.
    back: film(
      [
        ...[0.12, 0.2, 0.3].flatMap((open, i) =>
          [0.16, 0.5, 0.85].map((t) => ({ ground: hole(open), body: clods(blank(), t, 22 + i * 9, 2.6 + i * 0.5) })),
        ),
        { ground: hole(0.35), body: blank() },
      ],
      { ticks: [...[0, 1, 2].flatMap(() => [2, 4, 5]), 6] },
    ),
    dive: film(
      [
        queen({ lean: -0.55, nod: -0.3, ...HIT, arms: cocked, jaws: 1, ruff: 1, eyes: spark }),
        queen({ ...strikes, lean: 0.62, jaws: 0.7, ruff: 0.6 }),
        out.gown,
        out.chest,
        out.looks,
        out.crown,
        out.both,
        out.first,
        { body: blank() },
      ],
      { stays: true, ticks: [6, 6, 4, 3, 4, 3, 3, 4, 3] },
    ),
    eat: film(
      [
        queen({ shift: -10, lean: -0.15, arms: ready, jaws: 0.5, looks: 'open' }),
        queen({ shift: EATS, lean: -0.3, up: 2, arms: high, jaws: 0.9, ruff: 0.6 }),
        queen({ ...held, flat: 0.1, sway: 6, lean: 0.8, jaws: 1, ruff: 0.6 }),
        ...bites,
      ],
      { stays: true, ticks: [4, 5, 3, ...[0, 1, 2, 3, 4].flatMap(() => [4, 3, 5])] },
    ),
    swallow: film(
      [
        queen({ shift: EATS, lean: -0.3, nod: -0.75, jaws: 0, arms: guard }),
        queen({ shift: -18, lean: -0.2, nod: -0.4, jaws: 0, arms: folded, fed: 0.25 }),
        queen({ shift: -8, fed: 0.6, arms: folded, up: 1 }),
        queen({ fed: 1, full: 1, up: 3, ruff: 0.8, arms: ready }),
        queen({ fed: 0.6, up: 1 }),
      ],
      { stays: true, ticks: [4, 4, 4, 5, 4] },
    ),
    reel: film(
      [
        leaves(queen({ shift: EATS - 3, ...HIT, lean: -0.75, nod: -0.5, arms: high, jaws: 1, eyes: null }), 0.3),
        leaves(queen({ shift: -20, ...HIT, lean: -0.6, nod: -0.2, arms: limp, jaws: 0.8, eyes: null }), 0.8),
        queen({ shift: -12, sway: 5, swing: -3, flat: 0.5, lean: 0.6, nod: 0.5, arms: limp, jaws: 0.5, eyes: null }),
        queen({ shift: -8, ...DIP, lean: 0.2, nod: 0.45, arms: limp, jaws: 0.5, eyes: null }),
        queen({ shift: -5, sway: 5, swing: -3, flat: 0.5, lean: 0.4, nod: 0.4, arms: limp, jaws: 0.4, eyes: null }),
        queen({ lean: 0.1, arms: between(limp, folded, 0.6) }),
      ],
      { stays: true, ticks: [4, 5, 8, 7, 7, 5] },
    ),
    raise: film(
      [
        queen({ ...DIP, lean: 0.28, arms: guard }),
        queen({ lit: 0.35, up: 1, lean: -0.05, arms: between(ready, high, 0.6), jaws: 0.4, ruff: 0.5 }),
        queen({ lit: 0.7, up: 3, lean: -0.15, arms: high, jaws: 0.7, ruff: 0.8, eyes: spark }),
        // Holding it is what makes her tremble.
        ...[0, 1, 0, 1].map((shift) => queen({ ...screams, shift, arms: cocked })),
        queen({ ...screams, shift: -2, up: 5, lean: -0.42, arms: cocked }),
        swipe(queen({ ...strikes, lean: 0.75, nod: 0.1, jaws: 1, ruff: 1, eyes: spark }), [-1, 1]),
        queen({ ...strikes, lean: 0.62, jaws: 0.7, ruff: 0.6 }),
        queen({ ...DIP, lean: 0.3, arms: guard, jaws: 0.4 }),
        queen({ lean: 0.05, arms: between(guard, folded, 0.7) }),
      ],
      { ticks: [3, 4, 5, 6, 3, 3, 3, 3, 2, 3, 4, 3], impact: 8 },
    ),
    gnaw: film(
      [
        queen({ ...DIP, ...grabs, lean: 0.5, jaws: 0.4 }),
        queen({ ...HIT, ...grabs, lean: 0.05, nod: -0.1, up: 2, jaws: 0.8, ruff: 0.5 }),
        ...[0, -2].map((shift) =>
          queen({ ...HIT, ...grabs, shift, lit: 0.5, lean: -0.32, nod: -0.25, up: 6, jaws: 1, ruff: 1, eyes: spark }),
        ),
        queen({ ...lunges, lean: 0.95, nod: -0.35, up: 7, jaws: 1, eyes: spark }),
        queen({ ...lunges, lean: 1, nod: -0.2, up: 6, jaws: 0 }),
        queen({ shift: 3, lean: 0.4, jaws: 0.1, arms: guard }),
        queen({ lean: 0.1, arms: folded }),
      ],
      { ticks: [4, 6, 8, 6, 2, 3, 4, 3], impact: 4 },
    ),
    hurt: film(sparks(blank, X, Math.round(Y - 40 * size), Math.round(18 * size)), { ticks: 2, outline: false }),
    burn: film(
      blaze(
        [width, height],
        feet,
        FLAMES.map(([x, up, tall]) => [x * size, up * size, tall * size] as const),
      ),
      { ticks: 2.5, loop: true, outline: false },
    ),
    // It grows from below until she cannot hold it, and it comes out on the side she looks at.
    lay: film(
      [
        queen({ ...DIP, lean: 0.2, arms: guard }),
        queen({ full: 0.4, lit: 0.4, up: 1, arms: between(guard, ready, 0.5), jaws: 0.3 }),
        queen({ full: 0.8, lit: 0.7, up: 2, lean: -0.12, arms: ready, jaws: 0.5, ruff: 0.5 }),
        ...[0, 1, 0, 1, 0].map((shift, i) =>
          queen({
            ...FULL,
            shift,
            up: 3 + i * 0.4,
            lean: -0.24,
            jaws: 0.8,
            ruff: 0.6 + i * 0.1,
            arms: high,
            eyes: null,
          }),
        ),
        queen({ flat: 0.6, sway: -6, swing: 7, lit: 1, lean: 0.35, jaws: 1, ruff: 1, arms: guard, eyes: null }),
        queen({ ...LOW, swing: 5, lit: 0.6, lean: 0.55, jaws: 0.6, ruff: 0.5, arms: guard }),
        queen({ ...DIP, lean: 0.5, nod: 0.25, jaws: 0.2, arms: between(guard, ready, 0.5) }),
        queen({ lean: 0.3, nod: 0.2, arms: ready }),
      ],
      { stays: true, ticks: [4, 5, 5, 3, 3, 3, 3, 3, 4, 5, 5, 5] },
    ),
    shed: film(broken(tailored), {
      stays: true,
      ticks: [5, 4, 4, 3, 3, 3, 3, 2, 3, 4, 4, 5, 5, 4, 4, 5, 5],
    }),
  } satisfies Record<string, ClipDrawing>;
}
