import { INK, type Color, type Ramp } from './palette.ts';

// The brush of the drawings. Nothing of this reaches the game: it runs when `pnpm arte` packs them.

type Point = readonly [x: number, y: number];

/** What is painted at once: which pixels, by their place, and the colour of each. */
export interface Paint {
  places: number[];
  colors: Color[];
}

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

/** The colours used until now. Each one is kept in the sketches as its place here, and nothing painted is 0. */
const COLORS: (Color | null)[] = [null];
const PLACES = new Map<Color | null, number>([[null, 0]]);
function placeOf(color: Color | null): number {
  let place = PLACES.get(color);
  if (place === undefined) PLACES.set(color, (place = COLORS.push(color) - 1));
  return place;
}

/**
 * Which pixels the shape that is being painted has: those with the number of now. A list made again for each shape was a
 * tenth of the time that packing takes.
 */
let marks = new Uint32Array(0),
  now = 0;
function markAll(places: readonly number[], size: number): void {
  if (marks.length < size) marks = new Uint32Array(size);
  now++;
  for (const at of places) marks[at] = now;
}

/** One layer of a frame. Each pixel has a colour or nothing, and shapes are painted one over the other. */
export class Sketch {
  readonly width: number;
  readonly height: number;
  /** By their place in COLORS: a list of colours took four times the memory, and there are thousands of sketches. */
  private readonly own: Uint16Array;
  private list: readonly (Color | null)[] | null = null;
  /** Out of these columns and rows nothing has been painted. A drawing is mostly empty: a tenth of it is gone through. */
  private left = Infinity;
  private top = Infinity;
  private right = -1;
  private bottom = -1;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.own = new Uint16Array(width * height);
  }

  /** All of them, by rows. It is a list made for whoever asks: to look at some while painting, `colorAt`. */
  get pixels(): readonly (Color | null)[] {
    return (this.list ??= Array.from(this.own, (place) => COLORS[place]));
  }

  /** The colour of a pixel, by its place, or null if there is nothing or it is out of the sheet. */
  colorAt(at: number): Color | null {
    return COLORS[this.own[at]] ?? null;
  }

  private at(x: number, y: number): Color | null {
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? null : this.colorAt(y * this.width + x);
  }

  /** One pixel, by its place, whatever there was. Nothing happens out of the sheet. */
  set(at: number, color: Color | null): void {
    if (at < 0 || at >= this.own.length) return;
    this.list = null;
    this.own[at] = placeOf(color);
    if (color) this.reach(at);
  }

  private reach(at: number): void {
    const x = at % this.width,
      y = (at - x) / this.width;
    if (x < this.left) this.left = x;
    if (x > this.right) this.right = x;
    if (y < this.top) this.top = y;
    if (y > this.bottom) this.bottom = y;
  }

  /** Goes through what is painted, by rows. */
  each(look: (color: Color, x: number, y: number, at: number) => void): void {
    const { own, width, left, right, top, bottom } = this;
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const color = COLORS[own[y * width + x]];
        if (color) look(color, x, y, y * width + x);
      }
  }

  /** Around those pixels, what is already painted becomes a line of that colour. */
  private part(places: readonly number[], edge: Color): void {
    const { width, own } = this;
    markAll(places, own.length);
    const line = placeOf(edge);
    const mark = (near: number): void => {
      if (own[near] && marks[near] !== now) own[near] = line;
    };
    for (const at of places) {
      const x = at % width;
      if (x > 0) mark(at - 1);
      if (x < width - 1) mark(at + 1);
      mark(at - width);
      mark(at + width);
    }
  }

  /** `light` says how much light the centre of each pixel of that box gets, or null if it is out of the shape. */
  private fill(
    [left, top, right, bottom]: readonly [number, number, number, number],
    light: (x: number, y: number) => number | null,
    ramp: Ramp,
    { edge, bias = 0 }: Stroke,
  ): this {
    const places: number[] = [],
      colors: Color[] = [];
    for (let y = Math.max(0, Math.floor(top)); y < Math.min(this.height, Math.ceil(bottom)); y++)
      for (let x = Math.max(0, Math.floor(left)); x < Math.min(this.width, Math.ceil(right)); x++) {
        const l = light(x + 0.5, y + 0.5);
        if (l === null) continue;
        const step = Math.floor(((l + bias - DARKEST) / RANGE) * ramp.length);
        places.push(y * this.width + x);
        colors.push(ramp[Math.max(0, Math.min(ramp.length - 1, step))]);
      }
    return this.lay({ places, colors }, edge);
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
    const wide = Math.max(0.05, ...radii),
      reach = wide * wide,
      xs = path.map(([x]) => x),
      ys = path.map(([, y]) => y);
    const parts = Array.from({ length: PARTS }, (_, i) => {
      const [x0, y0] = path[i],
        [dx, dy] = [path[i + 1][0] - x0, path[i + 1][1] - y0];
      return { x0, y0, dx, dy, length: dx * dx + dy * dy || 1e-6 };
    });
    const light = (x: number, y: number): number | null => {
      // Of the parts that reach this point, the one that has it closest to its centre.
      let nearest = 1,
        found: number | null = null;
      for (let i = 0; i < PARTS; i++) {
        const { x0, y0, dx, dy, length } = parts[i];
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / length));
        const outX = x - x0 - dx * t,
          outY = y - y0 - dy * t,
          out = outX * outX + outY * outY;
        if (out > reach) continue;
        const r = Math.max(0.05, radius((i + t) / PARTS)),
          far = out / (r * r);
        if (found === null ? far > nearest : far >= nearest) continue;
        nearest = far;
        found = lit(outX / r, outY / r);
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
    const { width, height } = this;
    /** Where it goes and what goes there. */
    const places: number[] = [],
      colors: Color[] = [];
    other.each((color, fromX, fromY) => {
      const x = fromX + dx,
        y = fromY + dy;
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      places.push(y * width + x);
      colors.push(color);
    });
    return this.lay({ places, colors }, edge);
  }

  /** Those pixels, with a line of that colour around them where something was painted. */
  lay({ places, colors }: Paint, edge?: Color): this {
    this.list = null;
    if (edge) this.part(places, edge);
    for (let i = 0; i < places.length; i++) {
      this.own[places[i]] = placeOf(colors[i]);
      this.reach(places[i]);
    }
    return this;
  }

  /** Changes what is already painted, pixel by pixel: grains, a stain, a bite. With null, there is nothing left there. */
  repaint(change: (color: Color, x: number, y: number) => Color | null): this {
    this.each((color, x, y, at) => this.set(at, change(color, x, y)));
    return this;
  }

  /** A line of one pixel around it all. For what does not take the contour of its entity. */
  contour(color: Color = INK): this {
    const { width, height } = this;
    const around: number[] = [];
    for (let y = Math.max(0, this.top - 1); y <= Math.min(height - 1, this.bottom + 1); y++)
      for (let x = Math.max(0, this.left - 1); x <= Math.min(width - 1, this.right + 1); x++)
        if (!this.at(x, y) && (this.at(x - 1, y) ?? this.at(x + 1, y) ?? this.at(x, y - 1) ?? this.at(x, y + 1)))
          around.push(y * width + x);
    for (const at of around) this.set(at, color);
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
