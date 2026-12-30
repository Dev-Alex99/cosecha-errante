import { ARENA_RX, ARENA_RY, PLOTS } from '@ce/shared';
import { AX, AY, GRASS, PATH, PLATES, RX, RY, SHELL_H, SHELL_W, clamp, steps, toPath, type Rgb } from './land.ts';
import { canvas, hex, noise, type Img } from './paint.ts';
import { INK, RAMPS } from './palette.ts';

// The land of each biome and what it leaves on the shell, made by code when the game starts: none of it is downloaded.

export type BiomeName = 'forest' | 'volcano' | 'ice';

/** The land repeats every so many units, on both axes. */
export const TILE = 512;

const SPRING = steps(RAMPS.spring),
  BLOSSOM = steps(RAMPS.blossom),
  STREAM = steps(RAMPS.stream),
  SOIL = steps(RAMPS.soil),
  STRAW = steps(RAMPS.straw),
  BASALT = steps(RAMPS.basalt),
  ASH = steps(RAMPS.ash),
  LAVA = steps(RAMPS.lava),
  SCORCHED = steps(RAMPS.scorched),
  SNOW = steps(RAMPS.snow),
  ICE = steps(RAMPS.ice),
  FROST = steps(RAMPS.frost),
  SHELL = steps(RAMPS.shell),
  EDGE = hex(INK);

/** A number from 0 to 1 for each pair of whole numbers. */
export const dice = (x: number, y: number, salt = 0): number => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const smooth = (from: number, to: number, n: number): number => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** Repeats with the tile. */
const tiled = (x: number, y: number, cell: number): number => noise(x, y, cell, TILE);
const around = (n: number): number => ((n % TILE) + TILE) % TILE;

/** The nearest stone of a floor of them: how far its border is, and what tells it from the others. */
function stones(x: number, y: number, size: number, wrap = 0): { edge: number; id: number; dx: number; dy: number } {
  const count = wrap / size;
  const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
  let first = 1e9,
    second = 1e9,
    id = 0,
    dx = 0,
    dy = 0;
  for (let v = j - 1; v <= j + 1; v++)
    for (let u = i - 1; u <= i + 1; u++) {
      const [a, b] = wrap ? [((u % count) + count) % count, ((v % count) + count) % count] : [u, v];
      const px = (u + 0.15 + dice(a, b, size) * 0.7) * size - x,
        py = (v + 0.15 + dice(a, b, size + 1) * 0.7) * size - y;
      const far = Math.hypot(px, py * 1.25);
      if (far < first) {
        second = first;
        first = far;
        id = dice(a, b, size + 2);
        [dx, dy] = [-px, -py];
      } else second = Math.min(second, far);
    }
  return { edge: second - first, id, dx, dy };
}

/** What the shader does with a point of the land besides showing its colour. */
interface Point {
  color: Rgb;
  /** How deep it is under water, lava or ice, from 0, which is the shore. Less than 0 where there is none. */
  deep?: number;
  /** How much of its own light reaches it, from 0 to 1. */
  glow?: number;
}

/** Terraces: ground that goes up in steps, each one with its lip lit from above and its shade below. */
function terraces(height: (x: number, y: number) => number, x: number, y: number, drop: number) {
  const here = Math.floor(height(x, y));
  let shade = 0;
  for (let up = 1; up <= drop; up++) if (Math.floor(height(x, y - up)) > here) shade = Math.max(shade, drop - up + 1);
  return { here, shade, lip: Math.floor(height(x, y - 1)) < here || Math.floor(height(x - 1, y)) < here };
}

