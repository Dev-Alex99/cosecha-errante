import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { cycle, film, wave } from '../parts.ts';
import { SIZE, X, Y, blank } from '../plants.ts';
import { lantern } from '../taproot.ts';

// The carved turnip on its way, with its whole root to be seen.

export default {
  pack: 'turnip',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    fly: film(
      cycle(4, (turn) => {
        const body = blank(),
          glow = blank();
        lantern(body, glow, { x: X, y: Y, eaten: 0, late: turn, lean: wave(turn) * 2, long: 11 });
        return { body, glow };
      }),
      { ticks: 2, loop: true },
    ),
  },
} satisfies EntityDrawing;
