import { BEAST, BOSSES, Phase, type Snapshot } from '@ce/shared';
import { OCCASIONS, type Occasion } from './sounds.ts';

/**
 * From this part of a day or a night on, what the next one needs is asked for: 30 and 22 s before. At 25 kB/s, the
 * loops of the first night still arrive before it falls.
 */
const HALFWAY = 0.5;
/**
 * The end is near when the beast has less than this part of its life, less than this food, or has walked this part of the
 * way. In 336 games of bots, what is heard then took at least 7 s more to come.
 */
const NEAR_THE_END = { life: 0.9, food: 30, progress: 0.9 } as const;

const isLate = ({ clock }: Snapshot): boolean => clock > HALFWAY;
const isDark = ({ phase, night }: Snapshot): boolean => phase === Phase.Playing && night;

/** Whether its files are already needed, or soon will be. */
const COMES: Readonly<Record<Occasion, (s: Snapshot) => boolean>> = {
  menu: () => true,
  game: () => true,
  end: ({ beastHp, food, progress }) =>
    beastHp < BEAST.hp * NEAR_THE_END.life || food < NEAR_THE_END.food || progress > NEAR_THE_END.progress,
  boss: ({ day }) => BOSSES.some(({ def }) => def.night === day),
  day: (s) => !isDark(s) || isLate(s),
  night: (s) => isDark(s) || (s.phase === Phase.Playing && isLate(s)),
};
const BY_NIGHT: readonly Occasion[] = [...OCCASIONS.filter((occasion) => occasion !== 'day'), 'day'];

/** What the game needs by now, and in what order: of the music, first the one that should be playing. */
export const occasionsOf = (s: Snapshot): Occasion[] =>
  (isDark(s) ? BY_NIGHT : OCCASIONS).filter((occasion) => COMES[occasion](s));

/** Whether midday, dusk, midnight or dawn has come between two snapshots: something is needed then, or soon will be. */
export const turned = (before: Snapshot, s: Snapshot): boolean =>
  before.night !== s.night || isLate(before) !== isLate(s);
