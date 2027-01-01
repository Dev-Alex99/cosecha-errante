import { BEAST, Boss, Leg, Phase, type BossKind, type Snapshot } from '@ce/shared';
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

/** Neither on the way there nor in the village after it. */
const isPass = (leg: number): boolean => leg === Leg.Pass || leg === Leg.LastNight || leg === Leg.Return;
/** The one of the forest, or the one that ends the journey, wherever that is. */
const hasQueen = ({ leg }: Snapshot, boss: BossKind | null, last: boolean): boolean =>
  isPass(leg) && (last || boss === Boss.NestQueen);

/** Whether its files are already needed, or soon will be. */
const COMES: Readonly<Record<Occasion, (s: Snapshot, boss: BossKind | null, last: boolean) => boolean>> = {
  menu: () => true,
  // It is told before there is a game: whoever tells it asks for them.
  entrance: () => false,
  game: () => true,
  end: ({ beastHp, food, leg }) =>
    beastHp < BEAST.hp * NEAR_THE_END.life || food < NEAR_THE_END.food || leg !== Leg.Road,
  // Each boss comes when the last night of its biome falls.
  boss: hasQueen,
  fury: hasQueen,
  ember: ({ leg }, boss) => isPass(leg) && leg !== Leg.Return && boss === Boss.EmberColossus,
  hunger: ({ leg }, boss) => isPass(leg) && leg !== Leg.Return && boss === Boss.WhiteHunger,
  village: ({ leg }) => leg === Leg.Descent || leg === Leg.Village,
  day: (s) => !isDark(s) || isLate(s),
  night: (s) => isDark(s) || (s.phase === Phase.Playing && isLate(s)),
};
const BY_NIGHT: readonly Occasion[] = [...OCCASIONS.filter((occasion) => occasion !== 'day'), 'day'];

/** What the game needs by now where that boss waits (`last`: and at the end of the journey), and in what order: of the music, first the one that should be playing. */
export const occasionsOf = (s: Snapshot, boss: BossKind | null, last = false): Occasion[] =>
  (isDark(s) ? BY_NIGHT : OCCASIONS).filter((occasion) => COMES[occasion](s, boss, last));

/** Whether midday, dusk, midnight or dawn has come between two snapshots: something is needed then, or soon will be. */
export const turned = (before: Snapshot, s: Snapshot): boolean =>
  before.night !== s.night || isLate(before) !== isLate(s);
