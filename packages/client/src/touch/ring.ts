import { RAMPS } from '../art/palette.ts';
import { Growth, type Point } from '../growth/brush.ts';
import { GOLD, VINE } from '../growth/pieces.ts';

const { hide, leaf } = RAMPS;

/** What is under a button: a leaf seen from above, and a vine around it. `lit`: with a finger on it. */
export function ringOf(side: number, lit = false): Growth {
  const on = new Growth(side, side),
    middle = (side - 1) / 2,
    vine = middle - 4;
  const [body, light, vein] = lit ? [leaf[1], leaf[2], leaf[0]] : [hide[1], hide[2], hide[0]];
  on.disc(middle, middle, vine, body);
  on.disc(middle, middle - vine * 0.3, vine * 0.62, light);
  // Its veins go out of the middle, as those of a leaf that holds water.
  for (let i = 0; i < 7; i++) {
    const turn = (i / 7) * Math.PI * 2 + 0.3;
    for (let far = vine * 0.55; far < vine; far += 0.5)
      on.dot(Math.round(middle + Math.cos(turn) * far), Math.round(middle + Math.sin(turn) * far), vein);
  }
  // It starts at the side of the thumb, and its end goes over its start.
  const START = 2.2,
    line = Array.from({ length: Math.ceil(vine * 6.6) }, (_, i): Point => {
      const turn = START + i / vine;
      return [middle + Math.cos(turn) * vine, middle + Math.sin(turn) * vine];
    });
  on.root({ line, wide: [2, 1.1], tones: lit ? GOLD : VINE, tip: 6 });
  for (const turn of [START + 0.5, START + 2.5, START + 4.4])
    on.leaf(
      middle + Math.cos(turn) * vine,
      middle + Math.sin(turn) * vine,
      turn + 1.25,
      Math.max(5, side * 0.15),
      VINE,
    );
  return on;
}
