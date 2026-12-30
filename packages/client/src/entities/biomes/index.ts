import { Biome, type BiomeId } from '@ce/shared';
import type { BiomeCard } from './biome.ts';
import { forest } from './forest.ts';

/** What the client knows of each biome. The engine that shows them goes through it: none of them is named there. */
export const BIOME_CARDS: Readonly<Partial<Record<BiomeId, BiomeCard>>> = { [Biome.Forest]: forest };