function forestLand(x: number, y: number): Point {
  const [u, v] = [x + tiled(x, y, 16) * 22, y + tiled(x + 90, y + 90, 16) * 22];
  const river =
    Math.abs(tiled(u, v + 40, 256) * 0.62 + tiled(u, v + 40, 128) * 0.28 + tiled(x, y, 64) * 0.1 - 0.46) - 0.02;
  if (river < 0) return { color: STREAM[1], deep: clamp(-river / 0.02) };
  if (river < 0.008) return { color: river < 0.003 ? SOIL[2] : river < 0.006 ? SOIL[4] : SOIL[3] };
  const height = (a: number, b: number): number => {
    const [s, t] = [a + tiled(a, b, 16) * 22, b + tiled(a + 90, b + 90, 16) * 22];
    return (tiled(s, t, 64) * 0.55 + tiled(s + 200, t, 32) * 0.45) * 5.4 + (dice(around(a), 3) - 0.5) * 0.16;
  };
  const { here, shade, lip } = terraces(height, x, y, 3);
  let light = clamp(here - 1, 0, 3);
  if (shade > 0) light = Math.max(0, light - (shade > 1 ? 2 : 1));
  else if (lip) light++;
  // Blades of grass, in clumps.
  const [cx, cy] = [x >> 3, y >> 3],
    [bx, by] = [x & 7, y & 7];
  const pick = dice(cx, cy, 7);
  if (shade === 0 && pick < 0.3) {
    const [ox, oy] = [1 + Math.floor(dice(cx, cy, 8) * 4), 2 + Math.floor(dice(cx, cy, 9) * 4)];
    if ((bx === ox || bx === ox + 2) && (by === oy || by === oy - 1)) light += pick < 0.15 ? 1 : -1;
  }
  // Flowers, where many grow together.
  const meadow = tiled(x + 300, y, 32) * 0.7 + tiled(x, y + 100, 8) * 0.3;
  if (shade === 0 && meadow > 0.67 && river > 0.02) {
    const kind = dice(x >> 6, y >> 6, 4);
    const [fx, fy] = [x % 5, (y + (Math.floor(x / 5) % 2) * 2) % 5];
    if (dice(Math.floor(x / 5), Math.floor((y + (Math.floor(x / 5) % 2) * 2) / 5), 5) < (meadow - 0.64) * 3.2) {
      const petal = kind < 0.45 ? BLOSSOM : kind < 0.75 ? STRAW : SNOW;
      if (fy === 1 && fx === 1) return { color: petal[4] };
      if ((fy === 1 && (fx === 0 || fx === 2)) || (fx === 1 && fy === 0)) return { color: petal[3] };
      if (fy === 2 && fx === 1) return { color: petal[2] };
      if (fy === 3 && fx === 1) return { color: SPRING[0] };
    }
  }
  return { color: SPRING[clamp(light, 0, 4)] };
}

function volcanoLand(x: number, y: number): Point {
  const [u, v] = [x + tiled(x, y, 16) * 18, y + tiled(x + 90, y + 90, 16) * 18];
  const bed = Math.abs(tiled(u, v, 128) * 0.7 + tiled(u + 210, v + 330, 64) * 0.3 - 0.5);
  const river = bed - 0.034;
  const glow = 1 - smooth(0, 0.075, river);
  if (river < 0) return { color: LAVA[2], deep: clamp(-river / 0.034), glow: 1 };
  if (river < 0.007) return { color: LAVA[0], glow: 0.95 };
  const { edge, id, dx, dy } = stones(u, v, 32, TILE);
  const dune = tiled(u + 130, v + 60, 64) * 0.7 + tiled(x, y, 16) * 0.3;
  if (dune > 0.6 && river > 0.05) {
    // Ash that the wind has combed.
    const wave = Math.sin((y + tiled(x, y, 32) * 34) * 0.55) * 0.5 + 0.5;
    const near = smooth(0.6, 0.64, dune);
    if (near < 0.5) return { color: BASALT[1], glow: glow * 0.7 };
    return {
      color:
        wave > 0.97 && tiled(x, y + 30, 16) > 0.5
          ? ASH[1]
          : wave < 0.03 && tiled(x + 50, y, 16) > 0.5
            ? BASALT[2]
            : ASH[0],
      glow: glow * 0.7,
    };
  }
  if (edge < 2.4) {
    // Between two stones near a river there is what comes from below.
    if (river < 0.03 + id * 0.02 && edge < 1.6)
      return { color: LAVA[river < 0.018 ? 2 : 1], glow: Math.max(glow, 0.8) };
    return { color: BASALT[0], glow };
  }
  const lit = (-dx * 0.5 - dy * 0.85) / 32;
  const rim = edge < 4.2;
  let light = 1 + (id > 0.62 ? 1 : 0);
  if (rim) light += lit > 0.1 ? 1 : lit < -0.12 ? -1 : 0;
  if (tiled(x, y, 4) > 0.8) light--;
  if (id > 0.62 && tiled(x + 60, y, 4) > 0.8) light++;
  return { color: BASALT[clamp(light, 0, 3)], glow };
}

