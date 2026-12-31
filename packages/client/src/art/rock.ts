import { INK, type Color, type Ramp } from './palette.ts';
import { Sketch, type Paint, type Stroke } from './sketch.ts';

// The brush for bodies of rock: it counts from the feet of whoever is drawn, at any size, and paints in facets. Like the
// rest of the brush, it only runs when `pnpm arte` packs the drawings.

export type P = readonly [x: number, y: number];

const LIGHT = [-0.492, -0.671, 0.555] as const;
const lit = (nx: number, ny: number): number =>
  nx * LIGHT[0] + ny * LIGHT[1] + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * LIGHT[2];
/** The step of a ramp for that light, as in sketch.ts. */
const stepOf = (ramp: Ramp, light: number): Color =>
  ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(((light + 0.35) / 1.35) * ramp.length)))];
export const dice = (x: number, y: number, salt = 0): number => {
  let n = Math.imul(Math.floor(x), 374761393) + Math.imul(Math.floor(y), 668265263) + Math.imul(salt, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
export const clamp = (n: number, from = 0, to = 1): number => Math.max(from, Math.min(to, n));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The nearest seed of an uneven grid, and how much further the next one is: the seam is where both are as close. */
export function cell(
  x: number,
  y: number,
  size: number,
  salt: number,
): { sx: number; sy: number; id: number; gap: number } {
  const cx = Math.floor(x / size),
    cy = Math.floor(y / size);
  let first = Infinity,
    second = Infinity,
    sx = 0,
    sy = 0,
    of = 0,
    row = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i,
        gy = cy + j;
      const px = (gx + 0.15 + dice(gx, gy, salt) * 0.7) * size,
        py = (gy + 0.15 + dice(gx, gy, salt + 1) * 0.7) * size;
      const d = Math.hypot(x - px, y - py);
      if (d < first) {
        second = first;
        first = d;
        sx = px;
        sy = py;
        of = gx;
        row = gy;
      } else if (d < second) second = d;
    }
  return { sx, sy, id: dice(of, row, salt + 2), gap: second - first };
}

/** A point of a rock: where it is, and where it is in the rock, which does not change when that moves. */
export interface Spot {
  x: number;
  y: number;
  lx: number;
  ly: number;
}

interface Rock {
  size?: number;
  salt?: number;
  /** The colour of a point, or null if it is the one of its facet. */
  seam?: (at: Spot, gap: number, light: number) => Color | null;
  bias?: number;
  turn?: number;
  /** 2 is round, and more, closer to a block. */
  square?: number;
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
    this.on.lay(this.shaded(box, shade), edge);
    return this;
  }
  /** The same without painting it. */
  private shaded(box: readonly [number, number, number, number], shade: (x: number, y: number) => Color | null): Paint {
    const { width, height } = this.on;
    const places: number[] = [],
      colors: Color[] = [];
    const [l, t, r, b] = [this.x(box[0]), this.y(box[1]), this.x(box[2]), this.y(box[3])];
    for (let py = Math.max(0, Math.floor(t)); py < Math.min(height, Math.ceil(b)); py++)
      for (let px = Math.max(0, Math.floor(l)); px < Math.min(width, Math.ceil(r)); px++) {
        const color = shade((px + 0.5 - this.ox) / this.k, (py + 0.5 - this.oy) / this.k);
        if (!color) continue;
        places.push(py * width + px);
        colors.push(color);
      }
    return { places, colors };
  }
  /** A ball of rock: each facet takes the light of its middle, and the seams between them are asked for apart. */
  rock(at: P, size: P, ramp: Ramp, how: Rock & { edge?: Color } = {}): this {
    this.on.lay(this.facets(at, size, ramp, how), how.edge ?? INK);
    return this;
  }
  /** The same without painting it, for whoever has more to do with its pixels. */
  facets(
    [cx, cy]: P,
    [rx, ry]: P,
    ramp: Ramp,
    { size = 7, salt = 1, seam, bias = 0, turn = 0, square = 2 }: Rock = {},
  ): Paint {
    const [c, s] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
    const local = (x: number, y: number): P => [((x - cx) * c + (y - cy) * s) / rx, ((y - cy) * c - (x - cx) * s) / ry];
    const far = Math.max(rx, ry) * 1.45;
    return this.shaded([cx - far, cy - far, cx + far, cy + far], (x, y) => {
      const [u, v] = local(x, y);
      if (Math.abs(u) ** square + Math.abs(v) ** square > 1) return null;
      // The facets are its own: they go where it goes, and turn with it.
      const [lx, ly] = [u * rx, v * ry];
      const { sx, sy, id, gap } = cell(lx, ly, size, salt);
      const [a, b] = [sx / rx, sy / ry];
      const long = Math.max(1, Math.hypot(a, b) * 1.12);
      const [nx, ny] = [(a / long) * 0.92, (b / long) * 0.92];
      const own = lit(nx * c - ny * s, nx * s + ny * c) + (id - 0.5) * 0.34 + bias;
      const painted = seam?.({ x, y, lx, ly }, gap, own);
      if (painted) return painted;
      // The edge of the facet that looks at the light.
      const up = cell(lx - 1.1 * (c + s), ly - 1.1 * (c - s), size, salt);
      return stepOf(ramp, own + (up.sx !== sx || up.sy !== sy ? 0.24 : 0));
    });
  }
}
