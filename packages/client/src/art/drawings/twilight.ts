import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What is only seen when the day turns into night and the night into day: the dandelions that the first light opens, and
// the eyes that wait around the shell. The flowers of a content beast are in bloom.ts, and none is like these.

const SIZE = { width: 24, height: 36 };
const [X, Y] = [12, 30];
const { grass: GRASS, straw: STRAW, linen: LINEN } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** `up`: pixels of its stalk. `head`: from 0, a bud, to 1, all of its down. `left`: what of it has not flown away. */
function dandelion(up: number, head: number, left = 1, lean = 0): Pose {
  const body = blank(),
    glow = blank();
  if (up <= 0) return { body, glow };
  const [x, y] = [X + lean, Y - up];
  body.ball(X - 4, Y, 3.4, 1.4, [GRASS[0], GRASS[1], GRASS[2]], { turn: 0.06 });
  body.ball(X + 4, Y, 3.4, 1.4, [GRASS[0], GRASS[1], GRASS[2]], { turn: -0.06 });
  body.tube(
    [
      [X + 0.5, Y],
      [X + 0.5 + lean * 0.3, Y - up * 0.5],
      [x + 0.5, y],
    ],
    [0.6, 0.6, 0.6],
    [GRASS[1]],
  );
  if (head < 0.4) {
    glow.rect(x - 1, y - 2, 3, 3, STRAW[2]).rect(x, y - 3, 1, 2, STRAW[3]);
    return { body, glow };
  }
  // Down: a ring of points around its heart, which goes from the side the wind comes from.
  const far = head < 0.8 ? 3 : 6;
  for (let dy = -far; dy <= far; dy++)
    for (let dx = -far; dx <= far; dx++) {
      const away = Math.hypot(dx, dy);
      if (away > far + 0.3 || (dx + far) / (far * 2 + 1) >= left) continue;
      // Its rim is only points, with air between them.
      if (away > far - 1.2) {
        if ((dx + dy) % 2 === 0) glow.dot(x + dx, y + dy, LINEN[4]);
      } else if (away > 1.5) glow.dot(x + dx, y + dy, dx + dy < -2 ? LINEN[4] : STRAW[4]);
    }
  glow.rect(x - 1, y - 1, 3, 3, STRAW[2]).dot(x - 1, y - 1, STRAW[3]);
  return { body, glow };
}

/** `open`: rows of each eye. `aside`: where they look. */
function eyes(open: number, aside = 0): Pose {
  const glow = blank();
  for (const side of [-5, 3]) {
    if (open <= 0) continue;
    glow.rect(X + side, Y - 2 - Math.floor(open / 2), 4, open, SIGNS.eye);
    if (open > 1) glow.rect(X + side + 1 + aside, Y - 2 - Math.floor(open / 2), 1, open, INK);
  }
  return { glow };
}

export default {
  pack: 'night',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    /** From when the light touches it until nothing is left. Its seeds fly by themselves: see `DANDELION`. */
    dandelion: film(
      [
        dandelion(4, 0),
        dandelion(10, 0),
        dandelion(16, 0.2),
        dandelion(15, 0.6),
        dandelion(15, 1),
        dandelion(15, 1, 1, 1),
        dandelion(15, 1),
        dandelion(15, 1, 1, -1),
        dandelion(15, 1, 0.75, -2),
        dandelion(15, 1, 0.45, -2),
        dandelion(15, 1, 0.2, -1),
        dandelion(14, 0.6, 0),
        dandelion(8, 0.6, 0),
        dandelion(3, 0.6, 0),
      ],
      { ticks: [3, 3, 3, 3, 14, 12, 14, 8, 5, 5, 5, 16, 4, 4], outline: false },
    ),
    /** They open, and from then on they look around and blink. */
    eyes: film([eyes(1), eyes(3, 1), eyes(3), eyes(1), eyes(3, 1), eyes(0), eyes(3, 1), eyes(3)], {
      ticks: [4, 38, 34, 2, 46, 3, 40, 29],
      loop: true,
      outline: false,
    }),
    eyesLeave: film([eyes(3, 1), eyes(1), eyes(0), eyes(1), eyes(0)], { ticks: [9, 3, 4, 3, 2], outline: false }),
  },
} satisfies EntityDrawing;
