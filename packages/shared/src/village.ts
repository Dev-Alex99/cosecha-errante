import {
  BUILDINGS,
  Building,
  GUESTS,
  isBiome,
  isBuilding,
  isCrop,
  isFeat,
  type BiomeId,
  type BuildingId,
  type CropKind,
  type FeatId,
  type GuestId,
} from './content/index.ts';
import type { BuildingDef } from './content/defs.ts';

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
  /** What the group is remembered for, in order. Without any, it is not there: see feats.ts. */
  readonly feats?: readonly FeatId[];
}

/** No village keeps more: one for each level that its five buildings may have. */
export const RELICS_MOST = 15;

export const RUINS: Village = { v: 1, relics: [], works: {} };

const UNTOUCHED: Works = { level: 0, given: [], relic: false };
export const worksOf = ({ works }: Village, id: BuildingId): Works => works[id] ?? UNTOUCHED;

/** Whether somebody of that village can go as that one. */
export const isHosted = (guest: GuestId, village: Village): boolean =>
  worksOf(village, Building.Inn).level >= GUESTS[guest].level;
/** The crops that what is finished lets a team carry, besides the usual ones. */
export const openedBy = (village: Village): readonly CropKind[] =>
  Object.values(Building).flatMap((id) =>
    BUILDINGS[id].levels.slice(0, worksOf(village, id).level).flatMap(({ opens = [] }) => opens),
  );

/** From that level of the inn on, whoever goes can wear what the group is remembered for. */
const HATS_FROM = 2;
/** What there is to wear: one hat for each of those, and everybody can wear the same. In order. */
export const hatsOf = (village: Village): readonly FeatId[] =>
  worksOf(village, Building.Inn).level >= HATS_FROM ? (village.feats ?? []) : [];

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

const hasAll = ({ given, relic }: Works, { needs }: BuildingDef['levels'][number]): boolean =>
  relic && Object.entries(needs).every(([crop, units]) => (given[Number(crop)] ?? 0) >= units);

/** With one unit more of that crop, or with the first relic there is if it is null. If it was the last thing, a level more. */
export function handOver(village: Village, id: BuildingId, crop: CropKind | null): Village {
  const works = { ...worksOf(village, id) };
  if (crop === null) works.relic = true;
  else
    works.given = Array.from(
      { length: Math.max(works.given.length, crop + 1) },
      (_, i) => (works.given[i] ?? 0) + Number(i === crop),
    );
  const isDone = hasAll(works, BUILDINGS[id].levels[works.level]);
  return {
    ...village,
    relics: crop === null ? village.relics.slice(1) : village.relics,
    works: { ...village.works, [id]: isDone ? { ...UNTOUCHED, level: works.level + 1 } : works },
  };
}

/** The boss of the last night there has fallen: what it leaves can be handed over from then on. */
export const withRelic = (village: Village, biome: BiomeId): Village => ({
  ...village,
  relics: [...village.relics, biome].slice(0, RELICS_MOST),
});

export const isRecord = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw);
const isCount = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 0;

function isWorks(id: unknown, works: unknown): works is Works {
  if (!isBuilding(id) || !isRecord(works)) return false;
  const { level, given, relic } = works,
    { levels } = BUILDINGS[id];
  if (!isCount(level) || level > levels.length || !Array.isArray(given) || typeof relic !== 'boolean') return false;
  const next = levels.at(level);
  // Of what nobody asks for there is nothing. And with all of it, it would already be a level more.
  if (level === levels.length || !next) return given.length === 0 && !relic;
  return (
    given.every((units, crop) => isCount(units) && isCrop(crop) && units <= (next.needs[crop as CropKind] ?? 0)) &&
    !hasAll({ level, given, relic }, next)
  );
}

/**
 * Whether what comes from outside, such as a file, is a village that this version of the game can go on with: only what
 * somebody could have left by playing is.
 */
export function isVillage(raw: unknown): raw is Village {
  if (!isRecord(raw)) return false;
  const { v, relics, works, feats = [] } = raw as Record<string, unknown>;
  return (
    v === 1 &&
    Array.isArray(relics) &&
    relics.length <= RELICS_MOST &&
    relics.every(isBiome) &&
    Array.isArray(feats) &&
    feats.every(isFeat) &&
    new Set(feats).size === feats.length &&
    isRecord(works) &&
    // Only as it is written: `""` and `"0.0"` are numbers too.
    Object.entries(works).every(([id, one]) => String(Number(id)) === id && isWorks(Number(id), one))
  );
}

/**
 * What another version of the game left. An id never changes, but what a level asks for may, and how many there are: nobody
 * loses a level for it, and what was handed over of what is not asked for any more is gone. Null if it is not a village, or
 * if it has something that this version does not know.
 */
export function mendVillage(raw: unknown): Village | null {
  if (!isRecord(raw) || raw.v !== 1 || !Array.isArray(raw.relics) || !raw.relics.every(isBiome)) return null;
  if (!isRecord(raw.works)) return null;
  if (raw.feats !== undefined && !Array.isArray(raw.feats)) return null;
  const feats = [...new Set((raw.feats ?? []).filter(isFeat))];
  const works: Partial<Record<BuildingId, Works>> = {};
  for (const [key, one] of Object.entries(raw.works)) {
    const id = Number(key);
    if (!isBuilding(id) || String(id) !== key || !isRecord(one)) return null;
    const { level, given, relic } = one;
    if (!isCount(level) || !Array.isArray(given) || !given.every(isCount) || typeof relic !== 'boolean') return null;
    works[id] = mendWorks(BUILDINGS[id].levels, level, given, relic);
  }
  return { v: 1, relics: raw.relics.slice(0, RELICS_MOST), works, ...(feats.length > 0 && { feats }) };
}

function mendWorks(levels: BuildingDef['levels'], level: number, given: readonly number[], relic: boolean): Works {
  const next = levels[level];
  if (!next) return { ...UNTOUCHED, level: levels.length };
  const works = {
    level,
    given: given.flatMap((units, crop) => (isCrop(crop) ? Math.min(units, next.needs[crop] ?? 0) : [])),
    relic,
  };
  return hasAll(works, next) ? { ...UNTOUCHED, level: level + 1 } : works;
}
