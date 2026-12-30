import { dice, sheet, type Img } from './common.ts';

/** Colours of a thread, by the letter with which the patterns name it. From the palette of the game. */
export const THREADS: Readonly<Record<string, string>> = {
  r: '#dd3f55',
  R: '#9c2450',
  d: '#5a1540',
  o: '#f4683d',
  O: '#ffb465',
  y: '#f6c85a',
  Y: '#ffeb9c',
  a: '#d9943f',
  A: '#a5613a',
  g: '#55993f',
  G: '#2b6b48',
  l: '#9cc94c',
  L: '#e0ee85',
  e: '#1c3f48',
  b: '#6d74c4',
  B: '#44418c',
  c: '#86c8ff',
  i: '#c9ecf5',
  u: '#2f4fa8',
  v: '#76408c',
  V: '#48265f',
  w: '#fff4d0',
  W: '#efd9ae',
  k: '#1d1230',
  p: '#d0719a',
  P: '#f7b8c4',
  t: '#3f7070',
  T: '#64967b',
  h: '#97bd8c',
  n: '#96694a',
  N: '#64403c',
  m: '#87616b',
  s: '#767089',
  S: '#e8e4f0',
};
const rgb = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toward = (a: readonly number[], b: readonly number[], t: number): number =>
  ((255 << 24) |
    (Math.round(a[2] + (b[2] - a[2]) * t) << 16) |
    (Math.round(a[1] + (b[1] - a[1]) * t) << 8) |
    Math.round(a[0] + (b[0] - a[0]) * t)) >>>
  0;
const INK = rgb('#1d1230'),
  SUN = rgb('#fff4d0');
/** Shade, body and light of each thread. */
const shades = new Map<string, [number, number, number, number]>();
function shadesOf(hex: string): [number, number, number, number] {
  let s = shades.get(hex);
  if (!s) {
    const c = rgb(hex);
    shades.set(hex, (s = [toward(c, INK, 0.42), toward(c, INK, 0.16), toward(c, c, 0), toward(c, SUN, 0.34)]));
  }
  return s;
}

export type Weave = 'linen' | 'indigo' | 'red' | 'gold';
const WEAVES: Readonly<Record<Weave, readonly string[]>> = {
  linen: ['#d3b48c', '#e6cda2', '#efd9ae', '#f7e6c0'],
  indigo: ['#1a1433', '#241c45', '#2b2352', '#342b60'],
  red: ['#7c1c40', '#8f2248', '#9c2450', '#a82d57'],
  gold: ['#c9853a', '#e0a448', '#eeb851', '#f6c85a'],
};
const weaves = Object.fromEntries(
  Object.entries(WEAVES).map(([k, v]) => [k, v.map((h) => toward(rgb(h), rgb(h), 0))]),
) as Record<Weave, number[]>;

/** Three by three: two threads that cross. Which of the four shades each point has. */
const CROSS: Readonly<Record<number, readonly number[]>> = {
  2: [3, 1, 1, 2],
  3: [3, 0, 2, 1, 3, 1, 2, 0, 1],
  4: [3, 2, 0, 2, 2, 3, 2, 0, 0, 2, 3, 1, 2, 0, 1, 2],
  5: [3, 3, 0, 1, 2, 3, 3, 1, 2, 1, 0, 2, 3, 2, 0, 1, 2, 2, 3, 1, 2, 1, 0, 1, 2],
  6: [3, 3, 1, 0, 1, 2, 3, 3, 2, 1, 2, 1, 1, 2, 3, 3, 1, 0, 0, 1, 3, 3, 2, 1, 1, 2, 1, 2, 3, 1, 2, 1, 0, 1, 1, 2],
};

