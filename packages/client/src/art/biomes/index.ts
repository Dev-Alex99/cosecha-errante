import { Biome, type BiomeId } from '@ce/shared';
import { forest } from './forest.ts';
import { ice } from './ice.ts';
import type { Painter } from './painting.ts';
import { volcano } from './volcano.ts';

/** Who paints each biome. Only the worker needs them. */
export const PAINTERS: Readonly<Record<BiomeId, Painter>> = {
  [Biome.Forest]: forest,
  [Biome.Volcano]: volcano,
  [Biome.Ice]: ice,
};
