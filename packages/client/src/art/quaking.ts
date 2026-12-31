import { INK, RAMPS, SIGNS } from './palette.ts';
import { around, film, type Pose } from './parts.ts';
import { Sketch } from './sketch.ts';
import type { ClipDrawing } from './drawing.ts';

// The soil jumps where a blow lands, up to where it hurts.

const { soil: SOIL } = RAMPS;

/** How far it hurts, in pixels, how many clods jump for each of the 20 of the fists of a pumpkin, and how big. */
export interface Quake {
  reach: number;
  more?: number;
  size?: number;
  /** Where the ground opens from, on each side of the middle. */
  from?: number;
}

/** A square with the blow in its middle. */
export const sideOf = ({ reach, size = 1 }: Quake): number => 2 * Math.ceil(reach + 12 * size);

export function quake(how: Quake): ClipDrawing {
  const { reach, more = 1, size: big = 1, from: apart = 0 } = how;
  const side = sideOf(how),
    middle = side / 2,
    scale = reach / 46;
  const blank = (): Sketch => new Sketch(side, side);
  /** A ring of clods, each one a bit higher or lower than the next. */
  function ring(on: Sketch, far: number, count: number, size: number, high: number): Sketch {
    for (const [i, turn] of around(Math.round(count * more), 0.02).entries()) {
      const r = size * big * [1, 0.7, 0.85, 0.6][i % 4],
        lift = high * big * [1, 0.5, 0.8, 0.3][i % 4];
      const [x, y] = [middle + Math.cos(turn * Math.PI * 2) * far, middle + Math.sin(turn * Math.PI * 2) * far - lift];
      on.ball(x, y, r, r, SOIL.slice(1), { edge: INK });
    }
    return on;
  }
  /** What it opens in the ground. */
  function cracks(from: number, to: number): Sketch {
    const ground = blank();
    for (const [i, turn] of around(Math.round(9 * more), 0.04).entries()) {
      const at = (far: number, aside: number): [number, number] => [
        middle + Math.cos((turn + aside) * Math.PI * 2) * far,
        middle + Math.sin((turn + aside) * Math.PI * 2) * far,
      ];
      const long = to * [1, 0.7, 0.85][i % 3];
      if (long > from)
        ground.tube([at(from, 0), at((from + long) / 2, 0.02), at(long, -0.01)], [1.5 * big, 0.5], [SOIL[0]]);
    }
    return ground;
  }
  const flash = blank();
  for (const x of apart > 0 ? [-apart, apart] : [0]) flash.ball(middle + x, middle, 14, 9, [SIGNS.flash]);
  const s = (n: number): number => n * scale;
  const frames: Pose[] = [
    { ground: cracks(6, s(30)), body: ring(blank(), s(20), 12, 4, 3), glow: flash },
    { ground: cracks(8, s(42)), body: ring(ring(blank(), s(24), 9, 3, 7), s(36), 18, 4.4, 7) },
    { ground: cracks(10, s(44)), body: ring(blank(), reach - 3, 20, 3.8, 9) },
    { ground: cracks(14, s(44)), body: ring(blank(), reach - 1, 20, 2.6, 4) },
    { ground: cracks(24, s(44)), body: ring(blank(), reach, 20, 1.4, 0) },
  ];
  return film(frames, { ticks: [1.5, 2, 2.5, 3, 4] });
}