/** What is embroidered on a cloth: a colour for each stitch, or nothing. */
export class Pattern {
  readonly w: number;
  readonly h: number;
  readonly cells: (string | null)[];
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.cells = Array.from({ length: w * h }, () => null);
  }
  dot(x: number, y: number, color: string | null): this {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y * this.w + x] = color && (THREADS[color] ?? color);
    return this;
  }
  /** Rows of letters, with a dot where there is nothing. `only`: all of it with that thread. */
  stamp(rows: string, x: number, y: number, only?: string): this {
    rows
      .trim()
      .split(/\s+/)
      .forEach((row, dy) => Array.from(row).forEach((c, dx) => c !== '.' && this.dot(x + dx, y + dy, only ?? c)));
    return this;
  }
  /** A drawing of the game, stitch by pixel. Without its contour, if asked: on a dark cloth it only gets it dirty. */
  image(
    img: Img | null,
    x: number,
    y: number,
    { flip = false, only, bare = false }: { flip?: boolean; only?: string; bare?: boolean } = {},
  ): this {
    if (!img) return this;
    const { data } = img.getContext('2d')!.getImageData(0, 0, img.width, img.height);
    for (let v = 0; v < img.height; v++)
      for (let u = 0; u < img.width; u++) {
        const i = (v * img.width + (flip ? img.width - 1 - u : u)) * 4;
        if (data[i + 3] < 140) continue;
        if (bare && data[i] + data[i + 1] + data[i + 2] < 120) continue;
        this.dot(
          x + u,
          y + v,
          only ?? `#${((1 << 24) | (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]).toString(16).slice(1)}`,
        );
      }
    return this;
  }
  /** Returns how wide it is. */
  text(
    text: string,
    font: string,
    size: number,
    x: number,
    y: number,
    color: string,
    at: 'left' | 'center' | 'right' = 'left',
    spacing = 0,
  ): number {
    const [, probe] = sheet(1, 1);
    probe.font = `${size}px ${font}`;
    probe.letterSpacing = `${spacing}px`;
    const wide = Math.ceil(probe.measureText(text).width) + 2 - Math.min(0, spacing);
    const [c, g] = sheet(wide, size * 2);
    g.font = probe.font;
    g.letterSpacing = probe.letterSpacing;
    g.fillStyle = '#fff';
    g.textBaseline = 'alphabetic';
    g.fillText(text, 1, Math.round(size * 1.3));
    const { data } = g.getImageData(0, 0, c.width, c.height);
    let left = 1e4,
      right = 0;
    for (let i = 3; i < data.length; i += 4)
      if (data[i] > 120) {
        const u = ((i - 3) / 4) % c.width;
        left = Math.min(left, u);
        right = Math.max(right, u);
      }
    const width = right - left + 1;
    const from = Math.round(at === 'left' ? x : at === 'center' ? x - width / 2 : x - width) - left;
    for (let v = 0; v < c.height; v++)
      for (let u = 0; u < c.width; u++)
        if (data[(v * c.width + u) * 4 + 3] > 120) this.dot(from + u, y + v - Math.round(size * 1.3), color);
    return width;
  }
  /** Running stitch along its edge. */
  hem(color: string, inset = 1, on = 2, off = 1): this {
    const { w, h } = this;
    const line = (n: number, put: (i: number) => void): void => {
      for (let i = 0; i < n; i++) if (i % (on + off) < on) put(i);
    };
    line(w - inset * 2, (i) => this.dot(inset + i, inset, color).dot(inset + i, h - 1 - inset, color));
    line(h - inset * 2, (i) => this.dot(inset, inset + i, color).dot(w - 1 - inset, inset + i, color));
    return this;
  }
  /** Something that repeats, from side to side. */
  frieze(rows: string, y: number, from = 0, to = this.w, shift = 0): this {
    const list = rows.trim().split(/\s+/);
    for (let x = from; x < to; x++)
      list.forEach((row, dy) => {
        const c = row[(((x - from + shift) % row.length) + row.length) % row.length];
        if (c !== '.') this.dot(x, y + dy, c);
      });
    return this;
  }
}

export interface Cut {
  w: number;
  h: number;
  /** CSS pixels of a stitch. */
  p?: number;
  weave?: Weave;
  /** Which sides are torn, in stitches at most. */
  torn?: { left?: number; right?: number; top?: number; bottom?: number };
  /** Threads that hang from its lower edge. */
  fringe?: number;
}

/** A piece of cloth that is embroidered little by little, on a canvas of its own. */
export class Cloth {
  readonly el: Img;
  readonly w: number;
  readonly h: number;
  readonly p: number;
  private readonly g: CanvasRenderingContext2D;
  private readonly img: ImageData;
  private readonly px: Uint32Array;
  private readonly there: Uint8Array;
  private now: (string | null)[];
  private want: (string | null)[];
  private queue: { i: number; at: number }[] = [];
  private head = 0;
  private time = 0;
  private weave: Weave;
  private dyed: { to: Weave; at: number } | null = null;
  /** The last stitch that was made, for the needle. */
  needle: { x: number; y: number } | null = null;

  constructor({ w, h, p = 3, weave = 'linen', torn = {}, fringe = 0 }: Cut) {
    this.w = w;
    this.h = h;
    this.p = p;
    this.weave = weave;
    [this.el, this.g] = sheet(w * p, h * p);
    Object.assign(this.el.style, { width: `${w * p}px`, height: `${h * p}px` });
    this.img = this.g.createImageData(w * p, h * p);
    this.px = new Uint32Array(this.img.data.buffer);
    this.now = Array.from({ length: w * h }, () => null);
    this.want = this.now.slice();
    this.there = new Uint8Array(w * h);
    const bite = (n: number, i: number, k: number): number =>
      Math.floor(dice(i, k) * dice(i >> 2, k, 5) * (n + 1) * 1.4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const { left = 0, right = 0, top = 0, bottom = 0 } = torn;
        const low = h - 1 - fringe;
        let yes =
          x >= bite(left, y, 1) &&
          x <= w - 1 - bite(right, y, 2) &&
          y >= bite(top, x, 3) &&
          y <= low - bite(bottom, x, 4);
        // Without its corners.
        if ((x === 0 || x === w - 1) && (y === 0 || y === low)) yes = false;
        if (fringe && y > low)
          yes = x % 2 === 0 && x > 0 && x < w - 1 && y - low <= fringe - Math.floor(dice(x, 9) * fringe * 0.6);
        this.there[y * w + x] = yes ? 1 : 0;
      }
    this.paintAll();
  }