function iceLand(x: number, y: number): Point {
  const [u, v] = [x + tiled(x, y, 16) * 20, y + tiled(x + 90, y + 90, 16) * 20];
  const lake = tiled(u, v, 128) * 0.7 + tiled(u + 70, v + 20, 64) * 0.3 - 0.35;
  if (lake < 0) {
    const crack = stones(u, v, 32, TILE).edge < 1.1 && lake < -0.012;
    // The cracks are on top of the ice: what is under it moves, and they do not.
    if (crack) return { color: ICE[3] };
    return { color: ICE[1], deep: clamp(-lake / 0.16) };
  }
  if (lake < 0.008) return { color: SNOW[4] };
  if (lake < 0.022) return { color: SNOW[1] };
  const height = (a: number, b: number): number => {
    const [s, t] = [a + tiled(a, b, 32) * 40, b + tiled(a + 90, b + 90, 32) * 40];
    return (tiled(s, t, 64) * 0.62 + tiled(s + 200, t, 32) * 0.38) * 4.6;
  };
  const { here, shade, lip } = terraces(height, x, y, 4);
  if (shade > 0) return { color: SNOW[shade > 2 ? 1 : 2] };
  if (lip) return { color: SNOW[4] };
  // The wind leaves long waves on it.
  const comb = (y + tiled(x, y, 64) * 60 + tiled(x, y, 16) * 5) % 13;
  const wave = tiled(x + 40, y + 9, 32);
  if (comb < 1 && wave > 0.5) return { color: SNOW[here < 2 ? 1 : 2] };
  if (comb >= 1 && comb < 2 && wave > 0.56) return { color: SNOW[here < 2 ? 3 : 4] };
  return { color: SNOW[here < 2 ? 2 : 3] };
}

const LANDS = { forest: forestLand, volcano: volcanoLand, ice: iceLand } as const;

function twice(w: number, h: number, shade: (x: number, y: number) => Point): { color: Img; more: Img } {
  const [color, g] = canvas(w, h),
    [more, m] = canvas(w, h);
  const a = g.createImageData(w, h),
    b = m.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const { color: c, deep = -1, glow = 0 } = shade(x, y);
      const i = (y * w + x) * 4;
      a.data.set(c, i);
      a.data[i + 3] = b.data[i + 3] = 255;
      b.data[i] = glow * 255;
      b.data[i + 1] = deep < 0 ? 0 : 60 + deep * 195;
    }
  g.putImageData(a, 0, 0);
  m.putImageData(b, 0, 0);
  return { color, more };
}

/** The land of that biome, and what the shader has to know of it: its light in red and how deep it is in green. */
export const landOf = (name: BiomeName): { color: Img; more: Img } => twice(TILE, TILE, LANDS[name]);

/** Clouds of several sizes, one in each channel, for the shaders. */
export function clouds(): Img {
  const size = 256;
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      img.data[i] = (noise(x, y, 64, size) * 0.6 + noise(x, y, 32, size) * 0.4) * 255;
      img.data[i + 1] = (noise(x, y, 16, size) * 0.65 + noise(x, y, 8, size) * 0.35) * 255;
      img.data[i + 2] = dice(x, y, 77) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c;
}

/** How far a point of the shell is from what people use: snow, soot and petals gather away from it. */
function untrodden(x: number, y: number): number {
  let near = toPath(x, y) - PATH;
  for (const plot of PLOTS) near = Math.min(near, Math.max(Math.abs(x - plot.x) - 11, Math.abs(y - plot.y) - 10));
  return near;
}

/** How high the snow is on the grass there. It covers the grass from 0 on. */
export function snowAt(x: number, y: number): number {
  const inside = Math.hypot(x / AX, y / AY);
  const [u, v] = [x + noise(x, y, 15) * 24, y + noise(x + 300, y + 300, 15) * 24];
  const heap = noise(u, v, 52) * 0.6 + noise(u + 200, v, 17) * 0.4;
  return heap - 0.43 + smooth(0.62, 1, inside) * 0.35 - (1 - smooth(-2, 15, untrodden(x, y))) * 0.5;
}

