import { Biome, type BiomeId } from '@ce/shared';
import { Growth } from './brush.ts';
import type { Rebuilt } from './journey.ts';
import type { Pieces } from './map.ts';

// The pieces of the map of the journey, each one by itself. The map lends them, once it is here: if they were imported,
// what both have in common would be one more file for everybody.

/** One of those lands, with whoever waited there, as a piece of ground that something holds. */
export function landOf({ HILL, MAP, FLOORS, SCENES, hill, boss }: Pieces, biome: BiomeId, beaten: boolean): Growth {
  const land = new Growth(2 * HILL + 6, MAP.height),
    middle = land.width / 2;
  hill(land, middle, HILL, FLOORS[biome], [0, 0.4]);
  SCENES[biome](land, middle, [0.3, 0.8]);
  boss(land, biome, middle + 17, beaten, [0.6, 1]);
  return land;
}
/** The village, in the same way. */
export function hamletOf({ MAP, village }: Pieces, rebuilt: Rebuilt): Growth {
  const all = new Growth(42, MAP.height);
  village(all, all.width / 2, rebuilt, [0, 0.8], 17);
  return all;
}
/** The Queen, alone: in colour if she has fallen, and only her shape if not. */
export function queenOf({ MAP, boss }: Pieces, beaten: boolean): Growth {
  const all = new Growth(36, MAP.height);
  boss(all, Biome.Forest, all.width / 2 - 1, beaten, [0, 1]);
  return all;
}
