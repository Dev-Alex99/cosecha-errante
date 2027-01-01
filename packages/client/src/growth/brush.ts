import { INK } from '../art/palette.ts';

// The brush of the interface: roots, leaves and flowers that come out of the beast. It runs in the game, because what they
// say (a word, how much there is left) is not known before. It knows nothing of the page: see living.ts.

export type Point = readonly [x: number, y: number];
/** From the shade to the light: four of them. */
export type Tones = readonly string[];
/** When something starts to come out and when it is whole, from 0 to 1. */
export type Span = readonly [from: number, to: number];

const WHOLE: Span = [0, 1];
/** How much sooner its middle comes out than its sides, in pixels along it: what grows has a point. */
const POINTED = 7;

const known = new Map<string, number>();
/** As the pixels of a canvas are written: the red in the lowest byte. */
export function toPixel(color: string): number {
  let pixel = known.get(color);
  if (pixel === undefined) {
    const n = Number.parseInt(color.slice(1), 16);
    pixel = ((0xff << 24) | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
    known.set(color, pixel);
  }
  return pixel;
}

const between = (n: number, low: number, high: number): number => Math.max(low, Math.min(high, n));

/** Row on which everything stands in the pictures of the lands. */
export const GROUND = 52;

/** Between 0 and 1, and always the same for the same numbers: what grows here is the same in every game. */
export function dice(i: number, j = 0): number {
  let n = Math.imul(i + 1, 374761393) + Math.imul(j + 7, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Points about one pixel apart, along a soft line through all of those or a straight one between each two. */
export function lineThrough(points: readonly Point[], straight = false): Point[] {
  const line: Point[] = [];
  const at = (i: number): Point => points[between(i, 0, points.length - 1)];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 1.15));
    const soft = (axis: 0 | 1, t: number): number => {
      const [p, q, r, s] = [a[axis], b[axis], c[axis], d[axis]];
      return 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t ** 2 + (3 * q - p - 3 * r + s) * t ** 3);
    };
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      line.push(straight ? [b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t] : [soft(0, t), soft(1, t)]);
    }
  }
  line.push(at(points.length - 1));
  return line;
}

export interface Root {
  line: readonly Point[];
  /** Its radius where it starts and where it ends. */
  wide: readonly [number, number];
  /** Along how many points it gets that wide, from a tip. */
  tip?: number;
  tones: Tones;
  span?: Span;
  /** All along it at once, from its middle out: what it says cannot be taken for something else meanwhile. */
  whole?: boolean;
}

/** A picture that knows when each of its pixels comes out, so that showing it grow costs no more than copying it. */
export class Growth {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint32Array;
  /** From 1, the first ones, to 255. 0 is that there is nothing. */
  readonly births: Uint8Array;

  constructor(width: number, height: number) {
    this.width = Math.ceil(width);
    this.height = Math.ceil(height);
    this.pixels = new Uint32Array(this.width * this.height);
    this.births = new Uint8Array(this.pixels.length);
  }

