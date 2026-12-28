import { INK, type Color, type Ramp } from './palette.ts';

// The brush of the drawings. Nothing of this reaches the game: it runs when `pnpm arte` packs them.

type Point = readonly [x: number, y: number];

export interface Stroke {
  /** Parts it from what is already painted under it, with a line of one pixel. */
  edge?: Color;
  /** Lighter than the light alone would leave it, or darker if it is less than 0. A ramp has two units, more or less. */
  bias?: number;
  /** In turns, clockwise. */
  turn?: number;
}

/** By day it comes from above, from the left and from whoever looks. */
const LIGHT = [-0.492, -0.671, 0.555] as const;
/** What the darkest part of a volume gets, and all that there is up to the lightest. */
const DARKEST = -0.35,
  RANGE = 1.35;

/** How much of its volume a point of a round section shows, from its centre (0) to its border (1) on each axis. */
const lit = (nx: number, ny: number): number =>
  nx * LIGHT[0] + ny * LIGHT[1] + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * LIGHT[2];

/** One layer of a frame. Each pixel has a colour or nothing, and shapes are painted one over the other. */
export class Sketch {
  readonly width: number;
  readonly height: number;
  readonly pixels: (Color | null)[];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pixels = Array.from({ length: width * height }, () => null);
  }

  private at(x: number, y: number): Color | null {
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? null : this.pixels[y * this.width + x];
  }

  /** `light` says how much light the centre of each pixel of that box gets, or null if it is out of the shape. */
  private fill(
    [left, top, right, bottom]: readonly [number, number, number, number],
    light: (x: number, y: number) => number | null,
    ramp: Ramp,
    { edge, bias = 0 }: Stroke,
  ): this {
    const shape = new Map<number, Color>();
    for (let y = Math.max(0, Math.floor(top)); y < Math.min(this.height, Math.ceil(bottom)); y++)
      for (let x = Math.max(0, Math.floor(left)); x < Math.min(this.width, Math.ceil(right)); x++) {
        const l = light(x + 0.5, y + 0.5);
        if (l === null) continue;
        const step = Math.floor(((l + bias - DARKEST) / RANGE) * ramp.length);
        shape.set(y * this.width + x, ramp[Math.max(0, Math.min(ramp.length - 1, step))]);
      }
    if (edge)
      for (const at of shape.keys()) {
        const x = at % this.width;
        for (const [near, inside] of [
          [at - 1, x > 0],
          [at + 1, x < this.width - 1],
          [at - this.width, true],
          [at + this.width, true],
        ] as const)
          if (inside && this.pixels[near] && !shape.has(near)) this.pixels[near] = edge;
      }
    for (const [at, color] of shape) this.pixels[at] = color;
    return this;
  }

  /** A round volume. With a ramp of one colour it is flat. */
  ball(cx: number, cy: number, rx: number, ry: number, ramp: Ramp, stroke: Stroke = {}): this {
    const a = (stroke.turn ?? 0) * Math.PI * 2,
      [c, s] = [Math.cos(a), Math.sin(a)],
      reach = Math.max(rx, ry);
    const light = (x: number, y: number): number | null => {
      const dx = x - cx,
        dy = y - cy;
      const u = (dx * c + dy * s) / rx,
        v = (dy * c - dx * s) / ry;
      return u * u + v * v > 1 ? null : lit(u * c - v * s, u * s + v * c);
    };
    return this.fill([cx - reach, cy - reach, cx + reach, cy + reach], light, ramp, stroke);
  }

  /**
   * A tube along the curve that those points pull, or a straight one with two: legs, stalks, leaves. Its radius goes
   * from the first number to the second, through the one in the middle if there are three.
   */
  tube(points: readonly Point[], radii: readonly number[], ramp: Ramp, stroke: Stroke = {}): this {
    const PARTS = points.length > 2 ? 14 : 1;
    const path = Array.from({ length: PARTS + 1 }, (_, i) => along(points, i / PARTS));
    const radius = (t: number): number => {
      const at = t * (radii.length - 1),
        i = Math.min(radii.length - 2, Math.floor(at));
      return radii.length === 1 ? radii[0] : radii[i] + (radii[i + 1] - radii[i]) * (at - i);
    };
    const wide = Math.max(...radii),
      xs = path.map(([x]) => x),
      ys = path.map(([, y]) => y);
    const light = (x: number, y: number): number | null => {
      let nearest = Infinity,
        found: number | null = null;
      for (let i = 0; i < PARTS; i++) {
        const [x0, y0] = path[i],
          [x1, y1] = path[i + 1];
        const dx = x1 - x0,
          dy = y1 - y0,
          length = dx * dx + dy * dy || 1e-6;
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / length));
        const r = Math.max(0.05, radius((i + t) / PARTS)),
          nx = (x - x0 - dx * t) / r,
          ny = (y - y0 - dy * t) / r,
          far = Math.hypot(nx, ny);
        if (far >= nearest) continue;
        nearest = far;
        found = far > 1 ? null : lit(nx, ny);
      }
      return found;
    };
    const box = [Math.min(...xs) - wide, Math.min(...ys) - wide, Math.max(...xs) + wide, Math.max(...ys) + wide];
    return this.fill(box as [number, number, number, number], light, ramp, stroke);
  }

  /** A flat shape with corners. */
  poly(points: readonly Point[], color: Color, stroke: Stroke = {}): this {
    const inside = (x: number, y: number): number | null => {
      let odd = false;
      points.forEach(([x0, y0], i) => {
        const [x1, y1] = points[(i + 1) % points.length];
        if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) odd = !odd;
      });
      return odd ? 0 : null;
    };
    const xs = points.map(([x]) => x),
      ys = points.map(([, y]) => y);
    return this.fill([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], inside, [color], stroke);
  }

  /** Whole pixels, from the one where that point is. */
  rect(x: number, y: number, width: number, height: number, color: Color): this {
    const [left, top] = [Math.floor(x), Math.floor(y)];
    return this.fill([left, top, left + width, top + height], () => 0, [color], {});
  }
  dot(x: number, y: number, color: Color): this {
    return this.rect(x, y, 1, 1, color);
  }

  /** Text, one letter for each pixel, a dot where there is nothing and spaces between rows. From its corner. */
  stamp(rows: string, colors: Readonly<Record<string, Color>>, x: number, y: number): this {
    rows
      .trim()
      .split(/\s+/)
      .forEach((row, dy) =>
        Array.from(row).forEach((letter, dx) => {
          if (letter !== '.') this.dot(x + dx, y + dy, colors[letter]);
        }),
      );
    return this;
  }

  /** What another one of the same size has, moved. */
  add(other: Sketch, dx = 0, dy = 0, { edge }: Pick<Stroke, 'edge'> = {}): this {
    const moved = other.pixels.map((_, i) => other.at((i % this.width) - dx, Math.floor(i / this.width) - dy));
    if (edge)
      moved.forEach((color, i) => {
        const [x, y] = [i % this.width, Math.floor(i / this.width)];
        if (color) return;
        const beside = [
          other.at(x - dx - 1, y - dy),
          other.at(x - dx + 1, y - dy),
          other.at(x - dx, y - dy - 1),
          other.at(x - dx, y - dy + 1),
        ];
        if (this.pixels[i] && beside.some(Boolean)) this.pixels[i] = edge;
      });
    moved.forEach((color, i) => {
      if (color) this.pixels[i] = color;
    });
    return this;
  }

  /** Changes what is already painted, pixel by pixel: grains, a stain, a bite. With null, there is nothing left there. */
  repaint(change: (color: Color, x: number, y: number) => Color | null): this {
    this.pixels.forEach((color, i) => {
      if (color) this.pixels[i] = change(color, i % this.width, Math.floor(i / this.width));
    });
    return this;
  }

  /** A line of one pixel around it all. For what does not take the contour of its entity. */
  contour(color: Color = INK): this {
    const around = this.pixels.map((own, i) => {
      const x = i % this.width,
        y = Math.floor(i / this.width);
      return !own && Boolean(this.at(x - 1, y) ?? this.at(x + 1, y) ?? this.at(x, y - 1) ?? this.at(x, y + 1));
    });
    around.forEach((yes, i) => {
      if (yes) this.pixels[i] = color;
    });
    return this;
  }
}

/** The point of a Bézier curve at `t`, from 0 to 1. */
export function along(points: readonly Point[], t: number): Point {
  let left = points;
  while (left.length > 1) left = left.slice(1).map(([x, y], i) => [mix(left[i][0], x, t), mix(left[i][1], y, t)]);
  return left[0];
}

export const mix = (from: number, to: number, t: number): number => from + (to - from) * t;
