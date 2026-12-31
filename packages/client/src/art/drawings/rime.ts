import type { EntityDrawing } from '../drawing.ts';
import { RAMPS } from '../palette.ts';
import { film, type Pose } from '../parts.ts';
import { dice } from '../rock.ts';
import { Sketch } from '../sketch.ts';

// The ice over each plot that the breath of the White Hunger has reached. Until the second part of issue #163 draws it for
// good.

const SIZE = { width: 104, height: 60 },
  FEET = { x: 52, y: 34 };
const { snow: SNOW, ice: ICE } = RAMPS;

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
    // The first one: until it arrives, its shape is seen in its place.
    block: film([block(1), block(1, 0), block(1, 1)], { ticks: [70, 4, 4], loop: true, outline: false }),
    grows: film([block(0.35), block(0.8), block(1.12), block(1)], { ticks: [2, 2, 3, 3], outline: false }),
    melts: film([shatters(0.2), shatters(0.55), shatters(1)], { ticks: [3, 4, 4], outline: false }),
  },
} satisfies EntityDrawing;
