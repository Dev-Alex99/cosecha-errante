import type { EntityDrawing } from '../drawing.ts';
import { SIZE, X, Y, farmer, film } from '../farmer.ts';

/** What nobody has to do in a game: to hold on to the grass, with a hand on the hat, while the ground goes up. */
export default {
  pack: 'entrance',
  size: SIZE,
  feet: { x: X, y: Y },
  clips: {
    holds: film(
      ([5, 6, 5, 7] as const).map((squash, i) =>
        farmer('side', {
          squash,
          lean: 4 + (i % 2),
          eyes: i === 3 ? 'shut' : 'hurt',
          feet: '-8,0 5,0',
          hands: i % 2 ? '3,-17 11,-1' : '3,-18 11,-1',
          hat: [i % 2, 2],
          scarf: i / 4,
          wind: 1.7,
        }),
      ),
      { ticks: [3, 2, 3, 2], loop: true },
    ),
  },
} satisfies EntityDrawing;
