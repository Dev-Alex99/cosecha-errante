import { ARENA_RX, ARENA_RY, PLOTS } from '@ce/shared';
import { hex, noise, raster, type Img } from './paint.ts';
import { INK, RAMPS } from './palette.ts';

// The big pictures, made by code when the game starts so that nobody has to download them: the shell with its farm, the
// legs and the tail that come out of it and the land it walks on.

export type Rgb = [number, number, number];
export const steps = (ramp: readonly string[]): Rgb[] => ramp.map(hex);
export const GRASS = steps(RAMPS.grass);
const SOIL = steps(RAMPS.soil),
  SHELL = steps(RAMPS.shell),
  HIDE = steps(RAMPS.hide),
  MEADOW = steps(RAMPS.meadow),
  EDGE = hex(INK);
export const clamp = (n: number, from = 0, to = 1): number => Math.max(from, Math.min(to, n));
/** The step of a ramp for that much light, from 0 to 1. */
export const step = (ramp: readonly Rgb[], light: number): Rgb =>
  ramp[clamp(Math.floor(light * ramp.length), 0, ramp.length - 1)];

const RIM = 26;
/** How much of its side is seen under the edge. */
export const LIP = 24;
export const [RX, RY] = [ARENA_RX + RIM, ARENA_RY + RIM];
/** Where the grass ends. */
export const [AX, AY] = [ARENA_RX + 4, ARENA_RY + 4];
export const SHELL_W = RX * 2;
export const SHELL_H = RY * 2 + LIP;
export const PLATES = 30;

/** Half the width of a path, and that of the trodden grass beside it. */
export const PATH = 13;
const WORN = 2.5;
const apart = (x: number, y: number, x0: number, y0: number, x1: number, y1: number): number =>
  Math.hypot(x - clamp(x, x0, x1), y - clamp(y, y0, y1));
/** How far that point is from the nearest path, with the edges eaten away by the grass. */
export const toPath = (x: number, y: number): number =>
  Math.min(
    apart(x, y, 0, 3, ARENA_RX - 32, 3) - 1,
    apart(x, y, -74, -74, 70, -74),
    apart(x, y, -74, 74, 70, 74),
    apart(x, y, 0, -74, 0, 74),
    // The round place where the heart took root.
    Math.hypot(x / 40, (y - 6) / 27) * 34 - 21,
  ) +
  noise(x + 700, y + 700, 9) * 8 +
  noise(x + 900, y + 900, 3) * 3;

function plate(x: number, y: number, out: number, inside: number): Rgb {
  if (out > 0.994 || inside < 1.012) return EDGE;
  const angle = Math.atan2(y / RY, x / RX),
    turn = (angle / (Math.PI * 2) + 0.5) * PLATES;
  const along = turn - Math.floor(turn);
  if (along < 0.035) return SHELL[0];
  // From the grass (0) to the edge (1).
  const across = clamp((inside - 1) / (inside / out - 1));
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const moss = (dy: number): number =>
    noise(x + 400, y + 400 + dy, 22) * 0.7 + noise(x + 500, y + 500 + dy, 5) * 0.3 + (1 - across) * 0.42;
  const facing = s * (across - 0.5) * 1.3 + c * (along - 0.5) * 1.3;
  if (moss(0) > 0.86) return step(GRASS, clamp(noise(x, y, 5) * 0.5 + 0.18 - facing * 0.25, 0, 0.7));
  if (moss(-1) > 0.86) return SHELL[0];
  const bump = Math.sin(along * Math.PI) ** 0.6 * Math.sin(clamp(across, 0.02, 0.98) * Math.PI) ** 0.5;
  const sideways = c * (across - 0.5) * 1.3 - s * (along - 0.5) * 1.3;
  const groove = Math.abs(across - 0.33) < 0.045 || Math.abs(across - 0.66) < 0.045 ? 0.1 : 0;
  const light = 0.36 + bump * 0.28 - (sideways * 0.45 + facing * 0.75) * 0.5 + (noise(x, y, 6) - 0.5) * 0.2 - groove;
  return step(SHELL, clamp(light + Math.sin(Math.floor(turn) * 7.3) * 0.05, 0.17, 0.99));
}

/** The side of the shell, in the shade: plates that hang. */
function side(x: number, y: number): Rgb | null {
  if (y < 0 || Math.hypot(x / RX, (y - LIP) / RY) > 1) return null;
  if (Math.hypot(x / RX, (y - LIP + 1.4) / RY) > 1) return EDGE;
  const turn = (Math.atan2(y / RY, x / RX) / (Math.PI * 2) + 0.5) * PLATES;
  const along = turn - Math.floor(turn);
  const down = (y - RY * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2))) / LIP;
  const seam = Math.min(along, 1 - along) < 0.05 ? 0.4 : 0;
  return step(SHELL, clamp(0.62 - down * 0.55 + noise(x, y, 3) * 0.12 - seam, 0, 0.75));
}

