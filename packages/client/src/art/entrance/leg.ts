import { INK, RAMPS } from '../palette.ts';
import { noise } from '../pixels.ts';
import type { Sketch } from '../sketch.ts';
import { Pen, clamp, dice, type P } from '../village/pen.ts';

// A leg of the beast seen from beside it: a pillar as old as a tree, with moss on its knee and three claws ahead.

export const LEG = { width: 190, height: 226 };
/** The middle of its foot, on the ground. */
export const SOLE = { x: 92, y: 212 };
/** From the ground to where it goes under the shell. */
export const HIP = 150;

const { hide: HIDE, shell: SHELL, grass: GRASS, root: ROOT, soil: SOIL } = RAMPS;

export interface Stride {
  /** Where its foot is, from under its hip and from the ground up. */
  x: number;
  up: number;
  /** How much its foot hangs, from -1 (its claws up) to 1 (down). */
  hangs?: number;
  /** How far its knee goes ahead of the line from its hip to its foot. */
  knee?: number;
  /** Earth that still falls from it, from 0 to 1. */
  earth?: number;
}

/** Spots, folds and the scales of something very old. */
function weathered(pen: Pen): void {
  pen.on.repaint((color, x, y) => {
    const step = HIDE.findIndex((one) => one === color);
    if (step < 0) return color;
    const grain = noise(x, y, 9) * 0.7 + noise(x, y, 3) * 0.3;
    return HIDE[clamp(step + (grain > 0.67 ? 1 : grain < 0.32 ? -1 : 0), 0, HIDE.length - 1)];
  });
}

export function leg({ x, up, hangs = 0, knee = 14, earth = 0 }: Stride): Sketch {
  const pen = new Pen(LEG.width, LEG.height, SOLE.x, SOLE.y);
  const hip: P = [0, -HIP - 14],
    ankle: P = [x - 2, -up - 24],
    // A pillar bends little, and more the higher its foot is.
    bend: P = [(hip[0] + ankle[0]) / 2 + knee, (hip[1] + ankle[1]) / 2 - 6];
  // Its foot: the sole, the toes and what is worn out of its claws.
  const foot = (dx: number, dy: number): P => [ankle[0] + dx, ankle[1] + dy + dx * hangs * 0.34];
  pen.ball(...foot(3, 13), 40, 17, HIDE.slice(0, 5), { edge: INK, turn: hangs * 0.045, bias: -0.05 });
  for (const [i, dx] of [6, 24, 40].entries()) {
    const [cx, cy] = foot(dx, 15 + (i === 2 ? -1 : 1));
    pen.ball(cx, cy, 11.5 - i, 10 - i, HIDE.slice(0, 5), { edge: HIDE[0] });
  }
  pen.tube([hip, bend, foot(0, 6)], [47, 40, 31], HIDE.slice(0, 5), { edge: INK, bias: -0.06 });
  // Folds where it bends.
  for (const [t, w] of [
    [0.52, 34],
    [0.6, 32],
    [0.9, 27],
  ]) {
    const [fx, fy] = [
      hip[0] + (ankle[0] - hip[0]) * t + knee * (1 - Math.abs(t * 2 - 1)) * 0.6,
      hip[1] + (ankle[1] + 6 - hip[1]) * t,
    ];
    pen.tube(
      [
        [fx - w * 0.9, fy - 4],
        [fx, fy + 6],
        [fx + w * 0.86, fy - 3],
      ],
      [0.7, 1.1, 0.7],
      [HIDE[0]],
    );
  }
  weathered(pen);
  // Flat under its weight, once it is on the ground.
  const sole = SOLE.y - up;
  if (hangs === 0) pen.on.repaint((color, _, y) => (y >= sole ? null : y >= sole - 2 ? HIDE[0] : color));
  // Plates down its shin, and claws.
  for (let i = 0; i < 4; i++) {
    const t = 0.46 + i * 0.145,
      px = hip[0] + (ankle[0] - hip[0]) * t + knee * (1 - Math.abs(t * 2 - 1)) * 0.7 + 13 - i * 2.4,
      py = hip[1] + (ankle[1] + 4 - hip[1]) * t;
    pen.ball(px, py, 15 - i * 1.7, 10.5 - i * 0.9, SHELL.slice(0, 5), { edge: INK, bias: -0.02 });
    pen.ball(px - 2, py - 2, 8 - i, 4.6 - i * 0.5, SHELL.slice(2), { bias: -0.16 });
  }
  for (const [i, dx] of [10, 29, 46].entries()) {
    const [cx, cy] = foot(dx, 18 - i * 0.6);
    pen.tube(
      [
        [cx - 3, cy - 3],
        [cx + 7, cy - 1 + hangs * 3],
        [cx + 12, cy + 5 + hangs * 4],
      ],
      [6.4, 4.6, 0.9],
      SHELL.slice(2),
      { edge: INK },
    );
  }
  // Moss that has grown on its knee, and roots that it has taken with it.
  for (let i = 0; i < 15; i++) {
    const a = dice(i, 1) * Math.PI * 2,
      far = Math.sqrt(dice(i, 2));
    const [mx, my] = [bend[0] * 0.7 - 13 + Math.cos(a) * far * 24, bend[1] - 6 + Math.sin(a) * far * 15];
    const size = 3.4 + dice(i, 3) * 3.4;
    pen.ball(mx, my, size, size * 0.74, i % 3 ? GRASS.slice(0, 4) : GRASS.slice(1), i % 3 ? {} : { edge: GRASS[0] });
  }
  for (let i = 0; i < 7; i++) {
    const rx = bend[0] * 0.7 - 34 + i * 8 + dice(i, 4) * 4,
      ry = bend[1] + 2 + dice(i, 5) * 8,
      long = 14 + dice(i, 6) * 22;
    pen.tube(
      [
        [rx, ry],
        [rx - 2, ry + long * 0.6],
        [rx + (dice(i, 7) - 0.5) * 9, ry + long],
      ],
      [1.6, 0.4],
      i % 2 ? ROOT : GRASS.slice(0, 4),
    );
  }
  for (let i = 0; i < earth * 14; i++) {
    const [ex, ey] = foot(-30 + dice(i, 8) * 78, 4 + dice(i, 9) * 10);
    const size = 3 + dice(i, 10) * 5;
    pen.ball(ex, ey, size, size * 0.8, SOIL.slice(0, 4), { edge: INK });
  }
  return pen.contour().on;
}