/** What each biome does to the grass of the shell. `own` is what there would be without it. */
const COVERS: Record<BiomeName, (x: number, y: number, inside: number, own: Rgb, path: number) => Rgb> = {
  forest(x, y, inside, own, path) {
    if (path < PATH + 3) return dice(x, y, 21) < 0.012 ? BLOSSOM[3] : own;
    // Petals, more of them where the wind leaves them.
    const drift = noise(x + 40, y + 700, 38) * 0.6 + noise(x + 40, y, 9) * 0.4 + smooth(0.75, 1, inside) * 0.12;
    const petal = (px: number, py: number): boolean => dice(px >> 1, py, 22) < (drift - 0.62) * 2.2;
    if (drift < 0.62) return own;
    if (petal(x, y)) return BLOSSOM[dice(x >> 1, y, 23) < 0.3 ? 4 : 3];
    // Where they pile up, there is no grass to be seen.
    if (drift > 0.8) return BLOSSOM[noise(x, y, 5) > 0.52 ? 3 : 2];
    return petal(x, y - 1) ? GRASS[1] : own;
  },
  volcano(x, y, inside, own, path) {
    if (path < PATH + 2.5) return own === SOIL[4] ? SOIL[3] : own === SOIL[3] ? SOIL[2] : SOIL[1];
    const light = GRASS.indexOf(own);
    const soot = noise(x + 500, y + 40, 44) * 0.6 + noise(x + 500, y + 40, 11) * 0.4 + smooth(0.7, 1, inside) * 0.26;
    // The stone shows where the grass has burnt, and between its cracks, what is under it.
    if (soot > 0.74) {
      const { edge, id } = stones(x + 900, y + 900, 15);
      if (edge < 1.3) return soot > 0.8 && inside > 0.8 && id > 0.45 ? LAVA[id > 0.72 ? 2 : 1] : BASALT[1];
      return edge < 2.6 ? BASALT[3] : soot > 0.86 ? BASALT[2] : ASH[0];
    }
    if (soot > 0.71) return SCORCHED[0];
    if (soot > 0.6 && dice(x >> 1, y, 31) < 0.1) return ASH[2];
    return SCORCHED[clamp(light, 0, 4)];
  },
  ice(x, y, inside, own, path) {
    const deep = snowAt(x, y);
    if (deep > 0) {
      if (snowAt(x, y + 1) <= 0) return SNOW[1];
      if (snowAt(x, y + 3) <= 0) return SNOW[2];
      if (snowAt(x, y - 1) <= 0 || snowAt(x - 1, y) <= 0) return SNOW[4];
      const [u, v] = [x + noise(x, y, 21) * 30, y + noise(x + 80, y, 21) * 30];
      const soft = noise(u, v, 34) * 0.7 + noise(u, v, 9) * 0.3 - x / 5000 - y / 3400;
      const comb = (y + noise(x, y, 40) * 46 + noise(x, y, 13) * 6 + 900) % 15,
        blown = noise(x + 40, y + 9, 27);
      if (comb < 1 && blown > 0.52) return SNOW[1];
      if (comb < 2 && blown > 0.55) return SNOW[4];
      if (soft < 0.42) return SNOW[2];
      return dice(x, y, 41) < 0.006 ? SNOW[4] : SNOW[3];
    }
    if (snowAt(x, y - 1) > 0 || snowAt(x, y - 2) > 0) return path < PATH ? SOIL[1] : FROST[0];
    if (path < PATH + 2.5) return dice(x >> 1, y, 42) < 0.02 ? SNOW[3] : own;
    return FROST[clamp(GRASS.indexOf(own), 0, 3)];
  },
};

