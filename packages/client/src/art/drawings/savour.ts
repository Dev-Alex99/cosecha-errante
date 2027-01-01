import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Ramp } from '../palette.ts';
import { around, burst, film, flame, star, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { tossed } from '../tossed.ts';

// What the beast eats with seasoning: a trail of its colour on its way up and, when the mouth shuts on it, all of it
// comes out around its head. With a chilli, fire; with a pumpkin, gold and green that go up.

const SIZE = { width: 224, height: 172 };
/** Where it is given from, and the mouth, as far away as what is thrown gets. */
const [X, Y] = [20, 88];
const MOUTH = { x: X + 126, y: Y + 12 };
const { corn: GRAIN, leaf: LEAF, chili: HOT, fire: FIRE, pumpkin: PULP } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Taste {
  /** Of the pinches that go with it and of what comes out, from the first to the last. */
  ramps: readonly Ramp[];
  /** What goes up from its mouth. */
  rises: (on: Sketch, x: number, y: number, t: number, i: number) => void;
}
const TASTES = {
  chili: {
    ramps: [HOT.slice(2), FIRE.slice(1)],
    rises: (on, x, y, t, i) => void flame(on, x, y, 17 * (1 - t * 0.7), t * 2 + i * 0.3),
  },
  pumpkin: {
    ramps: [PULP.slice(2), LEAF.slice(2)],
    rises: (on, x, y, t, i) =>
      void star(
        on.ball(x, y, 3.4 - t * 2, 3.4 - t * 2, i % 2 ? LEAF.slice(2) : GRAIN.slice(1)),
        x,
        y,
        t < 0.6 ? 4 : 2,
        SIGNS.spark,
      ),
  },
} as const satisfies Record<string, Taste>;

/** Behind the fruit, which goes up and comes down. */
const toss = ({ ramps }: Taste, t: number): Pose => ({
  glow: Array.from({ length: 9 }, (_, i) => i).reduce((glow, i) => {
    const at = t - i * 0.05;
    if (at < 0) return glow;
    const way = tossed(at),
      x = X + way.x,
      y = Y + way.y + wave(i * 0.27 + t) * 6,
      size = 3 - i * 0.24;
    glow.ball(x, y, size, size, ramps[i % 2]);
    return i % 3 ? glow : star(glow, x, y, 3, SIGNS.spark);
  }, blank()),
});

function bite({ ramps, rises }: Taste, t: number, shine: number): Pose {
  const body = burst(blank(), MOUTH.x, MOUTH.y - 8, t, {
    angles: around(16, 0.03),
    reach: 58,
    rise: 16,
    fall: 16,
    size: 4.4,
    ramp: ramps[0],
  });
  const glow = burst(blank(), MOUTH.x, MOUTH.y - 10, t, {
    angles: around(11, 0.07),
    reach: 40,
    rise: 20,
    size: 3,
    ramp: ramps[1],
  });
  for (const [i, [dx, high]] of [
    [-34, 44],
    [-14, 62],
    [8, 70],
    [30, 54],
    [48, 38],
  ].entries())
    if (t < 0.85) rises(glow, MOUTH.x + dx * (0.5 + t * 0.6), MOUTH.y - 14 - high * t, t, i);
  return { body, glow: star(glow, MOUTH.x, MOUTH.y - 10, shine, SIGNS.flash, shine >> 2) };
}

const BITE = [
  [0.08, 20],
  [0.22, 14],
  [0.38, 8],
  [0.54, 4],
  [0.7, 0],
  [0.84, 0],
  [0.95, 0],
] as const;
/** Until the mouth shuts there is what the beast takes to do it: `SWALLOWS`. `way`: what is seen meanwhile, and its ticks. */
const eaten = (taste: Taste, way: readonly Pose[], ticks: readonly number[]): ReturnType<typeof film> =>
  film([...way, ...BITE.map(([t, shine]) => bite(taste, t, shine))], { ticks: [...ticks, 2, 2, 3, 3, 3, 3, 3] });
const given = (taste: Taste): ReturnType<typeof film> =>
  eaten(
    taste,
    [0.12, 0.36, 0.62, 0.88].map((t) => toss(taste, t)),
    [3, 3, 3, 4],
  );
/** From afar it does not come from there: nothing is seen until it is in the mouth. */
const thrown = (taste: Taste): ReturnType<typeof film> => eaten(taste, [{ body: blank(), glow: blank() }], [13]);

export default {
  pack: 'crafts',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    chili: given(TASTES.chili),
    pumpkin: given(TASTES.pumpkin),
    chiliThrown: thrown(TASTES.chili),
    pumpkinThrown: thrown(TASTES.pumpkin),
  },
} satisfies EntityDrawing;
