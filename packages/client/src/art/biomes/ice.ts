import { EDGE, GRASS, PATH, SHELL, SOIL, clamp, steps } from '../land.ts';
import { noise } from '../pixels.ts';
import { RAMPS } from '../palette.ts';
import { dice, terraces, tiled, type Painter, type Point } from './painting.ts';
import { TILE } from './places.ts';
import { snowAt } from './snow.ts';
import { stones } from './stones.ts';

// Terraces of snow that the wind combs, frozen lakes, and snow piled up wherever nobody steps on the shell.

const SNOW = steps(RAMPS.snow),
  ICE = steps(RAMPS.ice),
  FROST = steps(RAMPS.frost);

const height = (x: number, y: number): number => {
  const [s, t] = [x + tiled(x, y, 32) * 40, y + tiled(x + 90, y + 90, 32) * 40];
  return (tiled(s, t, 64) * 0.62 + tiled(s + 200, t, 32) * 0.38) * 4.6;
};

const ground = terraces(height, 4);

function land(x: number, y: number): Point {
  const [u, v] = [x + tiled(x, y, 16) * 20, y + tiled(x + 90, y + 90, 16) * 20];
  const lake = tiled(u, v, 128) * 0.7 + tiled(u + 70, v + 20, 64) * 0.3 - 0.35;
  if (lake < 0) {
    // The cracks are on top of the ice: what is under it moves, and they do not.
    if (lake < -0.012 && stones(u, v, 32, TILE).edge < 1.1) return { color: ICE[3] };
    return { color: ICE[1], deep: clamp(-lake / 0.16) };
  }
  if (lake < 0.022) return { color: SNOW[lake < 0.008 ? 4 : 1] };
  const { here, shade, lip } = ground(x, y);
  if (shade > 0) return { color: SNOW[shade > 2 ? 1 : 2] };
  if (lip) return { color: SNOW[4] };
  // The wind leaves long waves on it.
  const comb = (y + tiled(x, y, 64) * 60 + tiled(x, y, 16) * 5) % 13,
    wave = tiled(x + 40, y + 9, 32);
  const light = here < 2 ? 2 : 3;
  if (comb < 1 && wave > 0.5) return { color: SNOW[light - 1] };
  if (comb >= 1 && comb < 2 && wave > 0.56) return { color: SNOW[light + 1] };
  return { color: SNOW[light] };
}

export const ice: Painter = {
  land,
  grass({ x, y, own, path }) {
    const over = (dx: number, dy: number): boolean => snowAt(x + dx, y + dy, path) > 0;
    if (!over(0, 0)) {
      if (over(0, -1) || over(0, -2)) return path(x, y) < PATH ? SOIL[1] : FROST[0];
      if (path(x, y) < PATH + 2.5) return dice(x >> 1, y, 42) < 0.02 ? SNOW[3] : own;
      return FROST[clamp(GRASS.indexOf(own), 0, 3)];
    }
    // It is as thick as its edge.
    if (!over(0, 1)) return SNOW[1];
    if (!over(0, 3)) return SNOW[2];
    if (!over(0, -1) || !over(-1, 0)) return SNOW[4];
    const [u, v] = [x + noise(x, y, 21) * 30, y + noise(x + 80, y, 21) * 30];
    const soft = noise(u, v, 34) * 0.7 + noise(u, v, 9) * 0.3 - x / 5000 - y / 3400;
    const comb = (y + noise(x, y, 40) * 46 + noise(x, y, 13) * 6 + 900) % 15,
      blown = noise(x + 40, y + 9, 27);
    if (comb < 1 && blown > 0.52) return SNOW[1];
    if (comb < 2 && blown > 0.55) return SNOW[4];
    if (soft < 0.42) return SNOW[2];
    return dice(x, y, 41) < 0.006 ? SNOW[4] : SNOW[3];
  },
  plate({ x, y, own, across, turn }) {
    if (own === EDGE && across > 0.5) return own;
    const heap = (dy: number): number =>
      noise(x + 60, y + 60 + dy, 24) * 0.55 +
      noise(x + 60, y + 60 + dy, 7) * 0.25 +
      (1 - Math.abs(across - 0.42)) * 0.34;
    if (heap(0) <= 0.62) return heap(-1) > 0.62 ? SHELL[0] : own;
    if (heap(1) <= 0.62 || heap(2) <= 0.62) return SNOW[1];
    if (heap(-1) <= 0.62) return SNOW[4];
    return noise(x + 9, y, 12) > 0.62 || turn - Math.floor(turn) < 0.05 ? SNOW[2] : SNOW[3];
  },
  /** Icicles. */
  side(x, down, own) {
    if (down < 3) return SNOW[down < 1 ? 4 : 2];
    const cell = Math.floor(x / 5),
      along = x / 5 - cell,
      off = Math.abs(along - 0.5) * 2;
    const long = 3 + dice(cell, 53) ** 2 * 21;
    if (down < long * (1 - off * 0.9)) return ICE[along < 0.45 ? 4 : off < 0.4 ? 3 : 2];
    return own === EDGE ? own : SHELL[clamp(SHELL.indexOf(own) - 1, 0, 5)];
  },
  skin({ x, y, down, each }) {
    const heap = (n: number): number =>
      noise(x + 60, y + n, 17) * 0.6 + noise(x + 60, y + n, 6) * 0.4 - (down + n * each) * 0.62;
    if (heap(0) <= 0.08) return null;
    return SNOW[heap(2) <= 0.08 ? 1 : down < 0.16 ? 4 : noise(x, y, 9) > 0.55 ? 2 : 3];
  },
};