function meadow(x: number, y: number, inside: number): Rgb {
  const path = toPath(x, y);
  // The grass above throws its shade on the path.
  if (path < PATH) return toPath(x, y - 1) < PATH ? SOIL[noise(x, y, 4) > 0.7 ? 4 : 3] : SOIL[2];
  if (path < PATH + WORN) return SOIL[2];
  // Bent, so that the grid of the noise is not seen in the edges.
  const [u, v] = [x + noise(x, y, 15) * 26, y + noise(x + 300, y + 300, 15) * 26];
  const height = noise(u, v, 56) * 0.45 + noise(u + 200, v, 18) * 0.3 + noise(x, y + 200, 5) * 0.12 + 0.13;
  const rim = (inside > 0.93 ? 0.16 : 0) + (inside > 0.965 ? 0.14 : 0);
  return step(GRASS, clamp(height - x / 6000 - y / 4000 - rim, 0, 0.79));
}

export function shell(): Img {
  return raster(SHELL_W, SHELL_H, (px, py) => {
    const x = px - RX,
      y = py - RY;
    const out = Math.hypot(x / RX, y / RY);
    if (out > 1) return side(x, y);
    const inside = Math.hypot(x / AX, y / AY);
    return inside > 1 ? plate(x, y, out, inside) : meadow(x, y, inside);
  });
}

/** What the shell gets on top when the game starts: for each one, how many of ten there are. */
export const UNDERGROWTH = [
  ['land.tuft', 7],
  ['land.flowers', 2],
  ['land.stone', 1],
] as const;
export const ROOTS = 'land.roots';

/** Where the small things grow: on the grass, away from paths and plots. Always the same ones. */
export function scattered(): { x: number; y: number; pick: number }[] {
  const all: { x: number; y: number; pick: number }[] = [];
  for (let i = 0; i < 260; i++) {
    const x = Math.round(((i * 0.7548776662) % 1) * 560 - 280),
      y = Math.round(((i * 0.569840291) % 1) * 330 - 165);
    const free = PLOTS.every((plot) => Math.abs(x - plot.x) > 17 || Math.abs(y - plot.y) > 15);
    if (free && Math.hypot(x / AX, y / AY) < 0.94 && toPath(x, y) > PATH + 6)
      all.push({ x, y, pick: (i * 0.6180339) % 1 });
  }
  return all;
}

/** A volume of old skin, with spots, lit from above and from the left. Null out of it. */
function skin(x: number, y: number, rx: number, ry: number): Rgb | null {
  const [u, v] = [x / rx, y / ry];
  const far = Math.hypot(u, v);
  if (far > 1) return null;
  if (far > 1 - 1.4 / Math.min(rx, ry)) return EDGE;
  const light = -0.492 * u - 0.671 * v + Math.sqrt(1 - far * far) * 0.555;
  const spots = noise(x + 300, y + 300, 9) * 0.7 + noise(x + 300, y + 300, 3) * 0.3;
  return step(HIDE, clamp((light + 0.35) / 1.35 + (spots > 0.66 ? 0.16 : spots < 0.32 ? -0.16 : 0) - 0.08, 0.1, 0.99));
}

const LEG = { width: 104, height: 84 };
/** A leg from above: a big foot with three claws ahead. */
export function leg(): Img {
  const [cx, cy] = [46, 42];
  return raster(LEG.width, LEG.height, (px, py) => {
    const x = px + 0.5 - cx,
      y = py + 0.5 - cy;
    const body = skin(x, y, 42, 36);
    if (body) return body;
    for (const [dx, dy] of [
      [40, -17],
      [45, 0],
      [40, 17],
    ]) {
      const far = Math.hypot((x - dx) / 9, (y - dy) / 6.5);
      if (far > 1) continue;
      return far > 0.84 ? EDGE : step(SHELL, clamp(0.75 - (x - dx) * 0.02 - (y - dy) * 0.06, 0.2, 0.99));
    }
    return null;
  });
}

const TAIL = { width: 92, height: 44 };
/** It ends in a point, with a crest of plates. */
export function tail(): Img {
  const middle = TAIL.height / 2;
  return raster(TAIL.width, TAIL.height, (px, py) => {
    const along = (px + 0.5) / TAIL.width;
    const half = Math.max(1.4, (middle - 1) * Math.sin(along * Math.PI * 0.5) ** 0.8),
      y = py + 0.5 - middle - Math.sin(along * 5) * 1.5;
    const v = y / half;
    if (Math.abs(v) > 1) return null;
    if (Math.abs(y) > half - 1.4) return EDGE;
    const plate = (px % 13) / 13;
    if (Math.abs(v) < 0.34 * Math.sin(plate * Math.PI)) return step(SHELL, 0.75 - plate * 0.3 - v * 0.6);
    const spots = noise(px, py + 60, 9) * 0.7 + noise(px, py + 60, 3) * 0.3;
    return step(HIDE, clamp(0.5 - v * 0.42 + (spots > 0.66 ? 0.14 : spots < 0.32 ? -0.14 : 0), 0.1, 0.9));
  });
}

/** What the beast takes the light from. */
export const shade = (): Img =>
  raster(SHELL_W, RY * 2, (x, y) => (Math.hypot(x / RX - 1, y / RY - 1) < 1 ? EDGE : null));

/** The land it walks on, dull so that the farm stands out. It repeats without a seam. */
export function ground(): Img {
  const size = 256;
  return raster(size, size, (x, y) => {
    const [u, v] = [x + noise(x, y, 16, size) * 30, y + noise(x + 80, y + 80, 16, size) * 30];
    const height = noise(u, v, 32, size) * 0.5 + noise(u, v, 16, size) * 0.3 + noise(x, y, 4, size) * 0.2;
    return step(MEADOW, clamp((height - 0.22) * 1.7, 0, 0.99));
  });
}
