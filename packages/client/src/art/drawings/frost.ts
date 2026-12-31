import type { EntityDrawing } from '../drawing.ts';
import { RAMPS, SIGNS } from '../palette.ts';
import { film, type Pose } from '../parts.ts';
import { noise } from '../pixels.ts';
import { dice } from '../rock.ts';
import { Sketch } from '../sketch.ts';

// What the breath of the White Hunger leaves: the ground that whitens under a whole bed, as wide as what it freezes, and
// the ice over each plot. Until the second part of issue #163 draws it for good.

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

/** Over a plot, up to `t` of its height. */
function block(t: number, shine = -1): Pose {
  const body = new Sketch(SIZE.width, SIZE.height);
  const spikes: readonly (readonly [x: number, y: number, tall: number, wide: number])[] = [
    [-9, -3, 19, 5],
    [1, -5, 24, 6],
    [10, -2, 17, 5],
    [-4, 3, 13, 6],
    [6, 4, 14, 6],
  ];
  for (const [x, y, tall, wide] of spikes) {
    const high = tall * t,
      [l, r, foot] = [FEET.x + x - wide, FEET.x + x + wide, FEET.y + y + 4],
      top = foot - high;
    if (high < 2) continue;
    // Its light side and its dark one, with what is inside seen between them.
    body.poly(
      [
        [l, foot],
        [FEET.x + x - 2, top],
        [FEET.x + x, foot + 2],
      ],
      ICE[3],
    );
    body.poly(
      [
        [FEET.x + x, foot + 2],
        [FEET.x + x - 2, top],
        [r, foot],
      ],
      ICE[2],
    );
    body.tube(
      [
        [FEET.x + x - 2, top + 1],
        [FEET.x + x - 1, foot],
      ],
      [0.6, 0.6],
      [SNOW[4]],
    );
  }
  body.repaint((color, x, y) => {
    if (color === ICE[2] && (x + y) % 2 === 0) return null;
    return shine >= 0 && Math.abs(x - y * 0.5 - FEET.x + 26 - shine * 30) < 2 ? SNOW[4] : color;
  });
  body.contour(ICE[0]);
  return { body };
}

function shatters(t: number): Pose {
  const body = new Sketch(SIZE.width, SIZE.height);
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI * dice(i, 1),
      r = 6 + t * (14 + dice(i, 2) * 14);
    const [x, y] = [FEET.x + Math.cos(a) * r, FEET.y - 6 + Math.sin(a) * r * 0.8 + t * t * 16];
    body.rect(Math.round(x), Math.round(y), 2 + (i % 2), 2, i % 3 ? ICE[3] : SNOW[4]);
  }
  return { body };
}

export default {
  pack: 'hunger',
  provisional: true,
  size: SIZE,
  feet: FEET,
  clips: {
    // As long as the warning lasts: `FROST.warns`.
    whitens: film([0, 0.25, 0.5, 0.75, 1, 1].map(whitens), { ticks: [12, 11, 11, 11, 12, 1], impact: 5 }),
    grows: film([block(0.35), block(0.8), block(1.12), block(1)], { ticks: [2, 2, 3, 3], outline: false }),
    block: film([block(1), block(1, 0), block(1, 1)], { ticks: [70, 4, 4], loop: true, outline: false }),
    melts: film([shatters(0.2), shatters(0.55), shatters(1)], { ticks: [3, 4, 4], outline: false }),
  },
} satisfies EntityDrawing;
