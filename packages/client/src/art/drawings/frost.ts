import type { EntityDrawing } from '../drawing.ts';
import { RAMPS, SIGNS } from '../palette.ts';
import { film, type Pose } from '../parts.ts';
import { noise } from '../pixels.ts';
import { Sketch } from '../sketch.ts';

// The breath of the White Hunger: the ground that whitens under a whole bed, as wide as what it freezes. Until the second
// part of issue #163 draws it for good.

const SIZE = { width: 104, height: 60 },
  FEET = { x: 52, y: 34 };
/** Half of what freezes, in pixels: `FROST` in shared. */
const [RX, RY] = [46, 23];
const { snow: SNOW, ice: ICE } = RAMPS;

const far = (x: number, y: number): number => Math.hypot((x + 0.5 - FEET.x) / RX, (y + 0.5 - FEET.y) / RY);

/** `t`: how close it is to freezing, from 0 to 1. It comes in from the edge, which says how far it gets. */
function whitens(t: number): Pose {
  const glow = new Sketch(SIZE.width, SIZE.height);
  for (let y = 0; y < SIZE.height; y++)
    for (let x = 0; x < SIZE.width; x++) {
      const d = far(x, y);
      if (d > 1) continue;
      const needle = noise(x * 0.7 + 30, y * 1.6 + 30, 5) * 0.35;
      if (d > 0.955) glow.dot(x, y, SIGNS.dangerEdge);
      else if (d > 0.9) glow.dot(x, y, SIGNS.danger);
      else if (d + needle > 1.25 - t * 1.05 && (x + y * 2) % 3 < 1 + t) glow.dot(x, y, needle > 0.2 ? SNOW[4] : ICE[3]);
    }
  return { body: glow };
}

export default {
  pack: 'hunger',
  provisional: true,
  size: SIZE,
  feet: FEET,
  clips: {
    // As long as the warning lasts: `FROST.warns`.
    whitens: film([0, 0.25, 0.5, 0.75, 1, 1].map(whitens), { ticks: [12, 11, 11, 11, 12, 1], impact: 5 }),
  },
} satisfies EntityDrawing;
