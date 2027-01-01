import {
  BIOMES,
  Boss,
  Crop,
  Leg,
  Phase,
  USUAL_SEEDS,
  isLastNight,
  isLastStretch,
  openedBy,
  waiting,
  type BossKind,
  type CropKind,
  type RunState,
  type Snapshot,
} from '@ce/shared';
import type { LaterPack } from './art/drawing.ts';

// When each part of the code and each pack of drawings is asked for. Of those of a stretch of the journey, nothing
// travels until the beast gets close: whoever opens the menu downloads only what is seen there and in the first minutes.
// The biomes have their own way (render/countries.ts), and so have the sounds (sound/occasions.ts).

/** The parts of the code: see `CODE` (code.ts), which says where each one is. */
export const CODE_NAMES = [
  'play',
  'solo',
  'outlines',
  'sound',
  'choices',
  'cards',
  'letters',
  'map',
  'room',
  'pages',
  'end',
  'seeds',
  'lands',
  'waking',
  'onion',
  'turnip',
  'pass',
  'boss',
  'queen',
  'fury',
  'ember',
  'hunger',
  'village',
  'vigil',
  'crafts',
] as const;
export type CodeName = (typeof CODE_NAMES)[number];
/** For the first two somebody waits: see main.ts. */
type LaterCode = Exclude<CodeName, 'play' | 'solo'>;

/** Each list, in the order in which it is needed. */
export interface Things {
  code: readonly LaterCode[];
  drawings: readonly LaterPack[];
}

/**
 * With the menu, after what nobody plays without: the room, which is the next thing that anybody sees and does not open
 * without it, what is heard there and what takes a while to be painted.
 */
export const WITH_MENU: readonly LaterCode[] = ['room', 'pages', 'sound', 'lands'];
/** Of any day and any night, from when somebody goes into a game. The map is seen as soon as it starts. */
export const OF_THE_ROAD: Things = {
  code: ['room', 'pages', 'outlines', 'sound', 'map', 'letters', 'lands', 'cards', 'choices', 'waking', 'end'],
  drawings: ['day', 'waking', 'awakened', 'night'],
};
/** Of a crop that not every journey carries: it can be planted as soon as it starts. */
export const OF_EACH_CROP: Readonly<Partial<Record<CropKind, Things>>> = {
  [Crop.Onion]: { code: ['onion'], drawings: ['onion'] },
  [Crop.Turnip]: { code: ['turnip'], drawings: ['turnip'] },
};
/** What chooses among them, for whoever has more than the beast can carry. */
export const OF_THE_CHOICE: Things = { code: ['seeds'], drawings: [] };
export const OF_THE_PASS: Things = { code: ['pass'], drawings: ['pass'] };
export const OF_THE_VILLAGE: Things = { code: ['village', 'vigil'], drawings: ['village'] };
/** Once the workshop stands: what its upgrades make different on whoever wears them and on whoever burns. */
export const OF_THE_WORKSHOP: Things = { code: ['crafts'], drawings: ['crafts'] };
/** `boss` has also what is common to all of them. A new one does not compile without its line. */
export const OF_EACH_BOSS: Readonly<Record<BossKind, Things>> = {
  [Boss.NestQueen]: { code: ['boss', 'queen', 'fury'], drawings: ['boss', 'turns', 'freed'] },
  [Boss.EmberColossus]: { code: ['boss', 'ember'], drawings: ['ember', 'molten'] },
  [Boss.WhiteHunger]: { code: ['boss', 'hunger'], drawings: ['hunger', 'blizzard', 'famine'] },
  [Boss.LastQueen]: { code: ['boss', 'queen', 'fury'], drawings: ['return', 'feast', 'revenge', 'fury', 'farewell'] },
};

/** The crops whose things are needed: before it sets off, also those that can still be chosen. */
export const seedsAhead = (
  { seeds, village }: Pick<RunState, 'seeds' | 'village'>,
  phase: number,
): readonly CropKind[] => (phase === Phase.Lobby ? [...seeds, ...openedBy(village)] : seeds);

/** The part of a stretch from which the beast is close to its pass. There is at least a day and a night left. */
export const CLOSE = 0.5;

/** Where the beast is, as far as this goes. */
const chapterOf = ({ leg, progress }: Pick<Snapshot, 'leg' | 'progress'>): 'road' | 'close' | 'pass' | 'village' => {
  if (leg === Leg.Road) return progress < CLOSE ? 'road' : 'close';
  return leg === Leg.Pass || isLastNight(leg) ? 'pass' : 'village';
};

/** What is needed by then, first what is already on the screen: somebody may have just come in. */
function thingsOf(
  chapter: ReturnType<typeof chapterOf>,
  boss: BossKind | null,
  isLast: boolean,
  seeds: readonly CropKind[],
  crafts: boolean,
): Things {
  const end = [OF_THE_PASS, ...waiting(boss, isLast).map((one) => OF_EACH_BOSS[one])];
  const all = {
    road: [OF_THE_ROAD],
    close: [OF_THE_ROAD, ...end],
    // After the last one there is no village.
    pass: [...end, OF_THE_ROAD, ...(isLast ? [] : [OF_THE_VILLAGE])],
    // The light of the pass goes on over the shell while the beast goes down.
    village: [OF_THE_VILLAGE, OF_THE_PASS, OF_THE_ROAD],
  }[chapter];
  const wanted = [
    ...(seeds.length > USUAL_SEEDS.length ? [OF_THE_CHOICE] : []),
    ...seeds.flatMap((crop) => OF_EACH_CROP[crop] ?? []),
    ...all,
    // Of the workshop, the last: until it comes, what was there before is seen.
    ...(crafts ? [OF_THE_WORKSHOP] : []),
  ];
  return { code: wanted.flatMap(({ code }) => code), drawings: wanted.flatMap(({ drawings }) => drawings) };
}

/** Who waits at the end of this stretch, whether the journey ends there, and the crops. */
export const aheadOf = (run: Pick<RunState, 'biome' | 'stretch' | 'seeds' | 'village'>, phase: number) =>
  [BIOMES[run.biome].boss, isLastStretch(run), seedsAhead(run, phase)] as const;

/** Follows the beast, and says once what each part of its way needs. */
export class Coming {
  private told = '';
  private readonly ask: (things: Things) => void;

  constructor(ask: (things: Things) => void) {
    this.ask = ask;
  }

  /** With each snapshot, and what `aheadOf` says. `crafts`: the workshop stands. */
  step(
    s: Pick<Snapshot, 'leg' | 'progress'>,
    boss: BossKind | null,
    isLast: boolean,
    seeds: readonly CropKind[],
    crafts = false,
  ): void {
    const chapter = chapterOf(s),
      now = `${chapter} ${boss} ${isLast} ${seeds.join()} ${crafts}`;
    if (now === this.told) return;
    this.told = now;
    this.ask(thingsOf(chapter, boss, isLast, seeds, crafts));
  }
}
