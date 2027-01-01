import { BUILDINGS, Boss, Feat, isBuilding, type BossKind, type FeatId } from './content/index.ts';
import type { DayTale } from './tale.ts';
import { worksOf, type Village } from './village.ts';
import type { World } from './world.ts';

// What the group is remembered for in its village. They belong to all of them, like the village: nobody is told who did
// it, nor who made it fail. No rule reads them.

/** Plants that are pulled out when they were already restless, in a journey. */
const LATE = 40;
/** Plants pulled out in a stretch without waking any: not planting is no feat. */
const TENDED = 12;

const OF_BOSS: Readonly<Partial<Record<BossKind, FeatId>>> = {
  [Boss.NestQueen]: Feat.Queen,
  [Boss.EmberColossus]: Feat.Ember,
  [Boss.WhiteHunger]: Feat.Hunger,
};

const sum = (days: readonly DayTale[], of: (day: DayTale) => number): number =>
  days.reduce((all, day) => all + of(day), 0);

/** Those of a stretch that has just been outlived. `won`: with it, the journey. */
export function featsOf({ days }: { days: readonly DayTale[] }, stretch: number, won: boolean): FeatId[] {
  const here = days.filter((day) => day.stretch === stretch),
    pulled = sum(here, (day) => day.harvested + day.saved);
  return [
    ...days.flatMap(({ fell }) => fell.flatMap((boss) => OF_BOSS[boss] ?? [])),
    ...(won ? [Feat.Journey] : []),
    ...(pulled >= TENDED && here.every(({ awakened }) => awakened === 0) ? [Feat.Asleep] : []),
    // Of a journey from before they were counted, nobody knows.
    ...(here.length > 0 && here.every(({ falls }) => falls === 0) ? [Feat.Standing] : []),
    ...(sum(days, ({ saved }) => saved) >= LATE ? [Feat.Late] : []),
  ];
}

const isWhole = (village: Village): boolean =>
  Object.entries(BUILDINGS).every(([key, { levels }]) => {
    const id = Number(key);
    return isBuilding(id) && levels.length > 0 && worksOf(village, id).level === levels.length;
  });

/** The same village with those, once each. The same object if there is nothing new. */
export function remember(village: Village, feats: readonly FeatId[]): Village {
  const known = village.feats ?? [],
    all = [...new Set([...known, ...feats, ...(isWhole(village) ? [Feat.Whole] : [])])].toSorted((a, b) => a - b);
  return all.length === known.length ? village : { ...village, feats: all };
}

/** When a stretch has been outlived. */
export function rememberStretch(w: World, won: boolean): void {
  w.village = remember(w.village, featsOf(w.chronicle().before, w.stretch, won));
}