  /** `at`, from 0 to 1. What was already there does not wait for what goes over it. */
  dot(x: number, y: number, color: string, at = 0): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = y * this.width + x,
      birth = 1 + Math.round(between(at, 0, 1) * 254);
    this.pixels[i] = toPixel(color);
    this.births[i] = this.births[i] === 0 ? birth : Math.min(this.births[i], birth);
  }

  /** `late`: how much longer its border waits than its centre. */
  disc(cx: number, cy: number, r: number, color: string, at = 0, late = 0): void {
    const reach = r * r + 0.3;
    for (let y = Math.ceil(cy - r - 0.5); y <= cy + r + 0.5; y++)
      for (let x = Math.ceil(cx - r - 0.5); x <= cx + r + 0.5; x++) {
        const far = (x - cx) ** 2 + (y - cy) ** 2;
        if (far <= reach) this.dot(x, y, color, at + (late * far) / reach);
      }
  }

  /** A root, a stalk or the stroke of a letter, from its start. */
  root({ line, wide, tones, tip = 0, span: [from, to] = WHOLE, whole = false }: Root): this {
    const each = whole ? 0 : (to - from) / line.length,
      late = whole ? to - from : POINTED * each;
    const radius = (i: number): number =>
      Math.max(
        0.5,
        (wide[0] + ((wide[1] - wide[0]) * i) / line.length + Math.sin(i * 0.37) * 0.22) *
          (i < tip ? Math.sqrt(i / tip) : 1),
      );
    const pass = (color: string, more: number, part: number, off: number): void =>
      line.forEach(([x, y], i) => {
        const r = radius(i);
        this.disc(x - r * off, y - r * off * 1.2, r * part + more, color, from + i * each, late);
      });
    pass(INK, 1, 1, 0);
    pass(tones[0], 0, 1, 0);
    pass(tones[1], 0, 0.72, 0.18);
    if (wide[0] < 1.5) return this;
    pass(tones[2], 0, 0.34, 0.34);
    // Its grain.
    line.forEach(([x, y], i) => {
      const r = radius(i);
      if (i > 2 && Math.sin(i * 0.31) > 0.55)
        this.dot(Math.round(x - r * 0.5), Math.round(y - r * 0.6), tones[3], from + i * each);
    });
    return this;
  }

  /** A pointed leaf, from its stalk. The angle, in radians. */
  leaf(x: number, y: number, angle: number, long: number, tones: Tones, [from, to]: Span = WHOLE): this {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    for (const more of [1, 0])
      for (let i = 0; i <= long; i += 0.5) {
        const half = long * 0.3 * Math.sin(Math.PI * (i / long) ** 0.72) + more;
        for (let j = -half; j <= half; j += 0.5) {
          const shine = j < 0 && i > long * 0.35 && i < long * 0.7 && j > -half + 0.7;
          const tone = Math.abs(j) < 0.5 ? tones[0] : j > 0 ? tones[1] : shine ? tones[3] : tones[2];
          const at = from + ((to - from) * i) / long;
          this.dot(Math.round(x + c * i - s * j), Math.round(y + s * i + c * j), more ? INK : tone, at);
        }
      }
    return this;
  }

  /** It opens from its middle. `heart`: the colour of that one. */
  flower(
    cx: number,
    cy: number,
    radius: number,
    { petals, tones, heart, span: [from, to] = WHOLE }: { petals: number; tones: Tones; heart: string; span?: Span },
  ): this {
    const R = Math.ceil(radius) + 1;
    /** How far out of the middle that point is: from 1 on, it is out of the flower. */
    const reach = (x: number, y: number): number => {
      const lobe = Math.abs(Math.cos(((Math.atan2(y, x) + 0.3) * petals) / 2)) ** 0.85;
      return Math.hypot(x, y) / (radius * (0.42 + 0.58 * lobe));
    };
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        const k = reach(x, y),
          far = Math.hypot(x, y) / radius;
        const beside = [reach(x - 1, y), reach(x + 1, y), reach(x, y - 1), reach(x, y + 1)];
        if (k > 1 && Math.min(...beside) > 1) continue;
        let tone: string = INK;
        if (k <= 1 && far < 0.34) tone = far < 0.24 ? heart : tones[0];
        else if (k <= 1) {
          const light = 0.5 - (x + y) / (radius * 4) + (k - 0.5) * 0.7;
          tone = tones[between(Math.floor(light * 3.2), 0, 3)];
        }
        this.dot(Math.round(cx + x), Math.round(cy + y), tone, from + (to - from) * Math.min(1, far));
      }
    return this;
  }

  /** Rows of letters separated by spaces, with a dot where there is nothing. */
  stamp(rows: string, x: number, y: number, colors: Readonly<Record<string, string>>, at = 0): this {
    rows
      .trim()
      .split(/\s+/)
      .forEach((row, dy) =>
        Array.from(row).forEach((letter, dx) => {
          if (letter !== '.') this.dot(x + dx, y + dy, colors[letter], at);
        }),
      );
    return this;
  }

  /** Over itself in ink, which goes out of it that much, in a picture with as much more at each side. */
  inInk(out: number): Growth {
    const more = Math.ceil(out),
      all = new Growth(this.width + 2 * more, this.height + 2 * more);
    const each = (put: (x: number, y: number, i: number) => void): void =>
      this.pixels.forEach((pixel, i) => {
        if (pixel !== 0) put((i % this.width) + more, Math.floor(i / this.width) + more, i);
      });
    each((x, y) => all.disc(x, y, out, INK));
    each((x, y, i) => (all.pixels[y * all.width + x] = this.pixels[i]));
    return all;
  }

  /** What is out at that moment, from 0 to 1, as the pixels of a canvas of its size. */
  show(t: number, on: Uint32Array): void {
    const until = t * 255,
      { pixels, births } = this;
    for (let i = 0; i < pixels.length; i++) on[i] = births[i] <= until ? pixels[i] : 0;
  }
}
