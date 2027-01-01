import { BEAST, Boss, Leg, NIGHT_TICKS, Phase, sec, type BossKind, type Snapshot } from '@ce/shared';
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
/**
 * From here on in the false dawn nothing is left to hear of the boss before her, which may have fallen in the tick before
 * it. The Queen climbs at `LAST_NIGHT.returns`, and to make what is hers takes a fifth of a second.
 */
const GIVES_WAY = sec(1) / NIGHT_TICKS;
/** With her last breath the journey ends, and the clock starts again. */
const isHers = ({ phase, leg, clock }: Snapshot): boolean =>
  leg === Leg.Return && (phase !== Phase.Playing || clock >= GIVES_WAY);
/** Each boss, at the pass where it waits. The sounds of two of them are never kept at once. */
const waits = (s: Snapshot, here: BossKind | null, boss: BossKind): boolean =>
  isPass(s.leg) && !isHers(s) && here === boss;
/** The one of the forest, or the one that ends the journey, wherever that is. */
const hasQueen = (s: Snapshot, here: BossKind | null): boolean => isHers(s) || waits(s, here, Boss.NestQueen);

const isNearTheEnd = ({ beastHp, food, leg }: Snapshot): boolean =>
  beastHp < BEAST.hp * NEAR_THE_END.life || food < NEAR_THE_END.food || leg !== Leg.Road;

/** Whether its files are already needed, or soon will be. */
const COMES: Readonly<Record<Occasion, (s: Snapshot, boss: BossKind | null, last: boolean) => boolean>> = {
  menu: () => true,
  // It is told before there is a game: whoever tells it asks for them, and for those of the hill.
  entrance: () => false,
  hill: isNearTheEnd,
  game: () => true,
  end: isNearTheEnd,
  // Each boss comes when the last night of its biome falls.
  boss: hasQueen,
  fury: hasQueen,
  return: ({ leg }, _, last) => isPass(leg) && last,
  ember: (s, here) => waits(s, here, Boss.EmberColossus),
  hunger: (s, here) => waits(s, here, Boss.WhiteHunger),
  village: ({ leg }) => leg === Leg.Descent || leg === Leg.Village,
  day: (s) => !isDark(s) || isLate(s),
  night: (s) => isDark(s) || (s.phase === Phase.Playing && isLate(s)),
};
const BY_NIGHT: readonly Occasion[] = [...OCCASIONS.filter((occasion) => occasion !== 'day'), 'day'];

/** What the game needs by now where that boss waits (`last`: and at the end of the journey), and in what order: of the music, first the one that should be playing. */
export const occasionsOf = (s: Snapshot, boss: BossKind | null, last = false): Occasion[] =>
  (isDark(s) ? BY_NIGHT : OCCASIONS).filter((occasion) => COMES[occasion](s, boss, last));

/** What is let go once it is over, and made again if it comes back: it is only heard in some parts of a journey. */
export const PASSING: readonly Occasion[] = ['boss', 'fury', 'return', 'ember', 'hunger', 'village'];
/** Something of what was just left behind may still be heard: of a boss on the way down, and of the village as a day starts. */
const lingers = (s: Snapshot): boolean => s.leg === Leg.Descent || (s.leg === Leg.Road && !s.night && !isLate(s));

/** What nobody will hear again until it is asked for once more. */
export const overOf = (s: Snapshot, boss: BossKind | null, last = false): Occasion[] =>
  lingers(s) ? [] : PASSING.filter((occasion) => !COMES[occasion](s, boss, last));

/** Whether midday, dusk, midnight or dawn has come between two snapshots: something is needed then, or soon will be. */
export const turned = (before: Snapshot, s: Snapshot): boolean =>
  before.night !== s.night || isLate(before) !== isLate(s);
