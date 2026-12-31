import type { EntityDrawing } from '../drawing.ts';
import { PLACE, clip } from './beast.ts';

// What the head of the beast does when the light goes and when it comes back. It is not with the rest of it, because that is
// downloaded before anybody can play.

export default {
  pack: 'night',
  ...PLACE,
  clips: {
    /** The night falls: it looks back at the light that goes, draws its head in and watches both sides. */
    cower: clip(
      [
        { dx: -1, dy: -4, lid: 0, look: [-1, 0] },
        { dx: -4, dy: -5, lid: 0, look: [-1, 0] },
        { dx: -13, dy: 6, lid: 0.7, look: [-0.6, 0.6], open: 3 },
        { dx: -19, dy: 13, lid: 0, look: [1, 0], open: 2 },
        { dx: -18, dy: 12, lid: 0.12, look: [1, 0], open: 1 },
        { dx: -19, dy: 13, lid: 1 },
        { dx: -19, dy: 12, lid: 0, look: [-1, 0], open: 1 },
        { dx: -18, dy: 13, lid: 0, look: [-0.6, 0.3], open: 2 },
        { dx: -9, dy: 7, lid: 0.2, look: [1, 0] },
      ],
      { ticks: [9, 12, 5, 13, 11, 3, 13, 10, 8] },
    ),
    /** The night is over: it stretches its neck to the light and sings to it. */
    sing: clip(
      [
        { dx: -12, dy: 10, lid: 0.8, look: [1, 0] },
        { dx: -4, dy: 6, lid: 0.4, look: [1, 0] },
        { dx: 9, dy: 1, lid: 0.9, open: 2 },
        { dx: 16, dy: -7, lid: 1, open: 5 },
        { dx: 18, dy: -14, lid: 1, open: 14 },
        { dx: 16, dy: -17, lid: 1, open: 18 },
        { dx: 18, dy: -15, lid: 1, open: 15 },
        { dx: 15, dy: -17, lid: 1, open: 18 },
        { dx: 11, dy: -11, lid: 1, open: 6 },
        { dx: 4, dy: -4, lid: 0.3, smile: 0.6, look: [-0.8, 0], open: 2 },
      ],
      { ticks: [4, 4, 3, 3, 9, 11, 9, 13, 7, 9] },
    ),
  },
} satisfies EntityDrawing;
