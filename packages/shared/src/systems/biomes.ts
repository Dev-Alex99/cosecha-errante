import { DRAWN, type Route } from '../config.ts';
import { Biome, type BiomeId } from '../content/index.ts';
import { mix } from '../random.ts';

const ALL = Object.values(Biome);

/**
 * Where the beast walks that day, never the same place as the day before. Only the seed decides, and not what happens in
 * the game: a stone more or less would change the journey.
 */
export function biomeOn(route: Route, seed: number, day: number): BiomeId {
  if (route !== DRAWN) return route;
  let biome: BiomeId = Biome.Forest;
  for (let d = 2; d <= day; d++) {
    const others = ALL.filter((other) => other !== biome);
    biome = others[Math.floor(mix(Math.imul(seed, 0x9e3779b1) + d * 0x6d2b79f5) * others.length)];
  }
  return biome;
}
