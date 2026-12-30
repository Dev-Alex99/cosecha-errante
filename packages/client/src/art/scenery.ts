import { noise } from './pixels.ts';
import { mix, Sketch } from './sketch.ts';
import type { Color, Ramp } from './palette.ts';

// What the drawings of the biomes share. Like the brush, it only runs when `pnpm arte` packs them.

export const SIZE = { width: 180, height: 170 };
/** Where whatever stands there touches the ground. */
export const [X, Y] = [90, 136];
export const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** Grain: some points one step lighter, and others one darker. */
export function grain(on: Sketch, ramp: Ramp, fine: number, much = 0.3, salt = 0): Sketch {
  return on.repaint((color, x, y) => {
    const at = ramp.indexOf(color);
    if (at < 0) return color;
    const n = noise(x + salt, y + salt, fine);
    return ramp[Math.max(0, Math.min(ramp.length - 1, at + (n > 1 - much ? 1 : n < much ? -1 : 0)))];
  });
}

/** What leans on one side and on the other with the wind, more the higher it is. Its foot stays. */
export function swayed(sketch: Sketch, by: number, foot: number, tall: number): Sketch {
  if (by === 0) return sketch;
  const out = blank();
  for (let i = 0; i < sketch.pixels.length; i++) {
    const color = sketch.pixels[i];
    if (!color) continue;
    const x = i % sketch.width,
      y = Math.floor(i / sketch.width);
    const to = x + Math.round(by * Math.max(0, (foot - y) / tall) ** 1.4);
    if (to >= 0 && to < out.width) out.pixels[y * out.width + to] = color;
  }
  return out;
}

/** A blade of rock or ice: a side in the light, another one in the shade and the edge between the two. */
export function blade(
  on: Sketch,
  x: number,
  foot: number,
  wide: number,
  tall: number,
  lean: number,
  [dark, shade, light, edge]: readonly [Color, Color, Color, Color],
  contour: Color,
): Sketch {
  const tip = [x + lean, foot - tall] as const,
    waist = foot - tall * 0.3;
  const left = [x - wide / 2 + lean * 0.12, waist] as const,
    right = [x + wide / 2 + lean * 0.3, waist - tall * 0.06] as const;
  const middle = [x - wide * 0.08 + lean * 0.2, waist + tall * 0.1] as const;
  on.poly([tip, right, [x + wide * 0.36, foot], [x - wide * 0.4, foot], left], shade, { edge: contour });
  on.poly([tip, left, [x - wide * 0.4, foot], [x - wide * 0.05, foot], middle], light);
  on.poly(
    [
      [mix(tip[0], right[0], 0.45), mix(tip[1], right[1], 0.45)],
      right,
      [x + wide * 0.36, foot],
      [x + wide * 0.16, foot],
    ],
    dark,
  );
  on.tube([tip, middle], [0.6, 0.5], [edge]);
  return on;
}

/** Where the head of the beast starts in a column of its drawing, without its horns or its moss. */
export function crest(x: number): number {
  let top = Infinity;
  for (const [cx, cy, rx, ry] of [
    [44, 82, 42, 38],
    [96, 80, 42, 38],
    [129, 86, 31, 23],
    [92, 51, 13, 9],
  ]) {
    const u = (x + 0.5 - cx) / rx;
    if (Math.abs(u) < 1) top = Math.min(top, cy - ry * Math.sqrt(1 - u * u));
  }
  return top;
}
