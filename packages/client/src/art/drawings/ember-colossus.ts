import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { INK, SIGNS } from '../palette.ts';
import { blaze, buried, film, risen, sparks, struckDown, whole, type Pose } from '../parts.ts';
import { FEET, SIZE, colossus, shatter, type Slag } from '../slag.ts';
import { Sketch } from '../sketch.ts';

// The Rescoldo, with its crust, with its cracks full of lava and with its heart in the open. Until the second part of
// issue #162 draws it for good.

const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
const WHITE = SIGNS.spark;
/** How it is in each phase. */
const COLD: Slag = {},
  FLOWS: Slag = { heat: 0.42, jaw: 0.3 },
  BARE: Slag = { heat: 0.42, open: 0.8, jaw: 0.4 };

/** What it does in all of them: its steps, the blow of its hammer and the one of its head. */
const doing = (look: Slag): Record<'walk' | 'raise' | 'gape', ClipDrawing> => {
  const rests = colossus(look),
    leans = colossus({ ...look, up: 2, lean: 0.4 });
  return {
    walk: film([rests, leans], { ticks: 9, loop: true }),
    raise: film(
      [
        leans,
        colossus({ ...look, arm: 0.6, up: 1, jaw: 0.5 }),
        colossus({ ...look, arm: 1, up: 3, lean: -0.3, jaw: 0.9, eyes: WHITE }),
        colossus({ ...look, arm: 1, strike: 1, up: -6, lean: 0.8, jaw: 0.6, eyes: WHITE }),
        rests,
      ],
      { ticks: [4, 7, 19, 14, 8], impact: 3 },
    ),
    gape: film(
      [
        leans,
        colossus({ ...look, up: 3, lean: -0.8, jaw: 1, eyes: WHITE }),
        colossus({ ...look, up: -8, lean: 1.6, jaw: 0.7, eyes: WHITE }),
        rests,
      ],
      { ticks: [5, 25, 12, 8], impact: 2 },
    ),
  };
};
/** On its way out of the ground, that many pixels under its place. */
const rising = (under: number, how: Slag): Pose => risen(colossus(how), under, FEET.y + 2, blank);
/** Falls apart and into the ground. */
const falls = (under: number, t: number): Pose => {
  const { body } = whole(shatter(colossus({ ...BARE, open: 1, lean: 0.6, eyes: INK }), t));
  return { body: buried(blank().add(body!, 0, under), FEET.y + 2) };
};

export default {
  pack: 'ember',
  provisional: true,
  size: SIZE,
  feet: FEET,
  outline: INK,
  clips: {
    ...doing(COLD),
    climb: film(
      [
        rising(76, { lean: -0.5 }),
        rising(52, { lean: 0.4 }),
        rising(26, { lean: -0.3, jaw: 0.5 }),
        colossus({ arm: 1, jaw: 1, up: 3, eyes: WHITE }),
        colossus(),
      ],
      { stays: true, ticks: [24, 20, 18, 25, 12] },
    ),
    glow: film(
      [
        colossus({ heat: 1, jaw: 0.8, lean: -0.5, up: 1, eyes: WHITE }),
        colossus({ heat: 1, jaw: 0.4, lean: -0.3, eyes: WHITE }),
      ],
      { ticks: 7, loop: true },
    ),
    crack: film(
      [0.2, 0.6].map((t) => shatter(colossus({ heat: 0.3, lean: -1, jaw: 1, eyes: WHITE }), t, 18)).concat(colossus()),
      { stays: true, ticks: [7, 12, 23] },
    ),
    shed: film(
      [
        shatter(colossus({ ...FLOWS, lean: -1, jaw: 1, eyes: WHITE }), 0.3),
        shatter(colossus({ ...FLOWS, lean: -0.6, jaw: 1, eyes: WHITE }), 0.8),
        colossus({ ...FLOWS, arm: 1, jaw: 1, up: 3, eyes: WHITE }),
      ],
      { stays: true, ticks: [10, 14, 36] },
    ),
    ...named('flow', doing(FLOWS)),
    open: film(
      [
        shatter(colossus({ ...BARE, open: 0.4, lean: -1, jaw: 1, eyes: WHITE }), 0.3),
        shatter(colossus({ ...BARE, open: 1, lean: -0.6, jaw: 1, eyes: WHITE }), 0.8),
        colossus({ ...BARE, open: 1, arm: 1, jaw: 1, up: 3, eyes: WHITE }),
      ],
      { stays: true, ticks: [10, 14, 36] },
    ),
    ...named('bare', doing(BARE)),
    hurt: film(sparks(blank, FEET.x + 8, FEET.y - 48, 20), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], FEET, [
        [-30, 50, 22],
        [-4, 66, 26],
        [20, 50, 20],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [struckDown(colossus({ ...BARE, open: 1, lean: -1, jaw: 1 })), falls(4, 0.3), falls(30, 0.7), falls(76, 1)],
      { stays: true, ticks: [6, 14, 12, 12] },
    ),
  },
} satisfies EntityDrawing;

function named<N extends string>(way: N, clips: ReturnType<typeof doing>) {
  return { [way]: clips.walk, [`${way}Raise`]: clips.raise, [`${way}Gape`]: clips.gape } as Record<
    N | `${N}Raise` | `${N}Gape`,
    ClipDrawing
  >;
}
