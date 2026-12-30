import { clamp, dice, ease, sheet, type Img } from './common.ts';

// Prototype of the interface (#149). The brush of the second style: roots that grow, leaves, flowers and letters.
// Everything is in pixels as big as those of the world.

export const INK = '#1d1230';
export type Bark = readonly [shade: string, body: string, light: string, shine: string];
export const BARK: Bark = ['#3a2233', '#64403c', '#96694a', '#c69a66'];
export const VINE: Bark = ['#1c3f48', '#2b6b48', '#55993f', '#9cc94c'];
export const DRY: Bark = ['#33223f', '#573c4e', '#87616b', '#c39d84'];
export const LIFE: Bark = ['#5a1540', '#9c2450', '#dd3f55', '#ff7a63'];
export const FOOD: Bark = ['#7a3d2c', '#bf6f28', '#efad34', '#fddb5e'];
export const HURT: Bark = ['#5a2134', '#9c3a30', '#db6628', '#f9963a'];
const LEAVES = ['#1c3f48', '#2b6b48', '#55993f', '#9cc94c'];

type P = readonly [x: number, y: number];
type G = CanvasRenderingContext2D;

export function disc(g: G, x: number, y: number, r: number): void {
  if (r <= 0.55) {
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
    return;
  }
  const top = Math.ceil(y - r),
    low = Math.floor(y + r);
  for (let v = top; v <= low; v++) {
    const half = Math.sqrt(Math.max(0, r * r - (v - y) ** 2));
    const left = Math.round(x - half);
    g.fillRect(left, v, Math.max(1, Math.round(x + half) - left + 1), 1);
  }
}

/** Points one pixel apart along a soft line through all of those, or a straight one. */
export function path(points: readonly P[], sharp = false): P[] {
  const out: P[] = [];
  const at = (i: number): P => points[clamp(i, 0, points.length - 1)];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 1.15));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      if (sharp) {
        out.push([b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t]);
        continue;
      }
      const f = (p: number, q: number, r: number, s: number): number =>
        0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
      out.push([f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1])]);
    }
  }
  out.push(at(points.length - 1));
  return out;
}

export interface Sprout {
  /** How far along it, from 0 to 1. */
  at: number;
  side: 1 | -1;
  size: number;
  flower?: readonly string[];
}
export interface RootCut {
  points: readonly P[];
  /** Its radius where it starts and where it ends. */
  wide: readonly [number, number];
  bark?: Bark;
  sprouts?: readonly Sprout[];
  sharp?: boolean;
  /** Bends of its own. */
  knots?: number;
  seed?: number;
  /** It starts thin, as what comes from under something. */
  thin?: boolean;
}

