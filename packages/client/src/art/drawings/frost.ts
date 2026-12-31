import type { EntityDrawing } from '../drawing.ts';
import { RAMPS, SIGNS } from '../palette.ts';
import { film, type Pose } from '../parts.ts';
import { noise } from '../pixels.ts';
import { dice } from '../rock.ts';
import { Sketch } from '../sketch.ts';

// The breath of the White Hunger: ferns of frost that grow over a whole bed, as wide as what it freezes, from its edge in.

const SIZE = { width: 104, height: 60 },
  FEET = { x: 52, y: 34 };
/** Half of what freezes, in pixels: `FROST` in shared. */
const [RX, RY] = [46, 23];
const { snow: SNOW, ice: ICE } = RAMPS;

const far = (x: number, y: number): number => Math.hypot((x + 0.5 - FEET.x) / RX, (y + 0.5 - FEET.y) / RY);

/** Ferns of ice, from the edge to the middle: each one, its stalk and its leaves. */
const ferns = (x: number, y: number): number => {
  const a = Math.atan2((y + 0.5 - FEET.y) / RY, (x + 0.5 - FEET.x) / RX),
    d = far(x, y);
  const FERNS = 15;
  const turn = (a / (Math.PI * 2)) * FERNS + d * 0.6,
    side = Math.abs((((turn % 1) + 1) % 1) - 0.5);
  // Its leaves go back towards the edge.
  const leaf = Math.abs((((d * 9 - side * 3.4) % 1) + 1) % 1) < 0.34 && side < 0.4 - (1 - d) * 0.12;
  return side < 0.05 ? 1 : leaf ? 0.6 : 0;
};

/** `t`: how close it is to freezing, from 0 to 1. It comes in from the edge, which says how far it gets. */
function whitens(t: number): Pose {
  const body = new Sketch(SIZE.width, SIZE.height);
  for (let y = 0; y < SIZE.height; y++)
    for (let x = 0; x < SIZE.width; x++) {
      const d = far(x, y);
      if (d > 1) continue;
      // The line that says it, and one of ink inside: on the snow, nothing else would tell them apart.
      if (d > 0.955) body.dot(x, y, SIGNS.dangerEdge);
      else if (d > 0.89) body.dot(x, y, SIGNS.danger);
      else if (d > 0.86) body.dot(x, y, ICE[0]);
      else {
        const rough = (noise(x * 0.7 + 30, y * 1.6 + 30, 5) - 0.5) * 0.3;
        const comes = d + rough - (1.02 - t * 1.12);
        if (comes < 0) continue;
        const fern = ferns(x, y);
        // Behind its edge there is ice, and it can be seen through until the end.
        if (fern > 0) body.dot(x, y, fern > 0.8 ? SNOW[4] : ICE[4]);
        else if (comes < 0.05 || (x + y) % 2 === 0 || t > 0.9)
          body.dot(x, y, comes < 0.05 ? ICE[3] : t > 0.7 ? ICE[2] : ICE[1]);
      }
    }
  return { body };
}
/** At the end, points come up all over it. */
function points(pose: Pose, tall: number): Pose {
  for (let i = 0; i < 17; i++) {
    const a = dice(i, 1) * Math.PI * 2,
      r = Math.sqrt(dice(i, 2)) * 0.78;
    const [x, y] = [Math.round(FEET.x + Math.cos(a) * r * RX), Math.round(FEET.y + Math.sin(a) * r * RY)];
    const high = Math.round((4 + dice(i, 3) * 6) * tall);
    pose.body!.rect(x + 1, y - high + 1, 1, high, ICE[0]).rect(x, y - high, 1, high + 1, SNOW[4]);
  }
  return pose;
}

export default {
  pack: 'hunger',
  size: SIZE,
  feet: FEET,
  clips: {
    // As long as the warning lasts: `FROST.warns`.
    whitens: film(
      [
        ...[0, 0.16, 0.32, 0.48, 0.64, 0.8].map(whitens),
        points(whitens(0.92), 0.4),
        points(whitens(1), 0.75),
        points(whitens(1), 1.1),
      ],
      { ticks: [7, 7, 7, 7, 7, 7, 7, 8, 1], impact: 8, outline: false },
    ),
  },
} satisfies EntityDrawing;
