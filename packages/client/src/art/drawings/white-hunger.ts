import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { SIGNS } from '../palette.ts';
import { blaze, cycle, film, sparks, struckDown } from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { FEET, SIZE, flurry, stag, type Stag } from '../stag.ts';

// The White Hunger: whole, made of the storm, and with nothing left but its hunger. Until the second part of issue #163
// draws it for good.

const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
const WHITE = SIGNS.spark;
/** How it is in each phase: the wind has already taken some of it. */
const WHOLE: Stag = {},
  HUNGRY: Stag = { gone: 0.22, jaw: 0.6, lit: 0.8 };

/** What it does on its feet: its steps, the blow of its hooves, that of its teeth and its breath. */
const doing = (look: Stag): Record<'walk' | 'rear' | 'gape' | 'inhale' | 'choke', ClipDrawing> => {
  const rests = stag(look),
    leans = stag({ ...look, up: 2, breath: 0.12 });
  return {
    walk: film([rests, leans], { ticks: 8, loop: true }),
    rear: film(
      [
        leans,
        stag({ ...look, up: 6, breath: 0.5 }),
        stag({ ...look, up: 12, breath: 0.8, lit: 1, eyes: WHITE }),
        stag({ ...look, up: -7, lit: 1, eyes: WHITE }),
        rests,
      ],
      { ticks: [4, 7, 19, 14, 10], impact: 3 },
    ),
    gape: film(
      [
        stag({ ...look, breath: 0.4, jaw: 0.6 }),
        stag({ ...look, breath: 0.6, jaw: 1, up: 3, eyes: WHITE }),
        stag({ ...look, up: -9, jaw: 0.5, eyes: WHITE }),
        rests,
      ],
      { ticks: [5, 25, 12, 8], impact: 2 },
    ),
    inhale: film(
      [
        stag({ ...look, breath: 0.4 }),
        stag({ ...look, breath: 0.75, jaw: 0.7, lit: 0.7 }),
        stag({ ...look, breath: 1, jaw: 1, lit: 1, eyes: WHITE }),
        stag({ ...look, up: -4, jaw: 1, lit: 0.2, eyes: WHITE }),
      ],
      { ticks: [8, 14, 35, 27], impact: 3 },
    ),
    choke: film([stag({ ...look, up: -6, jaw: 0.9, lit: 0.1 }), stag({ ...look, up: -9, jaw: 0.4, lit: 0.1 })], {
      ticks: 6,
      loop: true,
    }),
  };
};
/** The parts of it that come out of the snow, or go back into it. */
const made = (parts: readonly number[], how: Stag = {}) => parts.map((gone) => stag({ gone, lit: 1, ...how }));

export default {
  pack: 'hunger',
  provisional: true,
  size: SIZE,
  feet: FEET,
  clips: {
    ...doing(WHOLE),
    climb: film([flurry(0), ...made([0.95, 0.7, 0.4]), stag({ breath: 1, jaw: 1, lit: 1, eyes: WHITE }), stag()], {
      stays: true,
      ticks: [16, 16, 16, 14, 26, 11],
      outline: false,
    }),
    crack: film([stag({ breath: 1, jaw: 1, gone: 0.3 }), stag({ breath: 0.7, gone: 0.15 }), stag({ breath: 0.2 })], {
      stays: true,
      ticks: [30, 30, 30],
    }),
    scatter: film([...made([0.2, 0.45, 0.7, 0.95], { breath: 0.8, jaw: 1 }), flurry(0.1)], {
      stays: true,
      ticks: 12,
      outline: false,
    }),
    stalk: film(
      cycle(6, (turn) => flurry(turn)),
      { ticks: 3, loop: true, outline: false },
    ),
    gust: film(
      cycle(6, (turn) => flurry(turn, 2.4)),
      { ticks: 3, loop: true, outline: false },
    ),
    loom: film(
      [
        ...made([0.95, 0.85], { eyes: WHITE }),
        stag({ gone: 0.75, up: 12, breath: 0.8, lit: 1, eyes: WHITE }),
        stag({ gone: 0.3, up: -7, lit: 1, eyes: WHITE }),
        stag({ gone: 0.6 }),
      ],
      { ticks: [5, 6, 22, 14, 10], impact: 3 },
    ),
    lurk: film(
      [
        ...made([0.95, 0.85], { eyes: WHITE }),
        stag({ gone: 0.75, breath: 0.6, jaw: 1, up: 3, eyes: WHITE }),
        stag({ gone: 0.3, up: -9, jaw: 0.5, eyes: WHITE }),
        stag({ gone: 0.6 }),
      ],
      { ticks: [5, 6, 22, 14, 10], impact: 3 },
    ),
    bared: film([stag({ up: -5, lit: 0.1, jaw: 0.7 }), stag({ up: -8, lit: 0.1, jaw: 0.4 })], { ticks: 8, loop: true }),
    fade: film([...made([0.4, 0.7, 0.95])], { stays: true, ticks: 7, outline: false }),
    hollow: film([...made([0.95, 0.7, 0.45]), stag({ ...HUNGRY, breath: 1, jaw: 1, eyes: WHITE })], {
      stays: true,
      ticks: [12, 12, 12, 24],
      outline: false,
    }),
    ...named('hungry', doing(HUNGRY)),
    hurt: film(sparks(blank, FEET.x + 14, FEET.y - 52, 20), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], FEET, [
        [-24, 46, 20],
        [6, 58, 24],
        [26, 66, 18],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [struckDown(stag({ ...HUNGRY, breath: 1, jaw: 1 })), ...made([0.3, 0.6, 0.9], HUNGRY), flurry(0.3, 0.4)],
      {
        ticks: [6, 12, 12, 12, 8],
        outline: false,
      },
    ),
  },
} satisfies EntityDrawing;

function named<N extends string>(way: N, clips: ReturnType<typeof doing>) {
  return {
    [`${way}Walk`]: clips.walk,
    [`${way}Rear`]: clips.rear,
    [`${way}Gape`]: clips.gape,
    [`${way}Inhale`]: clips.inhale,
    [`${way}Choke`]: clips.choke,
  } as Record<`${N}Walk` | `${N}Rear` | `${N}Gape` | `${N}Inhale` | `${N}Choke`, ClipDrawing>;
}
