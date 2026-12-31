import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { film } from '../parts.ts';
import { FEET, SIZE, colossus, type Slag } from '../slag.ts';
import { rakes, swipe } from '../slag-ending.ts';
import { ROARS, WHITE, at, bites, breaks, hammers, rests, roars, thrice, walks } from '../slag-moves.ts';

// The Rescoldo without its crust: with lava in its cracks, and with its heart in the open. Both share their bodies, because
// the heart shines over them.

const FLOWS: Slag = { heat: 0.42, jaw: 0.3 },
  BARE: Slag = { ...FLOWS, open: 0.8 };

/** The fist, nailed; the other hand calls, and its chimneys answer. As long as `stoke` and then `pour`. */
const calls = (look: Slag): ClipDrawing => {
  const nailed: Slag = { ...look, up: -6, lean: 0.6, jaw: 0.5, claw: 0.35, eyes: WHITE };
  const called: Slag = { ...look, up: 3, lean: -0.5, jaw: 1, claw: 1, eyes: WHITE };
  const pours = [0, 1, 2, 3].map((i) => colossus({ ...called, ...at(i), smoke: i / 4, vent: 1 }));
  return film(
    [
      colossus({ ...nailed, ...at(0) }),
      ...[1, 2, 3].map((i) => colossus({ ...nailed, ...at(i), smoke: i / 4, vent: 0.25 })),
      ...Array.from({ length: 4 }, () => pours).flat(),
    ],
    { ticks: [12, 10, 10, 10, ...Array.from({ length: 16 }, () => 4.5)], impact: 4 },
  );
};

export default {
  pack: 'molten',
  size: SIZE,
  feet: FEET,
  outline: INK,
  clips: {
    flow: walks(FLOWS),
    flowRest: rests(FLOWS),
    flowRaise: hammers(FLOWS),
    flowGape: bites(FLOWS),
    stoke: calls(FLOWS),
    open: film([...breaks(BARE, 26), ...thrice(roars({ ...BARE, open: 1 }))], {
      stays: true,
      ticks: [4, 6, 8, ...ROARS],
    }),
    bare: walks(BARE),
    bareRest: rests(BARE),
    bareRaise: hammers(BARE),
    bareGape: bites(BARE),
    // The second of its three blows is of the other hand. As long as `second`, and then what is left of it.
    bareClaw: film(
      [
        colossus({ ...BARE, ...at(0), up: -6, lean: 0.6, jaw: 0.5, claw: 0.35, eyes: WHITE }),
        colossus({ ...BARE, ...at(1), up: -6, lean: 0.6, jaw: 0.5, claw: 0.35, open: 1, eyes: WHITE }),
        rakes(colossus({ ...BARE, ...at(2), up: 3, lean: -0.5, jaw: 1, claw: 1, eyes: WHITE })),
        colossus({ ...BARE, ...at(3), up: 3, lean: -0.5, jaw: 1, claw: 1, eyes: WHITE }),
      ],
      { ticks: [11, 10, 4, 12], impact: 2 },
    ),
    // The third blow lands, and it is left without breath for as long as `spent`: this is when to hit it.
    spent: film(
      [
        swipe(colossus({ ...BARE, ...at(4), arm: 1, strike: 1, up: -6, lean: 0.8, jaw: 0.6, eyes: WHITE })),
        colossus({ ...BARE, ...at(5), arm: 1, strike: 1, up: -6, lean: 0.8, jaw: 0.6, eyes: WHITE }),
        ...[0, 1, 2, 3, 4, 5].map((i) =>
          colossus({ ...BARE, ...at(i), up: -6, lean: 0.6, jaw: 0.5, claw: 0.35, open: i % 2 ? 1 : 0.8 }),
        ),
      ],
      { stays: true, ticks: [3, 12, 7, 7, 7, 7, 8, 9] },
    ),
    // It blows on its own heart.
    kindle: film(
      [0, 1, 2, 3, 0, 1, 2, 3].map((i, n) =>
        colossus({
          ...FLOWS,
          ...at(i),
          smoke: i / 4,
          claw: 1,
          jaw: 1,
          up: 3,
          lean: -0.5,
          open: 0.7 + (n >> 1) * 0.14,
          vent: 1,
          eyes: WHITE,
        }),
      ),
      { stays: true, ticks: [4, 4, 4, 4, 5, 5, 5, 5] },
    ),
  },
} satisfies EntityDrawing;
