import type { EntityDrawing } from '../drawing.ts';
import { film } from '../parts.ts';
import { FEET, SIZE, stag, type Stag } from '../stag.ts';
import { bang, dawns, garden, thaws } from '../stag-ending.ts';
import { WHITE, again, bites, breathes, chokes, rears, rests, shatters, turns, walks } from '../stag-moves.ts';

// What is left of the White Hunger when the storm is over: its bones, the summer in its belly and its hunger. And its end.

const STARVED: Stag = { mane: 0.22, gold: 0.62, jaw: 0.5, lit: 0.8 };

export default {
  pack: 'famine',
  size: SIZE,
  feet: FEET,
  clips: {
    walk: walks(STARVED),
    rest: rests(STARVED),
    // All of the storm goes at once, and it is there, howling.
    hollow: film(
      [
        stag({ ...STARVED, mane: 0.9, gone: 0.6, rears: 0.4, jaw: 1, eyes: WHITE }),
        shatters(stag({ ...STARVED, mane: 0.7, gone: 0.3, rears: 0.3, jaw: 1, eyes: WHITE, turn: 0.3 }), 0.25, 34),
        shatters(stag({ ...STARVED, mane: 0.4, lean: -0.8, jaw: 1, eyes: WHITE, turn: 0.6 }), 0.65, 34),
        ...again(
          turns(4, (turn) =>
            stag({ ...STARVED, lean: -0.6, looks: 0.14, head: [-9, -14], jaw: 1, gold: 0.8, eyes: WHITE, turn }),
          ),
          2,
        ),
        stag({ ...STARVED, turn: 0.4 }),
      ],
      { stays: true, ticks: [6, 6, 7, ...again([4], 8), 9] },
    ),
    inhale: breathes(STARVED, 57, true),
    choke: chokes(STARVED),
    rear: rears(STARVED),
    gape: bites(STARVED),
    die: film(
      [
        bang(),
        dawns(0.1),
        dawns(0.5),
        dawns(1),
        ...[0.12, 0.3, 0.48, 0.66, 0.84, 1].map(thaws),
        ...[0, 0.16, 0.32, 0.48, 0.64, 0.8, 1].map(garden),
      ],
      { ticks: [3, 4, 5, 6, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 110] },
    ),
  },
} satisfies EntityDrawing;
