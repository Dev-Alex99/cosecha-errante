import type { EntityDrawing } from '../drawing.ts';
import { LEG, SOLE, leg, type Stride } from '../entrance/leg.ts';

/** On the ground its foot goes back at the pace of the land. Then it comes up, and forward through the air. */
const WALK: readonly Stride[] = [
  { x: 31, up: 0, knee: 16 },
  { x: 10, up: 0, knee: 11 },
  { x: -10, up: 0, knee: 7 },
  { x: -31, up: 0, knee: 6 },
  { x: -26, up: 14, hangs: 0.8, knee: 22 },
  { x: -4, up: 26, hangs: 0.5, knee: 34 },
  { x: 22, up: 18, hangs: -0.3, knee: 34 },
];

export default {
  pack: 'entrance',
  size: LEG,
  feet: SOLE,
  clips: {
    walk: { ticks: [14, 14, 14, 14, 18, 18, 19], loop: true, outline: false, body: WALK.map(leg) },
    /** Out of the ground, with what there was over it, and down. */
    out: {
      ticks: [6, 6, 4],
      outline: false,
      body: [
        leg({ x: 8, up: 30, hangs: 0.9, knee: 30, earth: 1 }),
        leg({ x: 26, up: 40, hangs: -0.5, knee: 40, earth: 0.8 }),
        leg({ x: 31, up: 0, knee: 18, earth: 0.4 }),
      ],
    },
  },
} satisfies EntityDrawing;
