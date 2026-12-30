import { Biome, type BiomeId } from '@ce/shared';
import { forest } from './forest.ts';
import type { Painter } from './painting.ts';

/** Who paints each biome. Only the worker needs them. */
export const PAINTERS: Readonly<Partial<Record<BiomeId, Painter>>> = { [Biome.Forest]: forest };