  private paint(i: number): void {
    const { w, p, px, there } = this;
    const x = i % w,
      y = (i - x) / w;
    const at = (y * p * w + x) * p;
    const color = there[i] ? this.now[i] : null;
    if (color) {
      const s = shadesOf(color),
        cross = CROSS[p];
      for (let v = 0; v < p; v++) for (let u = 0; u < p; u++) px[at + v * w * p + u] = s[cross[v * p + u]];
      return;
    }
    const f = weaves[this.weave];
    // Light and shade of its folds, and the hole between four threads.
    const fold =
      Math.sin(x * 0.085 + Math.sin(y * 0.021) * 1.3) + ((x + y) % 2 ? 0.16 : -0.16) + (x % 2 && y % 2 ? 0.1 : 0);
    const base = fold > 0.86 ? 3 : fold < -0.94 ? 1 : 2;
    const edge = y + 1 >= this.h || !there[i + w] || y === 0;
    for (let v = 0; v < p; v++)
      for (let u = 0; u < p; u++)
        px[at + v * w * p + u] = !there[i]
          ? 0
          : f[
              edge
                ? 0
                : u === p - 1 && v === p - 1
                  ? Math.max(0, base - 2)
                  : (x + y) % 2 === 0 && u === 0 && v === 0
                    ? Math.min(3, base + 1)
                    : base
            ];
  }
  paintAll(): void {
    for (let i = 0; i < this.now.length; i++) this.paint(i);
    this.g.putImageData(this.img, 0, 0);
  }

  /** Another colour of cloth, that goes up from below as when it is dyed. */
  dye(to: Weave, now = false): void {
    if (this.weave === to && !this.dyed) return;
    this.weave = to;
    if (now) this.paintAll();
    else this.dyed = { to, at: this.time };
  }

  /** What has to be on it. Only what changes is sewn, in as many seconds. */
  sew(pattern: Pattern, seconds = 0, delay = 0): void {
    this.want = pattern.cells.slice();
    const changes: number[] = [];
    // As by hand: some rows at a time, and back.
    const BAND = 9;
    for (let band = 0; band * BAND < this.h; band++) {
      const cols = Array.from({ length: this.w }, (_, x) => (band % 2 ? this.w - 1 - x : x));
      for (const x of cols)
        for (let y = band * BAND; y < Math.min(this.h, (band + 1) * BAND); y++) {
          const i = y * this.w + x;
          if (this.want[i] !== this.now[i]) changes.push(i);
        }
    }
    this.head = 0;
    const step = changes.length ? seconds / changes.length : 0;
    this.queue = changes.map((i, n) => ({ i, at: this.time + delay + n * step }));
    if (seconds === 0 && delay === 0) this.finish();
  }
  finish(): void {
    for (; this.head < this.queue.length; this.head++) {
      const { i } = this.queue[this.head];
      this.now[i] = this.want[i];
      this.paint(i);
    }
    this.queue = [];
    this.head = 0;
    this.needle = null;
    this.g.putImageData(this.img, 0, 0);
  }
  get busy(): boolean {
    return this.head < this.queue.length;
  }

  step(dt: number): void {
    this.time += dt;
    let dirty = false;
    while (this.head < this.queue.length && this.queue[this.head].at <= this.time) {
      const { i } = this.queue[this.head++];
      this.now[i] = this.want[i];
      this.paint(i);
      this.needle = { x: (i % this.w) * this.p, y: Math.floor(i / this.w) * this.p };
      dirty = true;
    }
    if (this.queue.length > 0 && this.head >= this.queue.length) {
      this.queue = [];
      this.head = 0;
      this.needle = null;
    }
    if (this.dyed) {
      const k = (this.time - this.dyed.at) / 0.9;
      const from = Math.floor(this.h * (1 - k));
      for (let i = Math.max(0, from) * this.w; i < this.now.length; i++)
        if (k >= 1 || dice(i, 3) < k * 1.4 || Math.floor(i / this.w) > from + 4) this.paint(i);
      if (k >= 1) this.dyed = null;
      dirty = true;
    }
    if (dirty) this.g.putImageData(this.img, 0, 0);
  }
}
