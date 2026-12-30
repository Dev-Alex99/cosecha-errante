import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { PETALS, blossom, film, wave, type Petals, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What a content beast makes grow: clumps of flowers that open all over its shell, and the leaves that whatever is planted
// lets go. Of the same kinds as the small flowers that are always in the grass.

const SIZE = { width: 40, height: 48 };
const [X, Y] = [20, 38];
const { grass: GRASS, leaf: LEAF } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** Of each flower of a clump: where it stands, how tall it gets and how much later than the first one it opens. */
const CLUMP = [
  [6, -1, 9, 0.24],
  [-6, 1, 6, 0.12],
  [1, 4, 3, 0],
] as const;

/** `open` goes from 0, nothing, to 1. `lean`: pixels that the flowers go to one side. */
function clump(petals: Petals, open: number, lean = 0): Pose {
  const body = blank();
  // Its leaves come out first, and stay low.
  const spread = Math.min(1, open * 2);
  for (const [dx, dy] of [
    [-8, 1],
    [8, 0],
    [-3, 4],
    [4, 4],
  ])
    body.ball(X + dx * spread, Y + dy * spread, 3.2 * spread, 1.7 * spread, [GRASS[0], GRASS[1], GRASS[2]], {
      turn: dx * dy > 0 ? 0.06 : -0.06,
    });
  for (const [dx, dy, tall, late] of CLUMP) {
    const grown = Math.max(0, Math.min(1.25, (open - late) / (1 - 0.24)));
    if (grown <= 0) continue;
    const [x, y] = [X + dx + Math.round(lean * (tall / 8)), Y + dy - Math.round(tall * Math.min(1, grown))];
    body.tube(
      [
        [X + dx + 0.5, Y + dy],
        [x + 0.5, y],
      ],
      [0.6, 0.6],
      [GRASS[0]],
    );
    body.add(blossom(blank(), x, y, grown, petals), 0, 0, { edge: GRASS[0] });
  }
  return { body };
}

/** It opens fast, goes a bit too far and settles. Seen backwards when it shuts. */
const opening = (petals: Petals): ClipDrawing =>
  film(
    [0.2, 0.45, 0.7, 1.15, 1].map((open) => clump(petals, open)),
    { ticks: [3, 3, 3, 4, 3], outline: false },
  );
const swaying = (petals: Petals): ClipDrawing =>
  film(
    [0, 1, 0, -1].map((lean) => clump(petals, 1, lean)),
    { ticks: [26, 14, 22, 14], loop: true, outline: false },
  );

/** Leaves that a plant lets go while it grows faster. They turn on their way up, and get smaller. */
function leaves(t: number): Pose {
  const glow = blank();
  for (const [side, late] of [
    [-1, 0],
    [1, 0.22],
  ]) {
    const age = (t - late) / 0.78;
    if (age < 0 || age > 1) continue;
    const size = 2.9 * (1 - age * 0.45);
    glow.ball(X + side * (7 + wave(age * 0.8) * 2.5), Y - 9 - age * 20, size, size * 0.6, [LEAF[2], LEAF[3], LEAF[4]], {
      turn: side * 0.1 + age * 0.4 * side,
    });
  }
  return { glow: glow.contour(LEAF[0]) };
}

export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    white: opening(PETALS.white),
    whiteSway: swaying(PETALS.white),
    pink: opening(PETALS.pink),
    pinkSway: swaying(PETALS.pink),
    gold: opening(PETALS.gold),
    goldSway: swaying(PETALS.gold),
    /** Over a plant, now and then: most of it there is nothing to see. */
    vigor: film([...[0.05, 0.25, 0.45, 0.65, 0.85, 0.98].map(leaves), { glow: blank() }], {
      ticks: [3, 3, 4, 4, 4, 3, 69],
      loop: true,
      outline: false,
    }),
  },
} satisfies EntityDrawing;
