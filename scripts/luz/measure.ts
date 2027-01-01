import { SIGHT_NAMES, distance, labOf, type Lab, type Sight } from './color.ts';
import { colorAt, type Picture } from './picture.ts';

export interface Body {
  x: number;
  y: number;
  /** Of the disc its drawing fills. */
  radius: number;
  /** From its feet up to the lowest part of the drawing. */
  lift: number;
}

const median = (values: readonly number[]): number => {
  const sorted = values.toSorted((a, b) => a - b),
    half = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(half)] : (sorted[half - 1] + sorted[half]) / 2;
};
const middle = (colors: readonly Lab[]): Lab => [
  median(colors.map((c) => c[0])),
  median(colors.map((c) => c[1])),
  median(colors.map((c) => c[2])),
];
const mean = (colors: readonly Lab[]): Lab => [
  colors.reduce((n, c) => n + c[0], 0) / colors.length,
  colors.reduce((n, c) => n + c[1], 0) / colors.length,
  colors.reduce((n, c) => n + c[2], 0) / colors.length,
];

/** Calls with every unit between two distances of a point, all of them inside the picture. */
function eachAround(
  p: Picture,
  cx: number,
  cy: number,
  from: number,
  to: number,
  visit: (x: number, y: number) => void,
) {
  for (let y = Math.max(p.y, Math.floor(cy - to)); y < Math.min(p.y + p.height, cy + to); y++)
    for (let x = Math.max(p.x, Math.floor(cx - to)); x < Math.min(p.x + p.width, cx + to); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d >= from && d < to) visit(x, y);
    }
}

/** Colours change little from one unit to the next, and there are few of them: each one is worked out once. */
export class Seen {
  private readonly known = new Map<number, Lab>();
  readonly picture: Picture;
  private readonly sight: Sight;

  constructor(picture: Picture, sight: Sight) {
    this.picture = picture;
    this.sight = sight;
  }

  at(x: number, y: number): Lab {
    const rgb = colorAt(this.picture, x, y);
    const key = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
    let lab = this.known.get(key);
    if (!lab) this.known.set(key, (lab = labOf(rgb, this.sight)));
    return lab;
  }
}

/**
 * How much a body stands out: the lighter half of its disc against the ring of background around it. The lighter half,
 * because the outline is as dark as the night.
 */
function standsOut(seen: Seen, cx: number, cy: number, radius: number): number {
  const around: Lab[] = [];
  eachAround(seen.picture, cx, cy, radius + 7, radius + 13, (x, y) => around.push(seen.at(x, y)));
  return distance(lighterHalf(seen, { x: cx, y: cy, radius }), middle(around));
}
type Place = Record<'x' | 'y' | 'radius', number>;
function lighterHalf(seen: Seen, { x: cx, y: cy, radius }: Place): Lab {
  const disc: Lab[] = [];
  eachAround(seen.picture, cx, cy, 0, radius, (x, y) => disc.push(seen.at(x, y)));
  const half = median(disc.map((c) => c[0]));
  return mean(disc.filter((c) => c[0] >= half));
}

/** What is drawn is about 100 ms behind the server: looks for the body around the place that the server gives. */
function found(normal: Seen, { x: cx, y, radius, lift }: Body): Place {
  const cy = y + 4 - radius - lift;
  let best = { x: cx, y: cy, value: -1 };
  for (let dx = -8; dx <= 8; dx += 2)
    for (let dy = -8; dy <= 8; dy += 2) {
      const value = standsOut(normal, cx + dx, cy + dy, radius);
      if (value > best.value) best = { x: cx + dx, y: cy + dy, value };
    }
  return { x: best.x, y: best.y, radius };
}

/** How much the colour of a body differs from that of the most similar of the others, all of them in the picture. */
export function apart(picture: Picture, body: Body, others: readonly Body[]): Record<Sight, number> {
  const normal = new Seen(picture, 'normal');
  const [own, ...rest] = [body, ...others].map((one) => found(normal, one));
  const under = (sight: Sight): number => {
    const seen = new Seen(picture, sight),
      color = lighterHalf(seen, own);
    return Math.min(...rest.map((one) => distance(color, lighterHalf(seen, one))));
  };
  return Object.fromEntries(SIGHT_NAMES.map((sight) => [sight, under(sight)])) as Record<Sight, number>;
}

/** Under this it is hard to see. */
export const HARD = 20;

/** From the centre of a player to the furthest of their drawing. */
const BODY = 22;

export interface Legibility {
  median: number;
  /** How many are hard to see, and of how many. */
  hard: number;
  of: number;
}

/** Whether the interface covers that point of the screen, in units from its corner at 1280x720. */
const underHud = (x: number, y: number): boolean => (x > 165 && x < 475 && y < 42) || (x > 225 && x < 415 && y > 298);