/** A root, a stalk or the stroke of a letter. */
export class Root {
  readonly line: P[];
  readonly wide: readonly [number, number];
  bark: Bark;
  sprouts: readonly Sprout[];
  constructor({ points, wide, bark = BARK, sprouts = [], sharp = false, knots = 0, seed = 1, thin = false }: RootCut) {
    this.thin = thin;
    let line = path(points, sharp);
    if (knots > 0)
      line = line.map(([x, y], i) => {
        const k = Math.min(1, i / 8, (line.length - 1 - i) / 8) * knots;
        return [
          x + Math.sin(i * 0.11 + seed) * k,
          y + (Math.sin(i * 0.083 + seed * 2) + Math.sin(i * 0.19 + seed) * 0.5) * k,
        ];
      });
    this.line = line;
    this.wide = wide;
    this.bark = bark;
    this.sprouts = sprouts;
  }
  get length(): number {
    return this.line.length;
  }
  private readonly thin: boolean;
  private radius(i: number, n: number): number {
    const t = i / Math.max(1, this.line.length - 1);
    const r = this.wide[0] + (this.wide[1] - this.wide[0]) * t + Math.sin(i * 0.37) * 0.22;
    return Math.max(0.5, r * Math.min(1, 0.25 + (n - i) / 9, this.thin ? 0.2 + i / 46 : 1));
  }
  /** `grown`: from 0 to 1. `full`: how far its colour reaches, and from there on it is dry. */
  paint(
    g: G,
    grown: number,
    { full = 1, contour = true, dry = DRY }: { full?: number; contour?: boolean; dry?: Bark } = {},
  ): void {
    const n = Math.round(this.line.length * clamp(grown));
    if (n < 1) return;
    const until = full * this.line.length;
    if (contour) {
      g.fillStyle = INK;
      for (let i = 0; i < n; i++) disc(g, this.line[i][0], this.line[i][1], this.radius(i, n) + 1);
    }
    for (let layer = 0; layer < 3; layer++) {
      let color = '';
      for (let i = 0; i < n; i++) {
        const r = this.radius(i, n);
        const next = (i <= until ? this.bark : dry)[layer];
        if (layer === 2 && r < 1) continue;
        if (next !== color) g.fillStyle = color = next;
        const [x, y] = this.line[i];
        if (layer === 0) disc(g, x, y, r);
        else if (layer === 1) disc(g, x - r * 0.18, y - r * 0.22, r * 0.72);
        else disc(g, x - r * 0.34, y - r * 0.42, r * 0.34);
      }
    }
    if (this.wide[0] >= 2.4) {
      g.fillStyle = this.bark[3];
      for (let i = 3; i < Math.min(n, until); i += 1)
        if (Math.sin(i * 0.31) > 0.55)
          g.fillRect(
            Math.round(this.line[i][0] - this.radius(i, n) * 0.5),
            Math.round(this.line[i][1] - this.radius(i, n) * 0.6),
            1,
            1,
          );
    }
    for (const s of this.sprouts) {
      const i = Math.floor(s.at * (this.line.length - 1));
      const k = clamp((n - i) / 26);
      if (k <= 0) continue;
      const [x, y] = this.line[i],
        [u, v] = this.line[Math.min(this.line.length - 1, i + 3)];
      const angle = Math.atan2(v - y, u - x) + s.side * 1.0;
      const r = this.radius(i, n);
      const from: P = [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
      if (s.flower) blossom(g, from[0] + Math.cos(angle) * 2, from[1] + Math.sin(angle) * 2, s.size, ease(k), s.flower);
      else leaf(g, from[0], from[1], angle, s.size * ease(k));
    }
  }
  /** Its sap: a light that runs along it. `at` in pixels. */
  sap(g: G, at: number, long: number, color: string, wide = 1): void {
    g.fillStyle = color;
    for (let i = Math.max(0, Math.floor(at - long)); i < Math.min(this.line.length, at); i++) {
      const k = 1 - (at - i) / long;
      disc(g, this.line[i][0], this.line[i][1], wide * k);
    }
  }
}

/** A pointed leaf, from its stalk. */
export function leaf(g: G, x: number, y: number, angle: number, long: number, tones: readonly string[] = LEAVES): void {
  if (long < 1.5) return;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const wide = long * 0.3;
  const half = (t: number): number => wide * Math.sin(Math.PI * clamp(t) ** 0.72);
  for (const pass of [0, 1, 2]) {
    for (let i = 0; i <= long; i += 0.5) {
      const w = half(i / long) + (pass === 0 ? 1 : 0);
      for (let j = -w; j <= w; j += 0.5) {
        if (pass === 2 && !(j < -0.3 && j > -w + 0.7 && i > 1)) continue;
        const px = Math.round(x + c * i - s * j),
          py = Math.round(y + s * i + c * j);
        g.fillStyle =
          pass === 0
            ? INK
            : pass === 1
              ? Math.abs(j) < 0.5
                ? tones[0]
                : j > 0
                  ? tones[1]
                  : tones[2]
              : i > long * 0.35 && i < long * 0.7
                ? tones[3]
                : tones[2];
        g.fillRect(px, py, 1, 1);
      }
    }
  }
}

export const PINK = ['#8c3a6e', '#d0719a', '#f7b8c4', '#fff4d0'] as const;
export const GOLD = ['#a5613a', '#d9943f', '#f6c85a', '#ffeb9c'] as const;
export const RED = ['#8c1c3e', '#cf3339', '#f4683d', '#ffb465'] as const;
export const BLUE = ['#44418c', '#6d74c4', '#a6b4ee', '#e6ecff'] as const;
export const WHITE = ['#87616b', '#c39d84', '#efd9ae', '#fff4d0'] as const;

const cut = new Map<string, Img>();
/** A flower that opens, from a bud (0) to all of it (1). Its picture is kept. */
export function flower(radius: number, open: number, tones: readonly string[], petals = 7, heart = '#ffeb9c'): Img {
  const o = Math.round(clamp(open) * 12) / 12;
  const key = `${radius} ${o} ${tones[0]} ${petals} ${heart}`;
  const known = cut.get(key);
  if (known) return known;
  const R = Math.ceil(radius) + 2;
  const [c, g] = sheet(R * 2 + 1, R * 2 + 1);
  const reach = radius * (0.35 + 0.65 * o);
  const inside = (x: number, y: number): number => {
    const d = Math.hypot(x, y),
      a = Math.atan2(y, x) + 0.3;
    const lobe = Math.abs(Math.cos((a * petals) / 2)) ** (0.35 + o * 0.5);
    return d / (reach * (0.42 + 0.58 * lobe));
  };
  for (let y = -R; y <= R; y++)
    for (let x = -R; x <= R; x++) {
      const k = inside(x, y);
      if (k > 1) {
        if (inside(x - 1, y) <= 1 || inside(x + 1, y) <= 1 || inside(x, y - 1) <= 1 || inside(x, y + 1) <= 1) {
          g.fillStyle = INK;
          g.fillRect(x + R, y + R, 1, 1);
        }
        continue;
      }
      const d = Math.hypot(x, y) / reach,
        a = Math.atan2(y, x) + 0.3;
      const along = Math.abs(((((a * petals) / (Math.PI * 2)) % 1) + 1) % 1);
      const seam = Math.min(along, 1 - along);
      const core = 0.24 + (1 - o) * 0.1;
      let tone: string;
      if (d < core) tone = d < core * 0.6 && x + y < 1 ? '#fff4d0' : heart;
      else if (d < core + 0.1) tone = tones[0];
      else {
        const light = 0.5 - (x + y) / (reach * 4) + (k - 0.5) * 0.7 - (Math.abs(seam - 0.5) < 0.09 ? 0.35 : 0);
        tone = tones[clamp(Math.floor(light * 3.2), 0, 3)];
      }
      g.fillStyle = tone;
      g.fillRect(x + R, y + R, 1, 1);
    }
  cut.set(key, c);
  return c;
}
export function blossom(
  g: G,
  x: number,
  y: number,
  radius: number,
  open: number,
  tones: readonly string[],
  petals = 6,
): void {
  const img = flower(radius, open, tones, petals);
  g.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
}

/** A leaf as wide as what is written on it. */
export function plate(w: number, h: number, tones: readonly string[], seed = 0): Img {
  const [c, g] = sheet(w + 2, h + 2);
  const half = (u: number): number => {
    const t = u / w;
    const body = Math.min(1, Math.sin(Math.PI * clamp(t * 0.985 + 0.005)) * 2.1) ** 0.62;
    return (h / 2) * body - (dice(Math.floor(u / 5), seed) > 0.55 && u % 5 < 2 ? 1 : 0);
  };
  const inside = (x: number, y: number): boolean => x >= 0 && x < w && Math.abs(y - h / 2 + 0.5) <= half(x);
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) {
      if (!inside(x, y)) {
        if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) {
          g.fillStyle = INK;
          g.fillRect(x + 1, y + 1, 1, 1);
        }
        continue;
      }
      const v = y - h / 2 + 0.5;
      const vein = Math.abs(((x - Math.abs(v) * 0.9 + 400) % 17) - 8) < 0.6 && Math.abs(v) > 1;
      const edge = !inside(x, y + 1) || !inside(x + 1, y);
      const top = !inside(x, y - 1);
      g.fillStyle = edge
        ? tones[0]
        : top
          ? tones[3]
          : Math.abs(v) < 0.7 || vein
            ? (tones[4] ?? tones[0])
            : v < 0
              ? tones[2]
              : tones[1];
      g.fillRect(x + 1, y + 1, 1, 1);
    }
  return c;
}
export const DARK_LEAF = ['#1c2c47', '#1f3c4a', '#24484f', '#3f7070', '#1c3440'] as const;
export const LIT_LEAF = ['#1c3f48', '#2b6b48', '#357a4a', '#9cc94c', '#245a48'] as const;
export const RED_LEAF = ['#4a1138', '#7a1c3e', '#9c2450', '#ff7a63', '#6a1a3c'] as const;

