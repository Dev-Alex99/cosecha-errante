import type { EntityDrawing } from '../drawing.ts';
import { RAMPS } from '../palette.ts';
import { PLACE, clip } from './beast.ts';

// The head of the beast when it has been given an onion, which only whoever carries them sees.

const { linen: LINEN } = RAMPS;

export default {
  pack: 'onion',
  ...PLACE,
  clips: {
    /** It chews, stops, and it gets to its eye: it bawls twice with its mouth open, sniffs and shakes it off. Its tears are apart. */
    eats: clip(
      [
        { dx: 1, dy: -2, lid: 0, look: [-0.6, 0.3], open: 7 },
        { dx: 2, dy: -5, lid: 0, look: [0, 0.6], open: 15 },
        { dx: 5, dy: 2, lid: 1, crumbs: 0.15, meal: LINEN },
        { dx: 3, dy: 1, lid: 0.6, open: 3, crumbs: 0.55, meal: LINEN },
        { dx: 2, dy: 0, lid: 0, look: [-1, 0.2] },
        { dx: 0, dy: 3, lid: 0.5, look: [-1, 0.6], open: 2, smile: 0.4 },
        { dx: -4, dy: -8, lid: 1, open: 15 },
        { dx: -3, dy: -10, lid: 1, open: 19 },
        { dx: -4, dy: -7, lid: 1, open: 13 },
        { dx: 3, dy: 5, lid: 0.6, look: [-1, 0.6], open: 4, smile: 0.4 },
        { dx: -4, dy: -9, lid: 1, open: 18 },
        { dx: -3, dy: -7, lid: 1, open: 14 },
        { dx: 4, dy: 7, lid: 0.7, look: [-1, 0.4], open: 1 },
        { dx: 0, dy: -1, lid: 0.4, look: [-1, 0] },
      ],
      { ticks: [4, 9, 4, 5, 7, 5, 5, 7, 4, 4, 7, 5, 6, 6] },
    ),
  },
} satisfies EntityDrawing;
