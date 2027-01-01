import {
  BIOMES,
  Biome,
  Leg,
  NIGHT_TICKS,
  Phase,
  STRETCHES,
  isLastStretch,
  sec,
  type BiomeId,
  type Snapshot,
} from '../../packages/shared/src/index.ts';
import { PASSING, occasionsOf, overOf } from '../../packages/client/src/sound/occasions.ts';
import type { Occasion } from '../../packages/client/src/sound/sounds.ts';

type Moment = Pick<Snapshot, 'phase' | 'leg' | 'night' | 'clock'>;
/** The start and the end of a day or a night of each part of a stretch. */
const partOf = (leg: Leg, night: boolean): Moment[] =>
  [0, 0.9].map((clock) => ({ phase: Phase.Playing, leg, night, clock }));
const STRETCH = [
  ...partOf(Leg.Road, false),
  ...partOf(Leg.Road, true),
  ...partOf(Leg.Pass, false),
  ...partOf(Leg.LastNight, true),
];
const VILLAGE = [...partOf(Leg.Descent, false), ...partOf(Leg.Village, false)];
const RETURN = [0, sec(2) / NIGHT_TICKS, 0.9].map((clock) => ({
  phase: Phase.Playing,
  leg: Leg.Return,
  night: true,
  clock,
}));

/** What the game keeps of each moment through a whole journey by those lands, one after another, and then in another one. */
export function keptIn(lands: readonly BiomeId[]): { at: Moment; stretch: number; kept: Set<Occasion> }[] {
  let kept = new Set<Occasion>();
  return [...lands, lands[0]].flatMap((here, i) => {
    const stretch = i % STRETCHES,
      last = isLastStretch({ stretch });
    return [...STRETCH, ...(last ? RETURN : VILLAGE)].map((at) => {
      const s = { beastHp: 0, food: 0, ...at } as Snapshot,
        { boss } = BIOMES[here],
        over = overOf(s, boss, last);
      // Before asking for the next ones, as `Library.prepare` does.
      kept = new Set([...[...kept].filter((one) => !over.includes(one)), ...occasionsOf(s, boss, last)]);
      return { at, stretch, kept };
    });
  });
}

/** The forest is always first. */
export const JOURNEYS = [
  [Biome.Forest, Biome.Volcano, Biome.Ice],
  [Biome.Forest, Biome.Ice, Biome.Volcano],
] as const;

/** Of what those files take in memory, by their name, the most that there is at once: the rest is let go by then. */
export function mostKept(files: Readonly<Record<string, number>>): number {
  const sizeOf = (names: readonly string[]): number => names.reduce((sum, name) => sum + (files[name] ?? 0), 0);
  const always = Object.keys(files).filter((name) => !(PASSING as readonly string[]).includes(name));
  const passing = JOURNEYS.flatMap((lands) =>
    keptIn(lands).map(({ kept }) => sizeOf(PASSING.filter((one) => kept.has(one)))),
  );
  return sizeOf(always) + Math.max(...passing);
}
