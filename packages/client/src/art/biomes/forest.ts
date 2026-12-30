import { EDGE, GRASS, PATH, SOIL, clamp, steps } from '../land.ts';
import { noise } from '../pixels.ts';
import { RAMPS } from '../palette.ts';
import { around, dice, smooth, terraces, tiled, type Painter, type Point } from './painting.ts';
import { TILE } from './places.ts';

// The wood in spring: terraces of grass with flowers, a stream between them and petals on whatever stays still.

const SPRING = steps(RAMPS.spring),
  BLOSSOM = steps(RAMPS.blossom),
  STREAM = steps(RAMPS.stream),
  STRAW = steps(RAMPS.straw),
  SNOW = steps(RAMPS.snow);

/** A flower of five points, where many grow together. */
function flower(x: number, y: number, meadow: number): Point | null {
  const kind = dice(x >> 6, y >> 6, 4);
  const column = Math.floor(x / 5),
    down = y + (column % 2) * 2;
  if (dice(column, Math.floor(down / 5), 5) >= (meadow - 0.64) * 3.2) return null;
  const [u, v] = [x % 5, down % 5];
  const petal = kind < 0.45 ? BLOSSOM : kind < 0.75 ? STRAW : SNOW;
  if (v === 1 && u === 1) return { color: petal[4] };
  if ((v === 1 && (u === 0 || u === 2)) || (u === 1 && v === 0)) return { color: petal[3] };
  if (u !== 1) return null;
  return v === 2 ? { color: petal[2] } : v === 3 ? { color: SPRING[0] } : null;
}

const height = (x: number, y: number): number => {
  const [s, t] = [x + tiled(x, y, 16) * 22, y + tiled(x + 90, y + 90, 16) * 22];
  return (tiled(s, t, 64) * 0.55 + tiled(s + 200, t, 32) * 0.45) * 5.4 + (dice(around(x), 3) - 0.5) * 0.16;
};

const ground = terraces(height, 3);

function land(x: number, y: number): Point {
  const [u, v] = [x + tiled(x, y, 16) * 22, y + tiled(x + 90, y + 90, 16) * 22];
  const river =
    Math.abs(tiled(u, v + 40, TILE / 2) * 0.62 + tiled(u, v + 40, 128) * 0.28 + tiled(x, y, 64) * 0.1 - 0.46) - 0.02;
  if (river < 0) return { color: STREAM[1], deep: clamp(-river / 0.02) };
  if (river < 0.008) return { color: river < 0.003 ? SOIL[2] : river < 0.006 ? SOIL[4] : SOIL[3] };
  const { here, shade, lip } = ground(x, y);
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
  const meadow = tiled(x + 300, y, 32) * 0.7 + tiled(x, y + 100, 8) * 0.3;
  const grows = shade === 0 && meadow > 0.67 && river > 0.02 ? flower(x, y, meadow) : null;
  return grows ?? { color: SPRING[clamp(light, 0, 4)] };
}

const moss = (x: number, y: number, across: number): number =>
  noise(x + 60, y + 60, 26) * 0.65 + noise(x + 60, y + 60, 6) * 0.35 + (1 - across) * 0.22;

export const forest: Painter = {
  land,
  /** Petals, more of them where the wind leaves them. */
  grass({ x, y, inside, own, path }) {
    if (path(x, y) < PATH + 3) return dice(x, y, 21) < 0.012 ? BLOSSOM[3] : own;
    const drift = noise(x + 40, y + 700, 38) * 0.6 + noise(x + 40, y, 9) * 0.4 + smooth(0.75, 1, inside) * 0.12;
    const petal = (px: number, py: number): boolean => dice(px >> 1, py, 22) < (drift - 0.62) * 2.2;
    if (drift < 0.62) return own;
    if (petal(x, y)) return BLOSSOM[dice(x >> 1, y, 23) < 0.3 ? 4 : 3];
    // Where they pile up, there is no grass to be seen.
    if (drift > 0.8) return BLOSSOM[noise(x, y, 5) > 0.52 ? 3 : 2];
    return petal(x, y - 1) ? GRASS[1] : own;
  },
  plate({ x, y, own, across }) {
    const here = moss(x, y, across);
    if (here < 0.62) return own;
    if (moss(x, y - 1, across) < 0.62) return SPRING[4];
    if (here > 0.7 && dice(x >> 1, y >> 1, 24) < 0.1) return BLOSSOM[(x + y) % 2 ? 3 : 4];
    return SPRING[here > 0.76 ? 3 : noise(x, y, 4) > 0.55 ? 2 : 1];
  },
  /** Vines that hang. */
  side(x, down, own) {
    const vine = dice(Math.floor(x / 4), 51),
      strand = Math.floor(x) & 3;
    const long = vine < 0.5 ? 0 : 5 + vine * 17 + (strand === 1 ? 3 : 0);
    if (own === EDGE || down > long) return own;
    if (down > long - 2) return vine > 0.8 ? BLOSSOM[3] : SPRING[3];
    return SPRING[strand === 0 ? 0 : strand === 1 ? 3 : 2];
  },
  skin({ x, y, down, each }) {
    const heap = (n: number): number =>
      noise(x + 60, y + n, 17) * 0.6 + noise(x + 60, y + n, 6) * 0.4 - (down + n * each) * 0.62;
    if (heap(0) <= 0.24) return null;
    if (dice(x >> 1, y >> 1, 71) < 0.06) return BLOSSOM[3];
    return SPRING[heap(2) <= 0.24 ? 0 : noise(x, y, 5) > 0.5 ? 3 : 2];
  },
};