let glows: Map<string, Img> | null = null;
/** Light that is added, in steps, as that of the night of the game. */
export function glow(g: G, x: number, y: number, r: number, color: string, alpha = 1): void {
  glows ??= new Map();
  const R = Math.max(2, Math.round(r));
  const key = `${R} ${color}`;
  let img = glows.get(key);
  if (!img) {
    const [c, p] = sheet(R * 2, R * 2);
    p.fillStyle = color;
    for (let v = 0; v < R * 2; v++)
      for (let u = 0; u < R * 2; u++) {
        const d = Math.hypot(u - R + 0.5, v - R + 0.5) / R;
        if (d >= 1) continue;
        const k = (1 - d) ** 2 * 5 + ((u + v) % 2 ? 0.25 : -0.25);
        const step = Math.floor(k) / 5;
        if (step <= 0) continue;
        p.globalAlpha = step * 0.55;
        p.fillRect(u, v, 1, 1);
      }
    glows.set(key, (img = c));
  }
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = alpha;
  g.drawImage(img, Math.round(x - R), Math.round(y - R));
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}

// ————— Letters —————

/** Strokes of each letter, in a box 14 high. The first number is how wide it is; `!` before a stroke: with corners. */
const LETTERS: Readonly<Record<string, string>> = {
  A: '10|!0,14 5,0 10,14|2.2,9.4 5,8.8 7.8,9.4',
  B: '9|0.4,0 0,7 0.4,14|0.4,0.2 6,0.4 8,3.4 5.6,6.4 0.6,6.8|4,6.8 8.4,8 9,10.6 6.6,13.7 0.4,14',
  C: '9.5|9.2,2.4 6,0 2,1.4 0,7 2,12.6 6,14 9.5,11.6',
  D: '9.5|0.4,0 0,7 0.4,14|0.4,0.2 6,1 9.5,7 6,13 0.4,14',
  E: '8.8|8.4,0.9 4.4,0 0.8,1 0,7 0.8,13 4.4,14 8.8,13|0.2,7 3.4,6.4 6.8,6.8',
  F: '8.4|8.4,0.6 4,0 0.6,0.9 0.2,7 0,14|0.2,7 3.4,6.4 6.6,6.8',
  G: '9.5|9.2,2.4 6,0 2,1.4 0,7 2,12.6 6,14 9,12 9.3,8.2 5.6,8',
  H: '9|0.3,0 0,7 0.3,14|9,0 9.2,7 8.8,14|0.2,7 4.6,6.3 9,6.9',
  I: '1.6|0.9,0 0.7,7 0.9,14',
  J: '6.6|6.2,0 6.4,8 5.2,12.8 2.6,14 0,12.2',
  K: '9|0.3,0 0,7 0.3,14|8.4,0 5,4.6 0.6,8|3.4,6.4 6,10 9,14',
  L: '8.2|0.6,0 0.2,7 0.6,13 4,14 8.2,13.2',
  M: '12|!0,14 0.8,0.4 6,9 11.2,0.4 12,14',
  N: '9.4|!0,14 0.2,0.3 9.2,13.7 9.4,0',
  O: '10|5,0 1.4,1.9 0,7 1.4,12.1 5,14 8.6,12.1 10,7 8.6,1.9 5,0',
  P: '8.6|0.4,0 0,7 0.4,14|0.4,0.2 5.8,0.5 8.6,4.2 5.8,7.8 0.4,8.2',
  Q: '10|5,0 1.4,1.9 0,7 1.4,12.1 5,14 8.6,12.1 10,7 8.6,1.9 5,0|6,10 8,13 10.4,14.6',
  R: '9|0.4,0 0,7 0.4,14|0.4,0.2 5.8,0.5 8.4,4 5.8,7.4 0.4,7.8|4,7.8 6.4,10.6 9,14',
  S: '8.8|8.4,2.2 5.4,0 1.6,1 0.7,3.9 4.4,6.8 8.3,9.8 7.7,12.9 4,14 0,12',
  T: '9.6|0,1 4.8,0 9.6,1|4.8,0.2 5,7 4.7,14',
  U: '9.4|0.2,0 0.1,8 1.5,12.8 4.7,14 7.9,12.8 9.3,8 9.2,0',
  V: '9.6|!0,0 4.8,14 9.6,0',
  W: '13|!0,0 3,14 6.5,4 10,14 13,0',
  X: '9|!0.2,0 9,14|!8.8,0 0,14',
  Y: '9.4|!0,0 4.7,7.4 9.4,0|4.7,7.4 4.9,11 4.7,14',
  Z: '9|!0.4,0.4 8.8,0.4 0.2,13.6 9,13.6',
  0: '8.6|4.3,0 1.1,2 0,7 1.1,12 4.3,14 7.5,12 8.6,7 7.5,2 4.3,0',
  1: '4.4|0,3 2.6,1.6 4,0 4,7 4,14',
  2: '8.2|0.4,3 2.4,0.3 5.8,0.2 7.8,3 6.6,6.8 0.3,13.6 4,13.8 8.2,13.4',
  3: '8|0.4,1.6 4,0 7.4,1.6 7,5 3.4,6.6|3.4,6.6 7.4,7.8 8,11 5,14 0,12.6',
  4: '9|7,14 6.8,7 6.8,0 3,5.6 0,9.6 4,10 9,9.7',
  5: '8|7.6,0.4 1.4,0.5 0.8,6 4.4,5.4 7.8,8 7.4,12.2 3.8,14 0,12.4',
  6: '8.2|7.2,1 3.8,1.6 0.6,6.6 0.6,11.6 4,14 7.8,11.8 7.4,7.8 4,6.6 0.8,8.8',
  7: '8|0.2,0.6 7.8,0.4 5,7 3,14',
  8: '8.2|4,6.4 1,4.6 1.2,1.2 4.1,0 7,1.2 7.2,4.6 4,6.4 0.4,9 0.8,12.8 4.1,14 7.4,12.8 7.8,9 4,6.4',
  9: '8.2|7.6,5.2 4.2,7.4 0.8,5.8 0.6,2 4,0 7.4,1.8 7.8,6 6.4,11.4 3,14',
  '!': '1.6|0.8,0 0.8,5 0.8,9|0.8,13 0.8,14',
  '¡': '1.6|0.8,5 0.8,10 0.8,14|0.8,0 0.8,1',
  ':': '1.6|0.8,4 0.8,5|0.8,12 0.8,13',
  '·': '2|0.8,7 1.4,7',
  '-': '5|0,7.4 5,7',
  ' ': '4.6|',
};
const MARKS: Readonly<Record<string, string>> = {
  '\u0301': '3.8,-2.4 6.4,-5',
  '\u0303': '1.4,-2.6 3.4,-4.4 5.8,-2.8 8,-4.6',
  '\u0308': '3,-3 3.2,-3|7,-3 7.2,-3',
};

