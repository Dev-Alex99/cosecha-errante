import { beard, bulb } from '../bulb.ts';
import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { cycle, film, wave } from '../parts.ts';
import { SIZE, X, Y, blank } from '../plants.ts';

/** On its way to where it breaks. Its shadow is that of everything that is thrown. */
export default {
  pack: 'onion',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    fly: film(
      cycle(4, (turn) => {
        const body = blank();
        beard(body, X, Y - 4, 5, 3, wave(turn) * 2);
        return { body: bulb(body, { x: X, y: Y - 6, r: 4.8, neck: 10, lean: wave(turn) * 3 }) };
      }),
      { ticks: 2, loop: true },
    ),
  },
} satisfies EntityDrawing;
