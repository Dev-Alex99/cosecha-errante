import { ARENA_RX, ARENA_RY } from '@ce/shared';
import {
  AX,
  AY,
  EDGE,
  LIP,
  PLATES,
  RX,
  RY,
  SHELL_H,
  SHELL_W,
  TRAILS,
  TREADS,
  clamp,
  leg,
  meadow,
  plate,
  side,
  tail,
  toAnyPath,
  toPath,
  toTrail,
  type ToPath,
} from '../land.ts';
import { blank, noise, raster, stamp, type Picture, type Rgb } from '../pixels.ts';
import { ANNEX, AROUND, SHELL_PICTURE, TILE } from './places.ts';
import { dice, untrodden, type Painter } from './painting.ts';

// All that code paints of a biome: the land, the shell and the skin of the beast. It takes about half a second, so a
// worker does it while the game goes on.

/** A small drawing and where it is held, from its corner. */
export interface Stamp {
  picture: Picture;
  left: number;
  top: number;
}
/** What is put on the shell once and for all, so that none of it costs anything in each frame. */
export interface Stamps {
  /** At a point of the world, under everything. */
  fixed: readonly { stamp: Stamp; x: number; y: number }[];
  /** On its grass. Of ten, how many are of each kind, and its pictures. */
  small: readonly { many: number; stamps: readonly Stamp[] }[];
  /** On its edge. */
  rim: readonly Stamp[];
}

export interface Country {
  /** Its colour, and in its opacity how deep it is or how much it glows: see `more` in terrain.ts. */
  land: Picture;
  /** The shell and, under it, the parts of `ANNEX`. */
  shell: Picture;
}

/** Half of the numbers are for how deep it is and the other half for how much it glows. */
const HALF = 128;

const landOf = (painter: Painter): Picture => {
  const picture = blank(TILE, TILE);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const { color, deep, glow = 0 } = painter.land(x, y);
      const i = (y * TILE + x) * 4;
      picture.data.set(color, i);
      picture.data[i + 3] = deep === undefined ? glow * (HALF - 1) : HALF + deep * (HALF - 1);
    }
  return picture;
};

/** What there is at that point of the shell after a while in that biome. */
function shellAt(painter: Painter, x: number, y: number, path: ToPath): Rgb | null {
  const out = Math.hypot(x / RX, y / RY);
  if (out > 1) {
    const own = side(x, y);
    // Whole numbers of the world have a sign, and nothing that hangs should be the same on both sides.
    return own && painter.side(x + 1000, y - RY * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2)), own);
  }
  const inside = Math.hypot(x / AX, y / AY);
  if (inside <= 1) return painter.grass({ x, y, inside, own: meadow(x, y, inside, path), path });
  const own = plate(x, y, out, inside);
  // Its two contours.
  if (out > 0.994 || inside < 1.012) return own;
  const turn = (Math.atan2(y / RY, x / RX) / (Math.PI * 2) + 0.5) * PLATES;
  return painter.plate({ x, y, own, across: clamp((inside - 1) / (inside / out - 1)), turn });
}

/** The number of a point that appears when that trail is that far: 0 is for those that never change. */
function treadAt(x: number, y: number): number {
  let nearest = 0,
    least = Infinity,
    tread = 0;
  for (const [i, [x0, y0, x1, y1]] of TRAILS.entries()) {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const part = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy));
    const far = Math.hypot(x - x0 - dx * part, y - y0 - dy * part);
    if (far >= least) continue;
    [least, nearest, tread] = [far, i, Math.min(TREADS - 1, Math.floor(part * TREADS))];
  }
  return 1 + nearest * TREADS + tread;
}

/** What each trail adds, only where the shell is not the same without it. */
function bedsOf(painter: Painter): Picture {
  const { x: left, y: top, width, height } = ANNEX.beds;
  const picture = blank(width, height);
  for (let v = 0; v < height; v++)
    for (let u = 0; u < width; u++) {
      const [x, y] = [left + u, top + v];
      if (toTrail(x, y) > AROUND) continue;
      const [before, after] = [shellAt(painter, x, y, toPath), shellAt(painter, x, y, toAnyPath)];
      if (!after || before === after) continue;
      const i = (v * width + u) * 4;
      picture.data.set(after, i);
      picture.data[i + 3] = treadAt(x, y);
    }
  return picture;
}