/** What each one leaves on the plates of the edge. `across`: from the grass, 0, to the outside, 1. */
const RIMS: Record<BiomeName, (x: number, y: number, own: Rgb, across: number, turn: number) => Rgb> = {
  forest(x, y, own, across) {
    const moss = noise(x + 60, y + 60, 26) * 0.65 + noise(x + 60, y + 60, 6) * 0.35 + (1 - across) * 0.22;
    if (moss < 0.62) return own;
    const above = noise(x + 60, y + 59, 26) * 0.65 + noise(x + 60, y + 59, 6) * 0.35 + (1 - across) * 0.22;
    if (above < 0.62) return SPRING[4];
    if (moss > 0.7 && dice(x >> 1, y >> 1, 24) < 0.1) return BLOSSOM[(x + y) % 2 ? 3 : 4];
    return SPRING[moss > 0.76 ? 3 : noise(x, y, 4) > 0.55 ? 2 : 1];
  },
  volcano(x, y, own, across, turn) {
    const along = turn - Math.floor(turn),
      id = dice(Math.floor(turn), 5);
    if (own === EDGE) return own;
    // A plate in three burns between its joints.
    const seam = Math.min(along, 1 - along);
    if (seam < 0.035 && dice(Math.round(turn), 6) < 0.4 && across > 0.1 && across < 0.9)
      return LAVA[noise(x, y, 5) > 0.5 ? 3 : 2];
    if (seam < 0.075 && dice(Math.round(turn), 6) < 0.4) return LAVA[0];
    const soot = noise(x + 300, y, 20) * 0.6 + noise(x + 300, y, 5) * 0.4 + across * 0.2 + id * 0.12;
    const light = SHELL.indexOf(own);
    if (light < 0) return BASALT[1];
    if (soot > 0.72) return BASALT[clamp(light - 1, 0, 4)];
    return light > 1 ? ASH[clamp(light - 2, 0, 3)] : SHELL[light];
  },
  ice(x, y, own, across, turn) {
    if (own === EDGE && across > 0.5) return own;
    const heap = (dy: number): number =>
      noise(x + 60, y + 60 + dy, 24) * 0.55 +
      noise(x + 60, y + 60 + dy, 7) * 0.25 +
      (1 - Math.abs(across - 0.42)) * 0.34;
    if (heap(0) > 0.62) {
      if (heap(1) <= 0.62 || heap(2) <= 0.62) return SNOW[1];
      if (heap(-1) <= 0.62) return SNOW[4];
      return noise(x + 9, y, 12) > 0.62 || turn - Math.floor(turn) < 0.05 ? SNOW[2] : SNOW[3];
    }
    if (heap(-1) > 0.62) return SHELL[0];
    return own;
  },
};

/** What hangs from the side of the shell. */
const SIDES: Record<BiomeName, (x: number, down: number, own: Rgb) => Rgb> = {
  forest: (x, down, own) => {
    const vine = dice(Math.floor(x / 4), 51);
    const long = vine < 0.5 ? 0 : 5 + vine * 17 + (Math.floor(x) % 4 === 1 ? 3 : 0);
    if (own === EDGE || down > long) return own;
    if (down > long - 2) return vine > 0.8 ? BLOSSOM[3] : SPRING[3];
    return SPRING[(Math.floor(x) & 3) === 0 ? 0 : (Math.floor(x) & 3) === 1 ? 3 : 2];
  },
  volcano: (x, down, own) => {
    const light = SHELL.indexOf(own);
    if (light < 0) return own;
    const drip = dice(Math.floor(x / 5), 52);
    if (drip > 0.86 && down < 4 + drip * 14 && (Math.floor(x) + 500) % 5 < 2)
      return LAVA[down < 6 ? 3 : down < 12 ? 2 : 1];
    return BASALT[clamp(light, 0, 4)];
  },
  ice: (x, down, own) => {
    const cell = Math.floor(x / 5),
      long = 3 + dice(cell, 53) ** 2 * 21,
      off = Math.abs(x / 5 - cell - 0.5) * 2;
    if (down < 3) return SNOW[down < 1 ? 4 : 2];
    if (down < long * (1 - off * 0.9)) return ICE[x / 5 - cell < 0.45 ? 4 : off < 0.4 ? 3 : 2];
    return own === EDGE ? own : SHELL[clamp(SHELL.indexOf(own) - 1, 0, 5)];
  },
};

/** The shell, `bare`, after a while in that biome. */
export function weathered(bare: Img, name: BiomeName): Img {
  const [c, g] = canvas(SHELL_W, SHELL_H);
  g.drawImage(bare, 0, 0);
  const img = g.getImageData(0, 0, SHELL_W, SHELL_H);
  const known = new Map<number, Rgb>();
  for (const color of [...GRASS, ...SOIL, ...SHELL, EDGE])
    known.set((color[0] << 16) | (color[1] << 8) | color[2], color);
  for (let py = 0; py < SHELL_H; py++)
    for (let px = 0; px < SHELL_W; px++) {
      const i = (py * SHELL_W + px) * 4;
      if (img.data[i + 3] === 0) continue;
      const own = known.get((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]) ?? EDGE;
      const x = px - RX,
        y = py - RY;
      const out = Math.hypot(x / RX, y / RY),
        inside = Math.hypot(x / AX, y / AY);
      let color: Rgb;
      if (out > 1) color = SIDES[name](x + 1000, y - RY * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2)), own);
      else if (inside > 1) {
        if (out > 0.994 || inside < 1.012) color = own;
        else {
          const turn = (Math.atan2(y / RY, x / RX) / (Math.PI * 2) + 0.5) * PLATES;
          color = RIMS[name](x, y, own, clamp((inside - 1) / (inside / out - 1)), turn);
        }
      } else color = COVERS[name](x, y, inside, own, toPath(x, y));
      img.data.set(color, i);
    }
  g.putImageData(img, 0, 0);
  return c;
}

