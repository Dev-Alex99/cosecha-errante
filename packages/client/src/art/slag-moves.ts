import type { ClipDrawing } from './drawing.ts';
import { SIGNS } from './palette.ts';
import { film, type Halves } from './parts.ts';
import { colossus, type Slag } from './slag.ts';
import { shatter, swipe } from './slag-ending.ts';

// What the colossus of slag does with its crust and also without it: its steps, its hammer, its bite and its roar.

export const WHITE = SIGNS.spark;
/** Its smoke and what beats in its cracks, that many sixths further on. */
export const at = (sixths: number): Slag => ({ smoke: sixths / 6, flow: (sixths % 3) / 3 });
/** Its heart, with each step of a clip a bit bigger or smaller. */
export const beats = (look: Slag, i: number): Slag => (look.open ? { open: look.open + (i % 2 ? 0.14 : 0) } : {});

const STEP = 6;
/** Two steps: six frames, and its weight falls twice. */
export const walks = (look: Slag): ClipDrawing =>
  film(
    Array.from({ length: 6 }, (_, i) => colossus({ ...look, ...at(i), ...beats(look, i >> 1), step: i / 6 })),
    { ticks: STEP, loop: true },
  );

/** With nowhere to go: its weight on its fist, and its smoke. How it breathes is in its card (`vigour`, in ember-later.ts). */
export const rests = (look: Slag): ClipDrawing =>
  film(
    [0, 1, 2, 3].map((i) => colossus({ ...look, ...at(i), smoke: i / 4, ...beats(look, i) })),
    { ticks: 9, loop: true },
  );

/** The hammer goes up over its head, stays there long enough to be seen, and falls. */
export const hammers = (look: Slag): ClipDrawing => {
  const high: Slag = { ...look, arm: 1, up: 3, lean: -0.3, jaw: 0.9, eyes: WHITE };
  const down: Slag = { ...look, arm: 1, strike: 1, up: -6, lean: 0.8, jaw: 0.6, eyes: WHITE };
  return film(
    [
      colossus({ ...look, ...at(0), arm: 0.25, up: -3, lean: 0.3 }),
      colossus({ ...look, ...at(1), arm: 0.7, up: 1, jaw: 0.5, eyes: WHITE }),
      colossus({ ...high, ...at(2), ...beats(look, 1) }),
      colossus({ ...high, ...at(3) }),
      colossus({ ...high, ...at(4), ...beats(look, 1) }),
      swipe(colossus({ ...down, ...at(4) })),
      colossus({ ...down, ...at(5) }),
      colossus({ ...look, ...at(0), arm: 0.4, up: -2, lean: 0.4 }),
    ],
    { ticks: [4, 4, 8, 7, 7, 3, 15, 12], impact: 5 },
  );
};

/** All of it falls ahead, with its mouth open. */
export const bites = (look: Slag): ClipDrawing => {
  const back: Slag = { ...look, up: 3, lean: -0.8, jaw: 1, claw: 0.4, eyes: WHITE };
  const ahead: Slag = { ...look, up: -8, lean: 1.6, jaw: 0.7, claw: 0.7, eyes: WHITE };
  return film(
    [
      colossus({ ...look, ...at(0), up: 1, lean: -0.3, claw: 0.2 }),
      colossus({ ...back, ...at(1), ...beats(look, 1) }),
      colossus({ ...back, ...at(2) }),
      colossus({ ...ahead, ...at(3), ...beats(look, 1) }),
      colossus({ ...look, ...at(4), up: -3, lean: 0.6, jaw: 0.3 }),
    ],
    { ticks: [5, 13, 12, 12, 12], impact: 3 },
  );
};

/** It has lost something: thrown back by it, and then it roars. */
export const breaks = (look: Slag, count: number): Halves[] => [
  shatter(colossus({ ...look, ...at(0), lean: -1, jaw: 1, eyes: WHITE }), 0.15, count),
  shatter(colossus({ ...look, ...at(1), lean: -1, jaw: 1, eyes: WHITE }), 0.45, count),
  shatter(colossus({ ...look, ...at(2), lean: -0.6, jaw: 1, eyes: WHITE }), 0.8, count),
];
export const roars = (look: Slag): Halves[] =>
  [0, 1, 2, 3].map((i) =>
    colossus({ ...look, ...at(i), smoke: i / 4, claw: 1, jaw: 1, up: 3, lean: -0.5, vent: 1, eyes: WHITE }),
  );
export const ROARS = Array.from({ length: 12 }, () => 4);
export const thrice = <T>(list: readonly T[]): T[] => [...list, ...list, ...list];
