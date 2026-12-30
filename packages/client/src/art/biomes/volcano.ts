import { EDGE, GRASS, PATH, SHELL, SOIL, clamp, steps } from '../land.ts';
import { noise } from '../pixels.ts';
import { RAMPS } from '../palette.ts';
import { dice, smooth, tiled, type Painter, type Point } from './painting.ts';
import { TILE } from './places.ts';
import { stones } from './stones.ts';

// Dark stone cracked by the heat, with rivers of lava that light whatever is near them, and ash combed by the wind.

const BASALT = steps(RAMPS.basalt),
  ASH = steps(RAMPS.ash),
  LAVA = steps(RAMPS.lava),
  SCORCHED = steps(RAMPS.scorched);

/** Where the ash has piled up. `dune` is over 0.6. */
function ash(x: number, y: number, dune: number, glow: number): Point {
  if (smooth(0.6, 0.64, dune) < 0.5) return { color: BASALT[1], glow };
  const wave = Math.sin((y + tiled(x, y, 32) * 34) * 0.55) * 0.5 + 0.5;
  if (wave > 0.97 && tiled(x, y + 30, 16) > 0.5) return { color: ASH[1], glow };
  if (wave < 0.03 && tiled(x + 50, y, 16) > 0.5) return { color: BASALT[2], glow };
  return { color: ASH[0], glow };
}

function land(x: number, y: number): Point {
  const [u, v] = [x + tiled(x, y, 16) * 18, y + tiled(x + 90, y + 90, 16) * 18];
  const river = Math.abs(tiled(u, v, 128) * 0.7 + tiled(u + 210, v + 330, 64) * 0.3 - 0.5) - 0.034;
  const glow = 1 - smooth(0, 0.075, river);
  if (river < 0) return { color: LAVA[2], deep: clamp(-river / 0.034) };
  if (river < 0.007) return { color: LAVA[0], glow: 0.95 };
  const dune = tiled(u + 130, v + 60, 64) * 0.7 + tiled(x, y, 16) * 0.3;
  if (dune > 0.6 && river > 0.05) return ash(x, y, dune, glow * 0.7);
  const { edge, id, dx, dy } = stones(u, v, 32, TILE);
  if (edge < 2.4) {
    // Between two stones near a river there is what comes from below.
    if (river < 0.03 + id * 0.02 && edge < 1.6)
      return { color: LAVA[river < 0.018 ? 2 : 1], glow: Math.max(glow, 0.8) };
    return { color: BASALT[0], glow };
  }
  const lit = (-dx * 0.5 - dy * 0.85) / 32;
  let light = id > 0.62 ? 2 : 1;
  if (edge < 4.2) light += lit > 0.1 ? 1 : lit < -0.12 ? -1 : 0;
  if (tiled(x, y, 4) > 0.8) light--;
  if (id > 0.62 && tiled(x + 60, y, 4) > 0.8) light++;
  return { color: BASALT[clamp(light, 0, 3)], glow };
}

export const volcano: Painter = {
  land,
  /** Grass dried by the heat, and where it has burnt, the stone, with what is under it between its cracks. */
  grass({ x, y, inside, own, path }) {
    if (path(x, y) < PATH + 2.5) return own === SOIL[4] ? SOIL[3] : own === SOIL[3] ? SOIL[2] : SOIL[1];
    const soot = noise(x + 500, y + 40, 44) * 0.6 + noise(x + 500, y + 40, 11) * 0.4 + smooth(0.7, 1, inside) * 0.26;
    if (soot > 0.74) {
      const { edge, id } = stones(x + 900, y + 900, 15);
      if (edge < 1.3) return soot > 0.8 && inside > 0.8 && id > 0.45 ? LAVA[id > 0.72 ? 2 : 1] : BASALT[1];
      return edge < 2.6 ? BASALT[3] : soot > 0.86 ? BASALT[2] : ASH[0];
    }
    if (soot > 0.71) return SCORCHED[0];
    if (soot > 0.6 && dice(x >> 1, y, 31) < 0.1) return ASH[2];
    return SCORCHED[clamp(GRASS.indexOf(own), 0, 4)];
  },
  /** Some of the joints between its plates burn. */
  plate({ x, y, own, across, turn }) {
    if (own === EDGE) return own;
    const along = turn - Math.floor(turn),
      seam = Math.min(along, 1 - along);
    const burns = dice(Math.round(turn), 6) < 0.4;
    if (burns && seam < 0.035 && across > 0.1 && across < 0.9) return LAVA[noise(x, y, 5) > 0.5 ? 3 : 2];
    if (burns && seam < 0.075) return LAVA[0];
    const soot =
      noise(x + 300, y, 20) * 0.6 + noise(x + 300, y, 5) * 0.4 + across * 0.2 + dice(Math.floor(turn), 5) * 0.12;
    const light = SHELL.indexOf(own);
    if (light < 0) return BASALT[1];
    if (soot > 0.72) return BASALT[clamp(light - 1, 0, 4)];
    return light > 1 ? ASH[clamp(light - 2, 0, 3)] : SHELL[light];
  },
  /** Drops of lava that run down. */
  side(x, down, own) {
    const light = SHELL.indexOf(own);
    if (light < 0) return own;
    const drip = dice(Math.floor(x / 5), 52);
    if (drip > 0.86 && down < 4 + drip * 14 && (Math.floor(x) + 500) % 5 < 2)
      return LAVA[down < 6 ? 3 : down < 12 ? 2 : 1];
    return BASALT[clamp(light, 0, 4)];
  },
  skin({ x, y, down }) {
    const heap = noise(x + 60, y, 17) * 0.6 + noise(x + 60, y, 6) * 0.4 - down * 0.62;
    const { edge } = stones(x + 20, y + 20, 15);
    if (down > 0.7 && edge < 1.5 && noise(x, y, 12) > 0.35) return LAVA[down > 1.1 ? 3 : 2];
    if (heap > 0.12) return heap > 0.3 ? ASH[down < 0.2 ? 2 : 1] : BASALT[2];
    return down > 0.62 && edge < 3 ? BASALT[1] : null;
  },
};
