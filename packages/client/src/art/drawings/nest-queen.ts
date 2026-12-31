import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { blaze, cycle, film, sparks, wave, type Pose } from '../parts.ts';
import { ARMS, between } from '../queen/bust.ts';
import { ENDING } from '../queen/ending.ts';
import { DIP, FULL, HIT, LOW, STAGE, blank, clods, queen, sunk, type Queenly } from '../queen/queen.ts';

// The Queen of the nest, who wears it. She looks to the right.

const { folded, ready, high, cocked, limp, guard } = ARMS;
const { spark } = SIGNS;
const { leaf: LEAF } = RAMPS;
const { x: X, y: Y } = STAGE.feet;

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
const leaves = (pose: Pose, t: number): Pose => {
  const glow = pose.glow!;
  for (const [i, [dx, dy]] of (
    [
      [-0.9, -1],
      [-0.3, -1.4],
      [0.5, -1.2],
      [1, -0.6],
      [-1.2, -0.3],
    ] as const
  ).entries())
    glow.rect(X + 4 + dx * (8 + t * 20), Y - 26 + dy * (6 + t * 16) + t * t * 22, 3 - (i % 2), 2, LEAF[2 + (i % 3)]);
  return pose;
};
/** Her jaws open over it, shut, and pull until something gives. */
const bites = [0, 1, 2, 3, 4].flatMap((i) => [
  queen({ ...held, sway: 1, lean: 0.85 + (i % 2) * 0.08, nod: 0.15, jaws: 1 }),
  queen({ ...held, sway: 6, flat: 0.1, lean: 1.12 + (i % 2) * 0.06, nod: 0.25, jaws: 0.1 }),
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

/** Something bright goes by so fast that it leaves its way behind. */
function swipe(pose: Required<Pose>, sides: readonly number[]): Required<Pose> {
  for (const side of sides)
    for (const [r, color] of [
      [3.4, RAMPS.linen[3]],
      [1.6, SIGNS.flash],
    ] as const)
      pose.glow.tube(
        [
          [X + side * 34, Y - 96],
          [X + side * 74, Y - 58],
          [X + side * 47, Y + 2],
        ],
        [0.2, r, 0.6],
        [color],
      );
  return pose;
}

export default {
  pack: 'boss',
  size: { width: STAGE.width, height: STAGE.height },
  feet: STAGE.feet,
  outline: INK,
  clips: {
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
        queen({ ...FULL, up: 4, lean: -0.3, nod: -0.25, arms: high, jaws: 1, ruff: 1, eyes: spark }),
        queen({ ...FULL, up: 4, lean: -0.3, nod: -0.25, arms: cocked, jaws: 1, ruff: 1, eyes: spark }),
        queen({ arms: between(folded, ready, 0.6), ruff: 0.4 }),
      ],
      { ticks: [3, 8, 9, 8, 7, 14, 6, 5, 4, 5, 4, 8, 10, 8] },
    ),
    dive: film(
      [
        queen({ lean: -0.55, nod: -0.3, ...HIT, arms: cocked, jaws: 1, ruff: 1, eyes: spark }),
        queen({
          ...LOW,
          lean: 0.5,
          nailed: [
            [-50, 4],
            [52, 4],
          ],
          jaws: 0.6,
        }),
        out.gown,
        out.chest,
        out.looks,
        out.crown,
        out.both,
        out.first,
        { body: blank() },
      ],
      { ticks: [6, 6, 4, 3, 4, 3, 3, 4, 3] },
    ),
    eat: film(
      [
        queen({ shift: -10, lean: -0.15, arms: ready, jaws: 0.5, looks: 'open' }),
        queen({ shift: EATS, lean: -0.3, up: 2, arms: high, jaws: 0.9, ruff: 0.6 }),
        queen({ ...held, flat: 0.1, sway: 6, lean: 0.8, jaws: 1, ruff: 0.6 }),
        ...bites,
      ],
      { ticks: [4, 5, 3, ...[0, 1, 2, 3, 4].flatMap(() => [4, 3, 5])] },
    ),
    swallow: film(
      [
        queen({ shift: EATS, lean: -0.3, nod: -0.75, jaws: 0, arms: guard }),
        queen({ shift: -18, lean: -0.2, nod: -0.4, jaws: 0, arms: folded, fed: 0.25 }),
        queen({ shift: -8, fed: 0.6, arms: folded, up: 1 }),
        queen({ fed: 1, full: 1, up: 3, ruff: 0.8, arms: ready }),
        queen({ fed: 0.6, up: 1 }),
      ],
      { ticks: [4, 4, 4, 5, 4] },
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
      { ticks: [4, 5, 8, 7, 7, 5] },
    ),
    raise: film(
      [
        queen({ ...DIP, lean: 0.28, arms: guard }),
        queen({ lit: 0.35, up: 1, lean: -0.05, arms: between(ready, high, 0.6), jaws: 0.4, ruff: 0.5 }),
        queen({ full: 0.5, lit: 0.7, up: 3, lean: -0.15, arms: high, jaws: 0.7, ruff: 0.8, eyes: spark }),
        queen({ ...FULL, up: 4, lean: -0.3, arms: cocked, jaws: 1, ruff: 1, eyes: spark }),
        queen({ shift: 1, ...FULL, up: 4, lean: -0.3, arms: cocked, jaws: 1, ruff: 1, eyes: spark }),
        queen({ ...FULL, up: 4, lean: -0.3, arms: cocked, jaws: 1, ruff: 1, eyes: spark }),
        queen({ shift: 1, ...FULL, up: 4, lean: -0.3, arms: cocked, jaws: 1, ruff: 1, eyes: spark }),
        queen({ shift: -2, ...FULL, up: 5, lean: -0.42, arms: cocked, jaws: 1, ruff: 1, eyes: spark }),
        swipe(
          queen({
            ...LOW,
            lean: 0.75,
            nod: 0.1,
            jaws: 1,
            ruff: 1,
            eyes: spark,
            nailed: [
              [-54, 4],
              [54, 4],
            ],
          }),
          [-1, 1],
        ),
        queen({
          ...LOW,
          lean: 0.62,
          jaws: 0.7,
          ruff: 0.6,
          nailed: [
            [-54, 4],
            [54, 4],
          ],
        }),
        queen({ ...DIP, lean: 0.3, arms: guard, jaws: 0.4 }),
        queen({ lean: 0.05, arms: between(guard, folded, 0.7) }),
      ],
      { ticks: [3, 4, 5, 6, 3, 3, 3, 3, 2, 3, 4, 3], impact: 8 },
    ),
    gnaw: film(
      [
        queen({ ...DIP, lean: 0.15, arms: folded, jaws: 0.4 }),
        queen({ ...HIT, lean: -0.3, arms: ready, jaws: 0.8, ruff: 0.5 }),
        queen({
          sway: -7,
          swing: 2,
          lean: -0.55,
          nod: -0.2,
          up: 2,
          arms: high,
          jaws: 1,
          ruff: 1,
          eyes: spark,
          lit: 0.5,
        }),
        queen({
          shift: -1,
          sway: -7,
          swing: 2,
          lean: -0.6,
          nod: -0.25,
          up: 3,
          arms: high,
          jaws: 1,
          ruff: 1,
          eyes: spark,
          lit: 0.5,
        }),
        queen({
          shift: 8,
          sway: 9,
          swing: -4,
          flat: 0.2,
          lean: 0.95,
          nod: -0.35,
          up: 7,
          jaws: 1,
          eyes: spark,
          nailed: [
            [45, -8],
            [58, -26],
          ],
        }),
        queen({
          shift: 8,
          sway: 9,
          swing: -4,
          flat: 0.2,
          lean: 1,
          nod: -0.2,
          up: 6,
          jaws: 0,
          nailed: [
            [45, -8],
            [58, -26],
          ],
        }),
        queen({ shift: 3, lean: 0.4, jaws: 0.1, arms: guard }),
        queen({ lean: 0.1, arms: folded }),
      ],
      { ticks: [4, 6, 8, 6, 2, 3, 4, 3], impact: 4 },
    ),
    hurt: film(sparks(blank, X, Y - 40, 18), { ticks: 2, outline: false }),
    burn: film(
      blaze([STAGE.width, STAGE.height], STAGE.feet, [
        [-38, 14, 22],
        [-14, 36, 26],
        [18, 26, 24],
        [38, 8, 16],
        [6, 66, 16],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      ENDING.map(([pose]) => pose),
      { ticks: ENDING.map(([, ticks]) => ticks) },
    ),
  },
} satisfies EntityDrawing;
