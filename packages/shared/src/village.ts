import {
  BUILDINGS,
  isBiome,
  isBuilding,
  isCrop,
  type BiomeId,
  type BuildingId,
  type CropKind,
} from './content/index.ts';

/** What has been done in one building. Without any of this, it is still a ruin. */
export interface Works {
  /** Levels that are finished. */
  level: number;
  /** Units of each crop, by its id, and the relic that the next one already has. */
  given: readonly number[];
  relic: boolean;
}

/**
 * What a group has rebuilt: the one thing that outlives a journey. It is plain data, and it never changes: whoever hands
 * something over makes a new one. So it can be kept as it is, with `v` to know how to read it after an update of the game.
 */
export interface Village {
  readonly v: 1;
  /** Those that nobody has handed over yet, by the biome of their boss. */
  readonly relics: readonly BiomeId[];
  /** Only of the buildings that somebody has worked on. */
  readonly works: Readonly<Partial<Record<BuildingId, Works>>>;
}

export const RUINS: Village = { v: 1, relics: [], works: {} };

const UNTOUCHED: Works = { level: 0, given: [], relic: false };
export const worksOf = ({ works }: Village, id: BuildingId): Works => works[id] ?? UNTOUCHED;

/** What its next level asks for of that crop, and what it already has. Both are 0 if it asks for none. */
export function asked(village: Village, id: BuildingId, crop: CropKind): { needs: number; has: number } {
  const { level, given } = worksOf(village, id);
  return { needs: BUILDINGS[id].levels[level]?.needs[crop] ?? 0, has: given[crop] ?? 0 };
}

/** What somebody can hand over there: a relic goes before the crop they have in their hand. Null if it needs neither. */
export function wanted(village: Village, id: BuildingId, crop: CropKind): 'relic' | 'crop' | null {
  const { level, relic } = worksOf(village, id);
  if (level >= BUILDINGS[id].levels.length) return null;
  if (!relic && village.relics.length > 0) return 'relic';
  const { needs, has } = asked(village, id, crop);
  return has < needs ? 'crop' : null;
}

/** With one unit more of that crop, or with the first relic there is if it is null. If it was the last thing, a level more. */
export function handOver(village: Village, id: BuildingId, crop: CropKind | null): Village {
  const works = { ...worksOf(village, id) };
  if (crop === null) works.relic = true;
  else
    works.given = Array.from(
      { length: Math.max(works.given.length, crop + 1) },
      (_, i) => (works.given[i] ?? 0) + Number(i === crop),
    );
  const { needs } = BUILDINGS[id].levels[works.level];
  const isDone =
    works.relic && Object.entries(needs).every(([crop, units]) => (works.given[Number(crop)] ?? 0) >= units);
  return {
    v: 1,
    relics: crop === null ? village.relics.slice(1) : village.relics,
    works: { ...village.works, [id]: isDone ? { ...UNTOUCHED, level: works.level + 1 } : works },
  };
}

/** The boss of the last night there has fallen: what it leaves can be handed over from then on. */
export const withRelic = (village: Village, biome: BiomeId): Village => ({
  ...village,
  relics: [...village.relics, biome],
});

const isCount = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 0;

function isWorks(id: unknown, works: unknown): works is Works {
  if (!isBuilding(id) || typeof works !== 'object' || works === null) return false;
  const { level, given, relic } = works as Record<string, unknown>;
  return (
    isCount(level) &&
    level <= BUILDINGS[id].levels.length &&
    Array.isArray(given) &&
    given.every((units, crop) => isCount(units) && isCrop(crop)) &&
    typeof relic === 'boolean'
  );
}

/** Whether what comes from outside, such as a file, is a village that this version of the game can go on with. */
export function isVillage(raw: unknown): raw is Village {
  if (typeof raw !== 'object' || raw === null) return false;
  const { v, relics, works } = raw as Record<string, unknown>;
  return (
    v === 1 &&
    Array.isArray(relics) &&
    relics.every(isBiome) &&
    typeof works === 'object' &&
    works !== null &&
    Object.entries(works).every(([id, one]) => isWorks(Number(id), one))
  );
}
