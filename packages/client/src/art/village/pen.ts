import { INK, type Color, type Ramp } from '../palette.ts';
import { noise } from '../pixels.ts';
import { Sketch, along, type Stroke } from '../sketch.ts';

// A prototype for issue #159: the brush of the game, from the feet of whoever is drawn and at any size, plus what big
// bodies need: turned volumes, cloth, rock in facets and hair. It never reaches the game.

export type P = readonly [x: number, y: number];
export type Shade = (x: number, y: number, light: number) => Color | null;

const LIGHT = [-0.492, -0.671, 0.555] as const;
export const lit = (nx: number, ny: number): number =>
  nx * LIGHT[0] + ny * LIGHT[1] + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * LIGHT[2];
/** The step of a ramp for that light, as in sketch.ts. */
export const stepOf = (ramp: Ramp, light: number): Color =>
  ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(((light + 0.35) / 1.35) * ramp.length)))];
export const dice = (x: number, y: number, salt = 0): number => {
  let n = Math.imul(Math.floor(x), 374761393) + Math.imul(Math.floor(y), 668265263) + Math.imul(salt, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
export const clamp = (n: number, from = 0, to = 1): number => Math.max(from, Math.min(to, n));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mixP = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** The nearest seed of an uneven grid, and how much further the next one is: the seam is where both are as close. */
export function cell(
  x: number,
  y: number,
  size: number,
  salt: number,
): { sx: number; sy: number; id: number; gap: number } {
  const [cx, cy] = [Math.floor(x / size), Math.floor(y / size)];
  let first = Infinity,
    second = Infinity,
    sx = 0,
    sy = 0,
    id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const [gx, gy] = [cx + i, cy + j];
      const px = (gx + 0.15 + dice(gx, gy, salt) * 0.7) * size,
        py = (gy + 0.15 + dice(gx, gy, salt + 1) * 0.7) * size;
      const d = Math.hypot(x - px, y - py);
      if (d < first) {
        second = first;
        [first, sx, sy, id] = [d, px, py, dice(gx, gy, salt + 2)];
      } else if (d < second) second = d;
    }
  return { sx, sy, id, gap: second - first };
}

export class Pen {
  readonly on: Sketch;
  readonly ox: number;
  readonly oy: number;
  readonly k: number;
  constructor(width: number, height: number, ox: number, oy: number, k = 1, on = new Sketch(width, height)) {
    this.on = on;
    this.ox = ox;
    this.oy = oy;
    this.k = k;
  }
  /** Another one of the same size, empty. */
  blank(): Pen {
    return new Pen(this.on.width, this.on.height, this.ox, this.oy, this.k);
  }
  x = (x: number): number => this.ox + x * this.k;
  y = (y: number): number => this.oy + y * this.k;
  at = ([x, y]: P): P => [this.x(x), this.y(y)];
  ball(x: number, y: number, rx: number, ry: number, ramp: Ramp, stroke: Stroke = {}): this {
    this.on.ball(this.x(x), this.y(y), rx * this.k, ry * this.k, ramp, stroke);
    return this;
  }
  tube(points: readonly P[], radii: readonly number[], ramp: Ramp, stroke: Stroke = {}): this {
    this.on.tube(
      points.map(this.at),
      radii.map((r) => r * this.k),
      ramp,
      stroke,
    );
    return this;
  }
  poly(points: readonly P[], color: Color, stroke: Stroke = {}): this {
    this.on.poly(points.map(this.at), color, stroke);
    return this;
  }
  /** Whole pixels, whatever the size of the rest. */
  rect(x: number, y: number, w: number, h: number, color: Color): this {
    this.on.rect(this.x(x), this.y(y), w, h, color);
    return this;
  }
  dot(x: number, y: number, color: Color): this {
    return this.rect(x, y, 1, 1, color);
  }
  add(other: Pen, edge?: Color): this {
    this.on.add(other.on, 0, 0, edge ? { edge } : {});
    return this;
  }
  /** Any shape: `shade` gets each pixel in the units of the drawing, and says its colour or null. */
  paint(
    box: readonly [number, number, number, number],
    shade: (x: number, y: number) => Color | null,
    edge?: Color,
  ): this {
    const layer = new Sketch(this.on.width, this.on.height);
    const [l, t, r, b] = [this.x(box[0]), this.y(box[1]), this.x(box[2]), this.y(box[3])];
    for (let py = Math.max(0, Math.floor(t)); py < Math.min(layer.height, Math.ceil(b)); py++)
      for (let px = Math.max(0, Math.floor(l)); px < Math.min(layer.width, Math.ceil(r)); px++)
        layer.pixels[py * layer.width + px] = shade((px + 0.5 - this.ox) / this.k, (py + 0.5 - this.oy) / this.k);
    this.on.add(layer, 0, 0, edge ? { edge } : {});
    return this;
  }
  /** A ball of rock: each facet takes the light of its middle, and the seams between them are asked for apart. */
  rock(
    [cx, cy]: P,
    [rx, ry]: P,
    ramp: Ramp,
    {
      size = 7,
      salt = 1,
      seam,
      edge = INK,
      bias = 0,
      turn = 0,
      square = 2,
    }: {
      size?: number;
      salt?: number;
      seam?: (x: number, y: number, gap: number, light: number) => Color | null;
      edge?: Color;
      bias?: number;
      turn?: number;
      /** 2 is round, and more, closer to a block. */
      square?: number;
    } = {},
  ): this {
    const [c, s] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
    const local = (x: number, y: number): P => [((x - cx) * c + (y - cy) * s) / rx, ((y - cy) * c - (x - cx) * s) / ry];
    const far = Math.max(rx, ry) * 1.45;
    return this.paint(
      [cx - far, cy - far, cx + far, cy + far],
      (x, y) => {
        const [u, v] = local(x, y);
        if (Math.abs(u) ** square + Math.abs(v) ** square > 1) return null;
        const { sx, sy, id, gap } = cell(x, y, size, salt);
        const [a, b] = local(sx, sy);
        const long = Math.max(1, Math.hypot(a, b) * 1.12);
        const [nx, ny] = [(a / long) * 0.92, (b / long) * 0.92];
        const own = lit(nx * c - ny * s, nx * s + ny * c) + (id - 0.5) * 0.34 + bias;
        const painted = seam?.(x, y, gap, own);
        if (painted) return painted;
        // The edge of the facet that looks at the light.
        const up = cell(x - 1.1, y - 1.1, size, salt);
        return stepOf(ramp, own + (up.sx !== sx || up.sy !== sy ? 0.24 : 0));
      },
      edge,
    );
  }
  /** Locks of hair along a line, each one from its root to where `to` says. The first ones are covered by the last. */
  hair(
    count: number,
    root: (t: number, i: number) => P,
    to: (t: number, i: number) => readonly [P, P],
    wide: number,
    ramp: Ramp,
    edge?: Color,
    salt = 0,
  ): this {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1);
      const from = root(t, i),
        [bend, tip] = to(t, i);
      this.tube([from, bend, tip], [wide * (0.8 + dice(i, 3) * 0.5), wide * 0.7, 0.35], ramp, {
        edge,
        bias: (dice(i, 9 + salt) - 0.5) * 0.3 + (dice(i >> 1, 60 + salt) - 0.5) * 0.4,
      });
    }
    return this;
  }
  contour(color: Color = INK): this {
    this.on.contour(color);
    return this;
  }
}
export { noise, along };
