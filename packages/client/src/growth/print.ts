import { Biome, type BiomeId } from '@ce/shared';
import { INK, RAMPS } from '../art/palette.ts';
import { GROUND, Growth, dice, type Tones } from './brush.ts';
import { Living, adorn } from './living.ts';

/** Paints in it, around that column, what there is in a land and whoever waits there. */
export type Peoples = (on: Growth, biome: BiomeId, x: number) => void;

/** Behind each land, from the top to the ground, light so that the shape of whoever waits is seen, and what it stands on. */
const LANDS: Readonly<Record<BiomeId, { sky: Tones; floor: Tones; earth: string }>> = {
  [Biome.Forest]: {
    sky: [RAMPS.locust[3], RAMPS.locust[4], RAMPS.linen[4]],
    floor: RAMPS.spring,
    earth: RAMPS.soil[2],
  },
  [Biome.Volcano]: { sky: RAMPS.skin.slice(1), floor: RAMPS.ash, earth: RAMPS.basalt[2] },
  [Biome.Ice]: { sky: [RAMPS.wing[1], RAMPS.ice[3], RAMPS.wing[2]], floor: RAMPS.snow, earth: RAMPS.ice[2] },
};
const WIDTH = 82,
  TOP = 5;

/** One land by itself, for whoever has to choose where to go: a framed print, which comes up from behind something. */
export function print(biome: BiomeId, peoples: Peoples): Growth {
  const on = new Growth(WIDTH, GROUND + 10),
    { sky, floor, earth } = LANDS[biome];
  for (let y = TOP; y < on.height; y++)
    for (let x = 0; x < WIDTH; x++) {
      const side = Math.min(x, WIDTH - 1 - x),
        rim = Math.min(side, y - TOP);
      // Without its corners.
      if (side + y - TOP < 2) continue;
      const deep = y - GROUND + 2 + Math.round(Math.sin(x * 0.11) * 1.2),
        band = Math.floor(((y - TOP) / (GROUND - TOP)) * 3 + dice(x, y) * 0.35);
      const land = deep < 2 ? floor[3] : deep < 6 ? floor[dice(x, y) > 0.7 ? 3 : 2] : earth;
      const inside = deep < 0 ? sky[Math.min(2, band)] : land;
      on.dot(x, y, rim === 0 ? INK : rim === 1 ? RAMPS.linen[3] : inside, 1 - y / on.height);
    }
  peoples(on, biome, WIDTH / 2);
  return on;
}

/** The same, for the page. Nothing if it cannot be painted. */
export const printed = (biome: BiomeId, peoples: Peoples): Living | undefined =>
  adorn(() => new Living(print(biome, peoples)));
