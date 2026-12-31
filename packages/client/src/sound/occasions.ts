import { BEAST, BIOMES, EnemyKind, Leg, Phase, type BiomeId, type Snapshot } from '@ce/shared';
import { OCCASIONS, type Occasion } from './sounds.ts';

/**
 * From this part of a day or a night on, what the next one needs is asked for: 30 and 22 s before. At 25 kB/s, the
 * loops of the first night still arrive before it falls.
 */
const HALFWAY = 0.5;
/**
 * The end is near when the beast has less than this part of its life, less than this food, or is
 * already at the pass: from there, to win takes a whole night at least.
 */
const NEAR_THE_END = { life: 0.9, food: 30 } as const;

const isLate = ({ clock }: Snapshot): boolean => clock > HALFWAY;
const isDark = ({ phase, night }: Snapshot): boolean => phase === Phase.Playing && night;

/** Whether its files are already needed, or soon will be. */
const isPass = (leg: number): boolean => leg === Leg.Pass || leg === Leg.LastNight;

const COMES: Readonly<Record<Occasion, (s: Snapshot, here: BiomeId) => boolean>> = {
  menu: () => true,
  game: () => true,
  end: ({ beastHp, food, leg }) =>
    beastHp < BEAST.hp * NEAR_THE_END.life || food < NEAR_THE_END.food || leg !== Leg.Road,
  // Each boss comes when the last night of its biome falls.
  boss: ({ leg }, here) => isPass(leg) && BIOMES[here].boss === EnemyKind.NestQueen,
  ember: ({ leg }, here) => isPass(leg) && BIOMES[here].boss === EnemyKind.EmberColossus,
  day: (s) => !isDark(s) || isLate(s),
  night: (s) => isDark(s) || (s.phase === Phase.Playing && isLate(s)),
};
const BY_NIGHT: readonly Occasion[] = [...OCCASIONS.filter((occasion) => occasion !== 'day'), 'day'];

/** What the game needs by now in that biome, and in what order: of the music, first the one that should be playing. */
export const occasionsOf = (s: Snapshot, here: BiomeId): Occasion[] =>
  (isDark(s) ? BY_NIGHT : OCCASIONS).filter((occasion) => COMES[occasion](s, here));

/** Whether midday, dusk, midnight or dawn has come between two snapshots: something is needed then, or soon will be. */
export const turned = (before: Snapshot, s: Snapshot): boolean =>
  before.night !== s.night || isLate(before) !== isLate(s);
