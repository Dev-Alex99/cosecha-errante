import { DRAWN, type Route } from '../config.ts';
import { Biome, type BiomeId } from '../content/index.ts';
import { mix } from '../random.ts';

const DRAWABLE = Object.values(Biome).filter((biome) => biome !== Biome.Forest);

/**
 * Where the beast walks in that stretch, from 0: first the forest and then each of the others once. Only the seed
 * decides, and not what happens in the game: a stone more or less would change the journey.
 */
export function biomeOn(route: Route, seed: number, stretch: number): BiomeId {
  if (route !== DRAWN) return route;
  const left = [...DRAWABLE];
  let biome: BiomeId = Biome.Forest;
  for (let i = 1; i <= stretch; i++)
    [biome] = left.splice(Math.floor(mix(Math.imul(seed, 0x9e3779b1) + i * 0x6d2b79f5) * left.length), 1);
  return biome;
}