/** A word made of roots. */
export class Word {
  readonly width: number;
  readonly strokes: { root: Root; from: number; long: number }[] = [];
  /** `size`: of a unit of the letters, which are 14 high. */
  constructor(
    text: string,
    x: number,
    y: number,
    size: number,
    {
      bark = BARK,
      wide = 2.4,
      sprouts = true,
      at = 'center',
      seed = 3,
    }: { bark?: Bark; wide?: number; sprouts?: boolean; at?: 'center' | 'left'; seed?: number } = {},
  ) {
    const glyphs: { strokes: string[]; w: number }[] = [];
    for (const c of text.toUpperCase().normalize('NFD')) {
      if (c in MARKS) {
        glyphs.at(-1)?.strokes.push(...MARKS[c].split('|'));
        continue;
      }
      const known = LETTERS[c];
      if (!known) continue;
      const [w, ...strokes] = known.split('|');
      glyphs.push({ strokes: strokes.filter(Boolean), w: Number(w) });
    }
    const GAP = 3.1 + (wide / size) * 0.5;
    this.width = (glyphs.reduce((n, { w }) => n + w + GAP, 0) - GAP) * size;
    let left = at === 'center' ? x - this.width / 2 : x;
    glyphs.forEach(({ strokes, w }, i) => {
      strokes.forEach((stroke, k) => {
        const sharp = stroke.startsWith('!');
        const points = stroke
          .replace('!', '')
          .split(' ')
          .map((p) => p.split(',').map(Number))
          .map(([u, v]): P => [left + u * size, y + v * size]);
        const d = (n: number): number => dice(i, k, seed + n);
        const grows: Sprout[] = [];
        if (sprouts && points.length > 1) {
          if (d(1) > 0.35)
            grows.push({ at: 0.04 + d(2) * 0.12, side: d(3) > 0.5 ? 1 : -1, size: size * (1.7 + d(4) * 1.1) });
          if (d(5) > 0.45)
            grows.push({ at: 0.86 + d(6) * 0.12, side: d(7) > 0.5 ? 1 : -1, size: size * (1.7 + d(8) * 1.2) });
          if (d(9) > 0.8) grows.push({ at: 0.98, side: 1, size: size * 1.25, flower: PINK });
        }
        const root = new Root({
          points,
          wide: [wide, wide * (points.length > 3 ? 0.8 : 0.72)],
          bark,
          sharp,
          sprouts: grows,
        });
        this.strokes.push({ root, from: i * 0.055 + k * 0.1, long: 0.45 });
      });
      left += (w + GAP) * size;
    });
  }
  /** `t`, from 0 to 1, of all the word. */
  paint(g: G, t: number): void {
    const end = Math.max(...this.strokes.map(({ from, long }) => from + long), 0.1);
    const now = t * end;
    for (const { root, from, long } of this.strokes) root.paint(g, ease((now - from) / long));
  }
  /** Its light, in the middle of each stroke. */
  shine(g: G, t: number, time: number, color = '#ffeb9c', soft = '#f4683d'): void {
    const end = Math.max(...this.strokes.map(({ from, long }) => from + long), 0.1);
    const now = t * end;
    this.strokes.forEach(({ root, from, long }, k) => {
      const n = Math.floor(root.length * ease((now - from) / long));
      for (let i = 0; i < n; i++) {
        const [x, y] = root.line[i];
        const wave = Math.sin(i * 0.16 - time * 5 + k);
        if (wave < -0.35) continue;
        g.fillStyle = wave > 0.45 ? color : soft;
        g.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    });
  }
}