/** Its legs and its tail after a while there. */
export function onSkin(bare: Img, name: BiomeName, middle: number): Img {
  const { width, height } = bare;
  const [c, g] = canvas(width, height);
  g.drawImage(bare, 0, 0);
  const img = g.getImageData(0, 0, width, height);
  const solid = (x: number, y: number): boolean => y >= 0 && img.data[(y * width + x) * 4 + 3] > 0;
  const top = Array.from({ length: width }, (_, x) => {
    for (let y = 0; y < height; y++) if (solid(x, y)) return y;
    return height;
  });
  const out = new Map<number, Rgb>();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!solid(x, y) || (img.data[(y * width + x) * 4] === EDGE[0] && img.data[(y * width + x) * 4 + 2] === EDGE[2]))
        continue;
      const down = (y - top[x]) / middle;
      const heap = noise(x + 60, y, 17) * 0.6 + noise(x + 60, y, 6) * 0.4 - down * 0.62;
      const below = noise(x + 60, y + 2, 17) * 0.6 + noise(x + 60, y + 2, 6) * 0.4 - (down + 2 / middle) * 0.62;
      if (name === 'volcano') {
        const { edge } = stones(x + 20, y + 20, 15);
        if (down > 0.7 && edge < 1.5 && noise(x, y, 12) > 0.35) out.set(y * width + x, LAVA[down > 1.1 ? 3 : 2]);
        else if (heap > 0.12) out.set(y * width + x, heap > 0.3 ? ASH[down < 0.2 ? 2 : 1] : BASALT[2]);
        else if (down > 0.62 && edge < 3) out.set(y * width + x, BASALT[1]);
        continue;
      }
      if (heap <= (name === 'ice' ? 0.08 : 0.24)) continue;
      const lip = below <= (name === 'ice' ? 0.08 : 0.24);
      if (name === 'ice') out.set(y * width + x, SNOW[lip ? 1 : down < 0.16 ? 4 : noise(x, y, 9) > 0.55 ? 2 : 3]);
      else if (dice(x >> 1, y >> 1, 71) < 0.06) out.set(y * width + x, BLOSSOM[3]);
      else out.set(y * width + x, SPRING[lip ? 0 : noise(x, y, 5) > 0.5 ? 3 : 2]);
    }
  for (const [at, color] of out) img.data.set(color, at * 4);
  g.putImageData(img, 0, 0);
  return c;
}

/** Where the small things of a biome grow on the grass, and the big ones on the edge. Always the same places. */
export function growing(): { x: number; y: number; pick: number; edge: boolean }[] {
  const all: { x: number; y: number; pick: number; edge: boolean }[] = [];
  for (let i = 0; i < 760; i++) {
    const x = Math.round(((i * 0.7548776662) % 1) * 580 - 290),
      y = Math.round(((i * 0.569840291) % 1) * 336 - 168);
    if (Math.hypot(x / AX, y / AY) > 0.94 || untrodden(x, y) < 7) continue;
    // Together with others of its kind, and with room between one group and the next.
    const group = noise(x + 40, y + 900, 34);
    if (dice(i, 64) > (group - 0.5) * 3.4 + 0.05) continue;
    all.push({
      x,
      y,
      pick: clamp(noise(x + 800, y, 42) * 1.7 - 0.35 + (dice(i, 65) - 0.5) * 0.3, 0, 0.999),
      edge: false,
    });
  }
  for (let i = 0; i < 64; i++) {
    const angle = ((i + dice(i, 61) * 0.8) / 64) * Math.PI * 2,
      far = 0.3 + dice(i, 62) * 0.4;
    // Not at its mouth, where they feed it.
    if (Math.abs(Math.sin(angle)) < 0.2 && Math.cos(angle) > 0) continue;
    const [x, y] = [Math.cos(angle) * (ARENA_RX + 4 + far * 22), Math.sin(angle) * (ARENA_RY + 4 + far * 22) + 3].map(
      Math.round,
    );
    all.push({ x, y, pick: dice(i, 63), edge: true });
  }
  return all.toSorted((a, b) => a.y - b.y);
}
