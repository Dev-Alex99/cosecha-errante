import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The soil jumps where the fists of a pumpkin land, up to where it hurts: 46 pixels.

const SIDE = 116;
const MIDDLE = SIDE / 2;
const REACH = 46;
const { soil: SOIL } = RAMPS;
const blank = (): Sketch => new Sketch(SIDE, SIDE);

/** A ring of clods, each one a bit higher or lower than the next. */
function ring(on: Sketch, far: number, count: number, size: number, high: number): Sketch {
  for (const [i, turn] of around(count, 0.02).entries()) {
    const r = size * [1, 0.7, 0.85, 0.6][i % 4],
      lift = high * [1, 0.5, 0.8, 0.3][i % 4];
    const [x, y] = [MIDDLE + Math.cos(turn * Math.PI * 2) * far, MIDDLE + Math.sin(turn * Math.PI * 2) * far - lift];
    on.ball(x, y, r, r, SOIL.slice(1), { edge: INK });
  }
  return on;
}
/** What it opens in the ground. */
function cracks(from: number, to: number): Sketch {
  const ground = blank();
  for (const [i, turn] of around(9, 0.04).entries()) {
    const at = (far: number, aside: number): [number, number] => [
      MIDDLE + Math.cos((turn + aside) * Math.PI * 2) * far,
      MIDDLE + Math.sin((turn + aside) * Math.PI * 2) * far,
    ];
    const long = to * [1, 0.7, 0.85][i % 3];
    if (long > from) ground.tube([at(from, 0), at((from + long) / 2, 0.02), at(long, -0.01)], [1.5, 0.5], [SOIL[0]]);
  }
  return ground;
}

const FRAMES: Pose[] = [
  {
    ground: cracks(6, 30),
    body: ring(blank(), 20, 12, 4, 3),
    glow: blank().ball(MIDDLE, MIDDLE, 14, 9, [SIGNS.flash]),
  },
  { ground: cracks(8, 42), body: ring(ring(blank(), 24, 9, 3, 7), 36, 18, 4.4, 7) },
  { ground: cracks(10, 44), body: ring(blank(), REACH - 3, 20, 3.8, 9) },
  { ground: cracks(14, 44), body: ring(blank(), REACH - 1, 20, 2.6, 4) },
  { ground: cracks(24, 44), body: ring(blank(), REACH, 20, 1.4, 0) },
];

export default {
  pack: 'awakened',
  size: { width: SIDE, height: SIDE },
  feet: { x: MIDDLE, y: MIDDLE },
  clips: { slam: film(FRAMES, { ticks: [1.5, 2, 2.5, 3, 4] }) },
} satisfies EntityDrawing;
