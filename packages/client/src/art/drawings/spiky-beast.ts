import type { EntityDrawing } from '../drawing.ts';
import { RAMPS } from '../palette.ts';
import { PLACE, clip } from './beast.ts';

// The head of the beast when it has been given a turnip, which only whoever carries them sees.

const { linen: LINEN } = RAMPS;

export default {
  pack: 'turnip',
  ...PLACE,
  clips: {
    /** It bites something so hard that its teeth are on edge: it stops, shivers from side to side and shows them. */
    eats: clip(
      [
        { dx: 1, dy: -2, lid: 0, look: [-0.6, 0.3], open: 7 },
        { dx: 2, dy: -5, lid: 0, look: [0, 0.6], open: 15 },
        { dx: 5, dy: 2, lid: 1, crumbs: 0.15, meal: LINEN },
        { dx: 4, dy: 1, lid: 0, look: [0, -0.4], crumbs: 0.55, meal: LINEN },
        { dx: -4, dy: -3, lid: 0.75, smile: 0.35, look: [-1, 0], open: 5 },
        { dx: -1, dy: -2, lid: 0.75, smile: 0.35, look: [1, 0], open: 5 },
        { dx: -5, dy: -3, lid: 0.75, smile: 0.35, look: [-1, 0], open: 5 },
        { dx: -2, dy: -2, lid: 0.75, smile: 0.35, look: [1, 0], open: 5 },
        { dx: -3, dy: -5, lid: 0.3, look: [-1, 0], open: 2 },
      ],
      { ticks: [4, 9, 4, 7, 3, 3, 3, 3, 8] },
    ),
  },
} satisfies EntityDrawing;
