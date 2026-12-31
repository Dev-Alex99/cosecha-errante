import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { film, type Pose } from '../parts.ts';
import { dice, type P } from '../rock.ts';
import { Sketch } from '../sketch.ts';

// The ice over each plot that the breath of the White Hunger has reached.

const SIZE = { width: 104, height: 60 },
  FEET = { x: 52, y: 34 };
const { snow: SNOW, ice: ICE } = RAMPS;

/** The crystals that shut over a plot: where each one is, how tall and wide, and which way it leans. */
const CRYSTALS = [
  [-10, -3, 21, 5.4, -4],
  [10, -3, 23, 5.2, 4],
  [0, -4, 30, 6.4, 1],
  [-14, 3, 11, 4.4, -5],
  [14, 3, 12, 4.2, 5],
  [-5, 4, 16, 5.4, -2],
  [6, 5, 13, 5.4, 2],
] as const;

/** Over a plot, up to `t` of their height. What was growing there is seen through them. `shine`: what goes by over them. */
function block(t: number, shine = -1): Pose {
  const body = new Sketch(SIZE.width, SIZE.height);
  for (const [i, [dx, dy, tall, wide, lean]] of CRYSTALS.entries()) {
    const high = tall * t,
      x = FEET.x + dx,
      foot = FEET.y + dy + 4;
    if (high < 3) continue;
    const top: P = [x + lean * t, foot - high],
      // Where its sides start to come together.
      neck = foot - high * 0.72,
      off = lean * t * 0.7;
    const [l, r]: [P, P] = [
      [x - wide + off, neck],
      [x + wide * 0.9 + off, neck + 1],
    ];
    const seam: P = [x - wide * 0.15 + off, neck + 2.5],
      heel: P = [x - wide * 0.15, foot + 2];
    body
      .poly(
        [
          [x - wide - 1, foot],
          [l[0] - 1, l[1]],
          [top[0], top[1] - 1.4],
          [r[0] + 1, r[1]],
          [x + wide + 1, foot],
          [heel[0], heel[1] + 1.4],
        ],
        INK,
      )
      .poly([[x - wide, foot], l, top, seam, heel], ICE[3])
      .poly([heel, seam, top, r, [x + wide, foot]], ICE[1])
      .poly([l, top, seam], SNOW[4])
      .poly([seam, top, r], ICE[2]);
    // A crack inside, that catches the light.
    if (i % 2 === 0)
      body.tube(
        [
          [x - wide * 0.5, foot - 2],
          [x - wide * 0.5 + off * 0.6, foot - high * 0.5],
        ],
        [0.5, 0.4],
        [ICE[4]],
      );
  }
  body.repaint((color, x, y) => {
    const isFace = color === ICE[3] || color === ICE[1];
    if (isFace && (x + y) % 2 === 0) return null;
    return shine >= 0 && color !== INK && Math.abs(x - (FEET.y - y) * 0.5 - FEET.x + 20 - shine * 44) < 2
      ? SNOW[4]
      : color;
  });
  // The snow that they bring at their feet.
  for (const i of [0, 1, 2, 3, 4, 5, 6])
    body.ball(FEET.x - 17 + i * 5.7, FEET.y + 8 + Math.sin((i / 6) * Math.PI) * 2, 4.4 * t, 2.2 * t, SNOW.slice(1));
  return { body };
}

function shatters(t: number): Pose {
  const body = new Sketch(SIZE.width, SIZE.height);
  for (let i = 0; i < 20; i++) {
    const a = -Math.PI * (0.02 + dice(i, 1) * 0.96),
      r = 5 + (1 - (1 - t) ** 2) * (12 + dice(i, 2) * 18);
    const [x, y] = [FEET.x + Math.cos(a) * r * 1.1, FEET.y - 6 + Math.sin(a) * r * 0.8 + t * t * 18];
    const size = (2 + dice(i, 3) * 3.4) * (1 - t * 0.55),
      turn = dice(i, 4) * 6 + t * 3;
    const go = (u: number, v: number): P => [
      x + (u * Math.cos(turn) - v * Math.sin(turn)) * size,
      y + (u * Math.sin(turn) + v * Math.cos(turn)) * size,
    ];
    body
      .poly([go(-0.8, 0), go(0, -0.5), go(1, 0), go(0, 0.5)], ICE[1])
      .poly([go(-0.8, 0), go(0, -0.5), go(1, 0)], i % 3 ? ICE[4] : SNOW[4]);
  }
  return { body };
}

export default {
  pack: 'hunger',
  size: SIZE,
  feet: FEET,
  clips: {
    // The first one: until it arrives, its shape is seen in its place.
    block: film([block(1), ...[0, 0.33, 0.66, 1].map((shine) => block(1, shine))], {
      ticks: [66, 3, 3, 3, 3],
      loop: true,
      outline: false,
    }),
    grows: film([block(0.35), block(0.8), block(1.12), block(1)], { ticks: [2, 2, 3, 3], outline: false }),
    melts: film([shatters(0.2), shatters(0.55), shatters(1)], { ticks: [3, 4, 4], outline: false }),
  },
} satisfies EntityDrawing;
