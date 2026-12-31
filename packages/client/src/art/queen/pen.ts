import { INK, type Color, type Ramp } from '../palette.ts';
import { Sketch, type Paint, type Stroke } from '../sketch.ts';

// The brush of the drawings, from the feet of whoever is drawn and at any size, plus what big bodies need: any shape
// that says the colour of each of its points. Like the brush, it only runs when `pnpm arte` packs them.

export type P = readonly [x: number, y: number];

const LIGHT = [-0.492, -0.671, 0.555] as const;
/** How much light a point of a round volume gets, from its centre (0) to its border (1) on each axis. */
export const lit = (nx: number, ny: number): number =>
  nx * LIGHT[0] + ny * LIGHT[1] + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * LIGHT[2];
/** The step of a ramp for that light, as in sketch.ts. */
export const stepOf = (ramp: Ramp, light: number): Color =>
  ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(((light + 0.35) / 1.35) * ramp.length)))];

/** Always the same for the same place, from 0 to 1. */
export function dice(x: number, y: number, salt = 0): number {
  let n = Math.imul(Math.floor(x), 374761393) + Math.imul(Math.floor(y), 668265263) + Math.imul(salt, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export const clamp = (n: number, from = 0, to = 1): number => Math.max(from, Math.min(to, n));

/** Clockwise, in radians. */
export const turned = ([x, y]: P, angle: number): P => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
];
export const plus = ([x, y]: P, [dx, dy]: P): P => [x + dx, y + dy];

/** How far a point is from the seam between two pieces of an uneven grid. */
export function seam(x: number, y: number, size: number, salt: number): number {
  const [cx, cy] = [Math.floor(x / size), Math.floor(y / size)];
  let first = Infinity,
    second = Infinity;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const [gx, gy] = [cx + i, cy + j];
      const d = Math.hypot(
        x - (gx + 0.15 + dice(gx, gy, salt) * 0.7) * size,
        y - (gy + 0.15 + dice(gx, gy, salt + 1) * 0.7) * size,
      );
      if (d < first) [first, second] = [d, first];
      else if (d < second) second = d;
    }
  return second - first;
}

/** Of the same size and from the same feet, as many layers as are needed. */
export interface Stage {
  width: number;
  height: number;
  feet: { x: number; y: number };
  /** Pixels for each unit of what is drawn. */
  k: number;
}

export class Pen {
  readonly on: Sketch;
  readonly stage: Stage;

  constructor(stage: Stage) {
    this.stage = stage;
    this.on = new Sketch(stage.width, stage.height);
  }
  x = (x: number): number => this.stage.feet.x + x * this.stage.k;
  y = (y: number): number => this.stage.feet.y + y * this.stage.k;

  ball([x, y]: P, rx: number, ry: number, ramp: Ramp, stroke: Stroke = {}): this {
    const { k } = this.stage;
    this.on.ball(this.x(x), this.y(y), rx * k, ry * k, ramp, stroke);
    return this;
  }
  tube(points: readonly P[], radii: readonly number[], ramp: Ramp, stroke: Stroke = {}): this {
    const { k } = this.stage;
    this.on.tube(
      points.map(([x, y]) => [this.x(x), this.y(y)]),
      radii.map((r) => r * k),
      ramp,
      stroke,
    );
    return this;
  }
  poly(points: readonly P[], color: Color, stroke: Stroke = {}): this {
    this.on.poly(
      points.map(([x, y]) => [this.x(x), this.y(y)]),
      color,
      stroke,
    );
    return this;
  }
  /** Whole pixels, whatever the size of the rest. */
  rect([x, y]: P, width: number, height: number, color: Color): this {
    this.on.rect(Math.round(this.x(x)), Math.round(this.y(y)), width, height, color);
    return this;
  }
  /** Any shape: `shade` gets each pixel in the units of the drawing, and says its colour or null. */
  paint(
    [left, top, right, bottom]: readonly [number, number, number, number],
    shade: (x: number, y: number) => Color | null,
    edge: Color = INK,
  ): this {
    const { on, stage } = this,
      { feet, k } = stage;
    // Without a sketch of its own: they are thousands, and each one would be as big as her.
    const paint: Paint = { places: [], colors: [] };
    for (let py = Math.max(0, Math.floor(this.y(top))); py < Math.min(on.height, this.y(bottom)); py++)
      for (let px = Math.max(0, Math.floor(this.x(left))); px < Math.min(on.width, this.x(right)); px++) {
        const color = shade((px + 0.5 - feet.x) / k, (py + 0.5 - feet.y) / k);
        if (!color) continue;
        paint.places.push(py * on.width + px);
        paint.colors.push(color);
      }
    on.lay(paint, edge);
    return this;
  }
}
