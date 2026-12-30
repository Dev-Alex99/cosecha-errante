import { Biome, Phase, TICK_RATE, type BiomeId, type World } from '@ce/shared';

/** As they are written in the address and in the orders of scripts/: `--bioma hielo`. */
const NAMES = {
  [Biome.Forest]: 'bosque',
  [Biome.Volcano]: 'volcan',
  [Biome.Ice]: 'hielo',
} as const satisfies Record<BiomeId, string>;
export type BiomeName = (typeof NAMES)[BiomeId];
export const BIOMES_BY_NAME = Object.fromEntries(Object.values(Biome).map((id) => [NAMES[id], id])) as Readonly<
  Record<BiomeName, BiomeId>
>;
/** Seconds in each one, if the address does not say. */
const EVERY = 40;

/**
 * Only for whoever works on the game: with `?bioma=bosque,hielo&cada=40`, a game alone goes from one of those biomes to
 * the next every 40 seconds, whatever its route says. Null when the address does not ask for it.
 */
export function tourOf(query: string): ((world: World) => void) | null {
  const asked = new URLSearchParams(query);
  const known: Readonly<Partial<Record<string, BiomeId>>> = BIOMES_BY_NAME;
  const biomes = (asked.get('bioma') ?? '').split(',').flatMap((name) => known[name] ?? []);
  if (biomes.length === 0) return null;
  const every = Math.max(1, Number(asked.get('cada')) || EVERY) * TICK_RATE;
  let since = 0;
  return (world) => {
    if (world.phase !== Phase.Playing) since = world.tick;
    const now = biomes[Math.floor((world.tick - since) / every) % biomes.length];
    // Both: at dawn the beast goes where the route says.
    world.route = world.biome = now;
  };
}