/** Of the bodies the player can see whole. */
export function legibility(picture: Picture, bodies: readonly Body[]): Record<Sight, Legibility> {
  const normal = new Seen(picture, 'normal');
  const places = bodies.flatMap((b) => {
    const cx = b.x,
      cy = b.y + 4 - b.radius - b.lift;
    const sx = cx - picture.x,
      sy = cy - picture.y;
    if (sx < 25 || sx > picture.width - 25 || sy < 28 || sy > 310) return [];
    if (underHud(b.x - picture.x, b.y - picture.y)) return [];
    return [found(normal, b)];
  });
  const under = (sight: Sight): Legibility => {
    const seen = new Seen(picture, sight);
    const values = places.map((p) => standsOut(seen, p.x, p.y, p.radius));
    return { median: median(values), hard: values.filter((v) => v < HARD).length, of: values.length };
  };
  return Object.fromEntries(SIGHT_NAMES.map((sight) => [sight, under(sight)])) as Record<Sight, Legibility>;
}

/**
 * How much the outermost line of whoever stands there differs from the floor under it. `bare` is the same place without
 * them: what is not equal in both is theirs.
 */
export function outline(picture: Picture, bare: Picture, x: number, y: number): Record<Sight, number> {
  const same = (px: number, py: number): boolean => {
    const [a, b] = [colorAt(picture, px, py), colorAt(bare, px, py)];
    return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  };
  const line: [number, number][] = [];
  eachAround(picture, x, y, 0, BODY, (px, py) => {
    if (!same(px, py) && [-1, 1].some((d) => same(px + d, py) || same(px, py + d))) line.push([px, py]);
  });
  const under = (sight: Sight): number => {
    const [seen, floor] = [new Seen(picture, sight), new Seen(bare, sight)];
    return median(line.map(([px, py]) => distance(seen.at(px, py), floor.at(px, py))));
  };
  return Object.fromEntries(SIGHT_NAMES.map((sight) => [sight, under(sight)])) as Record<Sight, number>;
}

/** An ellipse that lies on the floor. */
export interface Stain {
  x: number;
  y: number;
  rx: number;
  ry: number;
}
/**
 * How much what covers the floor differs from the floor itself, between two parts of the way from its middle to its
 * edge. `bare` is the same place without it.
 */
export function stands(
  picture: Picture,
  bare: Picture,
  { x, y, rx, ry }: Stain,
  [from, to]: readonly [number, number],
): Record<Sight, number> {
  const under = (sight: Sight): number => {
    const [seen, floor] = [new Seen(picture, sight), new Seen(bare, sight)];
    const apart: number[] = [];
    eachAround(picture, x, y, 0, Math.max(rx, ry), (px, py) => {
      const far = Math.hypot((px + 0.5 - x) / rx, (py + 0.5 - y) / ry);
      if (far >= from && far < to) apart.push(distance(seen.at(px, py), floor.at(px, py)));
    });
    return median(apart);
  };
  return Object.fromEntries(SIGHT_NAMES.map((sight) => [sight, under(sight)])) as Record<Sight, number>;
}

/** How much the line of a circle on the floor differs from the floor just outside it. */
export function edgeContrast(picture: Picture, x: number, y: number, radius: number): Record<Sight, number> {
  const under = (sight: Sight): number => {
    const seen = new Seen(picture, sight);
    const band = (from: number, to: number): Lab => {
      const colors: Lab[] = [];
      eachAround(picture, x, y, from, to, (px, py) => colors.push(seen.at(px, py)));
      return middle(colors);
    };
    const outside = band(radius + 3, radius + 9);
    let best = 0;
    for (let from = radius - 4; from <= radius + 1; from += 0.5)
      best = Math.max(best, distance(band(from, from + 1.2), outside));
    return best;
  };
  return Object.fromEntries(SIGHT_NAMES.map((sight) => [sight, under(sight)])) as Record<Sight, number>;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const differ = (a: Picture, b: Picture, x: number, y: number): boolean => {
  const MARGIN = 6;
  const p = colorAt(a, x, y),
    q = colorAt(b, x, y);
  return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])) > MARGIN;
};
const holds = (p: Picture, x: number, y: number): boolean =>
  x >= p.x && y >= p.y && x < p.x + p.width && y < p.y + p.height;

/** Percentage of the floor that changes in one frame and goes back in the next. */
export function shimmer(frames: readonly Picture[], box: Box): number {
  let units = 0,
    back = 0;
  for (let i = 2; i < frames.length; i++) {
    const [a, b, c] = [frames[i - 2], frames[i - 1], frames[i]];
    for (let y = box.y; y < box.y + box.height; y++)
      for (let x = box.x; x < box.x + box.width; x++) {
        if (!holds(a, x, y) || !holds(b, x, y) || !holds(c, x, y)) continue;
        units++;
        if (differ(a, b, x, y) && differ(b, c, x, y) && !differ(a, c, x, y)) back++;
      }
  }
  return (100 * back) / units;
}

/** With this part of its lightness by day, a place no longer looks like night. */
const DAYLIGHT = 0.6;

/** Percentage of a box that looks as by day. Both pictures show the same place. */
export function litShare(night: Picture, day: Picture, box: Box): number {
  const byNight = new Seen(night, 'normal'),
    byDay = new Seen(day, 'normal');
  let units = 0,
    lit = 0;
  for (let y = box.y; y < box.y + box.height; y++)
    for (let x = box.x; x < box.x + box.width; x++) {
      if (!holds(night, x, y) || !holds(day, x, y)) continue;
      units++;
      if (byNight.at(x, y)[0] >= DAYLIGHT * byDay.at(x, y)[0]) lit++;
    }
  return (100 * lit) / units;
}
