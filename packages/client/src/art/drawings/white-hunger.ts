import type { EntityDrawing } from '../drawing.ts';
import { blaze, film, sparks } from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { FEET, SIZE, stag, type Stag } from '../stag.ts';
import { WHITE, again, bites, breathes, chokes, rears, rests, shatters, shut, turns, walks } from '../stag-moves.ts';

// The White Hunger with all its ice: its first phase, and what is seen over it in any of them. The snow that it comes out of
// and that it becomes is in blizzard.ts, and what is left of it, in famine.ts.

const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
const WHOLE: Stag = {};
/** Its head thrown back: it calls the winter. */
const CALLS: Stag = { looks: 0.14, head: [-9, -14], jaw: 1, lit: 1, eyes: WHITE };

export default {
  pack: 'hunger',
  size: SIZE,
  feet: FEET,
  clips: {
    walk: walks(WHOLE),
    rest: rests(WHOLE),
    inhale: breathes(WHOLE, 57),
    choke: chokes(WHOLE),
    rear: rears(WHOLE),
    gape: bites(WHOLE),
    // Its ice breaks, and what is left of it shuts.
    crack: film(
      [
        shatters(stag({ ...CALLS, lean: -1, gold: 0.8 }), 0.12),
        shatters(stag({ ...CALLS, lean: -1, gold: 0.7, turn: 0.2 }), 0.45),
        shatters(stag({ ...CALLS, lean: -0.6, gold: 0.5, turn: 0.4 }), 0.85),
        shut(stag({ kneels: 0.5, wind: 0, head: [-8, 24], looks: -0.04, turn: 0.5 }), 0.45, -1),
        ...again(
          turns(5, (turn) =>
            shut(stag({ kneels: 0.6, wind: 0, head: [-9, 27], looks: -0.05, turn, lit: 0.8 }), 1, turn),
          ),
          3,
        ),
        shatters(stag({ kneels: 0.2, head: [-4, 8], wind: -0.4, turn: 0.2, lit: 0.8, eyes: WHITE }), 0.4, 16),
      ],
      { stays: true, ticks: [4, 6, 7, 5, ...again([4], 15), 8] },
    ),
    hurt: film(sparks(blank, FEET.x + 10, FEET.y - 50, 20), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], FEET, [
        [-24, 46, 20],
        [6, 58, 24],
        [26, 66, 18],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
  },
} satisfies EntityDrawing;