/** Its legs and its tail after a while there. `middle`: how far down that is. */
function onSkin(bare: Picture, painter: Painter, middle: number): Picture {
  const { width, height, data } = bare;
  const top = Array.from({ length: width }, (_, x) => {
    for (let y = 0; y < height; y++) if (data[(y * width + x) * 4 + 3] > 0) return y;
    return height;
  });
  return raster(width, height, (x, y) => {
    const i = (y * width + x) * 4;
    if (data[i + 3] === 0) return null;
    const own: Rgb = [data[i], data[i + 1], data[i + 2]];
    if (own.every((channel, n) => channel === EDGE[n])) return own;
    return painter.skin({ x, y, down: (y - top[x]) / middle, each: 1 / middle }) ?? own;
  });
}

/** Where the small things of a biome grow on the grass, and the big ones on the edge. Always the same places. */
export function growing(): { x: number; y: number; pick: number; edge: boolean }[] {
  const all: { x: number; y: number; pick: number; edge: boolean }[] = [];
  for (let i = 0; i < 760; i++) {
    const x = Math.round(((i * 0.7548776662) % 1) * 580 - 290),
      y = Math.round(((i * 0.569840291) % 1) * 336 - 168);
    if (Math.hypot(x / AX, y / AY) > 0.94 || untrodden(x, y, toAnyPath) < 7) continue;
    // Together with others of its kind, and with room between one group and the next.
    const group = noise(x + 40, y + 900, 34);
    if (dice(i, 64) > (group - 0.5) * 3.4 + 0.05) continue;
    const pick = clamp(noise(x + 800, y, 42) * 1.7 - 0.35 + (dice(i, 65) - 0.5) * 0.3, 0, 0.999);
    all.push({ x, y, pick, edge: false });
  }
  const around = 64;
  for (let i = 0; i < around; i++) {
    const angle = ((i + dice(i, 61) * 0.8) / around) * Math.PI * 2,
      far = 4 + (0.3 + dice(i, 62) * 0.4) * 22;
    // Not at its mouth, where they feed it.
    if (Math.abs(Math.sin(angle)) < 0.2 && Math.cos(angle) > 0) continue;
    const [x, y] = [Math.cos(angle) * (ARENA_RX + far), Math.sin(angle) * (ARENA_RY + far) + 3].map(Math.round);
    all.push({ x, y, pick: dice(i, 63), edge: true });
  }
  return all.toSorted((a, b) => a.y - b.y);
}

const pickOf = <T>(all: readonly T[], pick: number): T => all[Math.floor(pick * all.length)];

function plant(on: Picture, { fixed, small, rim }: Stamps): void {
  const put = ({ picture, left, top }: Stamp, x: number, y: number): void =>
    stamp(on, picture, Math.round(x + left) + SHELL_W / 2, Math.round(y + top) + (SHELL_H - LIP) / 2);
  for (const { stamp: what, x, y } of fixed) put(what, x, y);
  for (const { x, y, pick, edge } of growing()) {
    if (edge) {
      put(pickOf(rim, pick), x, y);
      continue;
    }
    let left = pick * 10;
    for (const { many, stamps } of small) {
      if (left < many) {
        put(pickOf(stamps, left / many), x, y);
        break;
      }
      left -= many;
    }
  }
}

export function paintCountry(painter: Painter, stamps: Stamps): Country {
  const shell = blank(SHELL_PICTURE.width, SHELL_PICTURE.height);
  stamp(
    shell,
    raster(SHELL_W, SHELL_H, (x, y) => shellAt(painter, x - RX, y - RY, toPath)),
    0,
    0,
  );
  plant(shell, stamps);
  for (const [picture, { at }] of [
    [bedsOf(painter), ANNEX.beds],
    [onSkin(leg(), painter, 46), ANNEX.leg],
    [onSkin(tail(), painter, 30), ANNEX.tail],
  ] as const)
    stamp(shell, picture, at.x, at.y);
  return { land: landOf(painter), shell };
}

const CLOUDS = 256;
/** Clouds of several sizes, one in each channel. Everything that moves over a surface comes from them. */
export function clouds(): Picture {
  const picture = blank(CLOUDS, CLOUDS);
  for (let y = 0; y < CLOUDS; y++)
    for (let x = 0; x < CLOUDS; x++)
      picture.data.set(
        [
          (noise(x, y, 64, CLOUDS) * 0.6 + noise(x, y, 32, CLOUDS) * 0.4) * 255,
          (noise(x, y, 16, CLOUDS) * 0.65 + noise(x, y, 8, CLOUDS) * 0.35) * 255,
          dice(x, y, 77) * 255,
          255,
        ],
        (y * CLOUDS + x) * 4,
      );
  return picture;
}
