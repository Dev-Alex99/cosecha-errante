import type { EntityDrawing } from '../drawing.ts';
import { film } from '../parts.ts';
import { FEET, SIZE, stag, type Stag } from '../stag.ts';
import { flurry } from '../stag-snow.ts';
import { WHITE, again, falls, shatters, turns } from '../stag-moves.ts';

// The White Hunger while it is a blizzard: when it comes, and once the wind has taken it. Snow that turns, and its eyes and its
// antlers when they come out of it.

/** Its head thrown back: it calls the winter. */
const CALLS: Stag = { looks: 0.14, head: [-9, -14], jaw: 1, lit: 1, eyes: WHITE };
/** What comes out of the snow has its light out already. */
const COMES: Stag = { lit: 1, eyes: WHITE, gold: 0.5 };
/** Found: nothing of it is snow any more, and it cannot get up. */
const FOUND: Stag = { wind: 0, mane: 0.6, gold: 1, kneels: 0.6, lit: 0.05 };

export default {
  pack: 'blizzard',
  size: SIZE,
  feet: FEET,
  clips: {
    // The first one: until the rest arrive, its shape is seen in their place.
    stalk: film(
      turns(6, (turn) => flurry(turn)),
      { ticks: 3, loop: true },
    ),
    // A whirl comes over the edge, its eyes open in it and its antlers come out; then all of it, and it calls.
    climb: film(
      [
        flurry(0, 0.4),
        flurry(1 / 6, 0.7),
        flurry(2 / 6),
        flurry(3 / 6),
        flurry(4 / 6),
        ...[0.86, 0.74, 0.6, 0.42, 0.2].map((gone, i) => stag({ gone, turn: 0.7 + i * 0.2, lit: 1, up: -4 + i })),
        ...again(
          turns(4, (turn) => stag({ ...CALLS, rears: 0.16, turn, exhales: 0.8 })),
          2,
        ),
        stag({ turn: 0.2, head: [-3, -4], looks: 0.04 }),
      ],
      { stays: true, ticks: [6, 6, 4, 4, 5, 8, 7, 6, 5, 5, ...again([4.5], 8), 7] },
    ),
    // It howls, and the wind takes it from its hooves to its antlers.
    scatter: film(
      [
        shatters(stag({ rears: 0.3, jaw: 1, looks: 0.12, head: [-8, -12], lit: 1, eyes: WHITE }), 0.2),
        ...[0.14, 0.3, 0.44, 0.58, 0.72, 0.86].map((gone, i) =>
          stag({ gone, rears: 0.3, jaw: 1, looks: 0.12, head: [-8, -12], lit: 1, eyes: WHITE, turn: (i * 0.3) % 1 }),
        ),
        flurry(0),
        flurry(2 / 6),
      ],
      { stays: true, ticks: [5, 7, 7, 7, 7, 7, 7, 6, 7] },
    ),
    // It comes out up to its waist to howl, and the storm grows.
    gust: film(
      turns(5, (turn) =>
        stag({ ...COMES, gone: 0.46, rears: 0.7, jaw: 1, looks: 0.13, head: [-8, -12], turn, exhales: 1 }),
      ),
      { ticks: 5, loop: true },
    ),
    loom: film(
      [
        stag({ ...COMES, gone: 0.84, turn: 0.1 }),
        stag({ ...COMES, gone: 0.66, rears: 0.5, turn: 0.3 }),
        ...[0.5, 0.7, 0.9].map((turn) => stag({ ...COMES, gone: 0.5, rears: 1, jaw: 0.9, looks: 0.04, turn })),
        falls(stag({ ...COMES, gone: 0.22, lean: 1.3, up: -6, head: [8, 16], jaw: 0.7, wind: -1 })),
        stag({ ...COMES, gone: 0.26, lean: 1.3, up: -6, head: [8, 16], jaw: 0.5, wind: -1, turn: 0.3 }),
        stag({ ...COMES, gone: 0.5, lean: 0.4, turn: 0.6 }),
      ],
      { ticks: [5, 6, 8, 7, 7, 3, 10, 11], impact: 5 },
    ),
    lurk: film(
      [
        stag({ ...COMES, gone: 0.84, turn: 0.1 }),
        stag({ ...COMES, gone: 0.62, lean: -0.6, head: [-8, -4], jaw: 0.6, turn: 0.3 }),
        ...[0.5, 0.7, 0.9].map((turn) =>
          stag({ ...COMES, gone: 0.5, lean: -1.2, head: [-15, -8], looks: 0.03, jaw: 1, turn }),
        ),
        stag({ ...COMES, gone: 0.3, lean: 1.8, up: -3, head: [15, 12], jaw: 1, wind: -1 }),
        stag({ ...COMES, gone: 0.34, lean: 1.8, up: -3, head: [15, 12], jaw: 0.05, wind: -1, turn: 0.3 }),
        stag({ ...COMES, gone: 0.55, turn: 0.6 }),
      ],
      { ticks: [5, 6, 8, 7, 7, 4, 9, 11], impact: 5 },
    ),
    // The snow falls off it all at once.
    bared: film(
      [
        shatters(stag({ ...FOUND, kneels: 0.1, lean: -1.2, jaw: 1, looks: 0.1, head: [-10, -8], wind: -1 }), 0.15, 30),
        shatters(stag({ ...FOUND, kneels: 0.4, lean: -0.6, jaw: 1, head: [-6, 6], turn: 0.3 }), 0.6, 30),
        ...again(
          turns(4, (turn, i) =>
            stag({
              ...FOUND,
              turn,
              gold: i % 2 ? 1 : 0.86,
              // It tries to get up, and falls again.
              kneels: [0.7, 0.55, 0.34, 0.52][i],
              jaw: [0.2, 0.7, 1, 0.5][i],
              head: [
                [-6, 29],
                [-7, 22],
                [-9, 12],
                [-7, 21],
              ][i] as [number, number],
              looks: [-0.05, 0, 0.06, 0][i],
            }),
          ),
          4,
        ),
        stag({ kneels: 0.2, gold: 0.6, wind: -0.3, head: [-3, 10], eyes: WHITE, turn: 0.4 }),
      ],
      { stays: true, ticks: [5, 7, ...again([5], 16), 10] },
    ),
    fade: film(
      [0.25, 0.5, 0.78].map((gone, i) => stag({ gone, gold: 0.4, turn: 0.4 + i * 0.25 })),
      { stays: true, ticks: 7 },
    ),
  },
} satisfies EntityDrawing;
