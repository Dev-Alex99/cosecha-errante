import {
  BIOMES,
  Boss,
  Crop,
  Leg,
  isLastNight,
  isLastStretch,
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
  'lands',
  'waking',
  'onion',
  'guide',
  'pass',
  'boss',
  'queen',
  'fury',
  'ember',
  'hunger',
  'village',
  'vigil',
  'crafts',
  'entrance',
  'twilight',
  'epilogue',
  'gamepad',
] as const;
export type CodeName = (typeof CODE_NAMES)[number];
/** For the first two somebody waits, and the scene that opens the game is no part of any, nor is what only a gamepad needs: see main.ts. */
type LaterCode = Exclude<CodeName, 'play' | 'solo' | 'entrance' | 'gamepad'>;

/** The drawings of the scene that opens the game, in the order in which they are seen. Those of the end have the same ones. */
export const OF_THE_SCENE = ['entrance', 'vistas'] as const satisfies readonly LaterPack[];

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
/** The same while the scene that opens the game is told, which cannot be seen before its land, and some of its night. */
export const WITH_THE_SCENE: readonly LaterCode[] = ['lands', 'sound', 'room', 'pages', 'waking', 'outlines'];
/** Of any day and any night, from when somebody goes into a game. The map is seen as soon as it starts. */
export const OF_THE_ROAD: Things = {
  code: [
    'room',
    'pages',
    'outlines',
    'sound',
    'guide',
    'map',
    'letters',
    'lands',
    'cards',
    'choices',
    'waking',
    'twilight',
    'end',
  ],
  drawings: ['day', 'waking', 'awakened', 'night'],
};
/** Of a crop that not every journey carries: it can be planted as soon as it starts. */
export const OF_EACH_CROP: Readonly<Partial<Record<CropKind, Things>>> = {
  [Crop.Onion]: { code: ['onion'], drawings: ['onion'] },
};
export const OF_THE_PASS: Things = { code: ['pass'], drawings: ['pass'] };
export const OF_THE_VILLAGE: Things = { code: ['village', 'vigil'], drawings: ['village'] };
/**
 * What tells how the journey ends. After the first night, and after everything else: whoever gets to the end before it
 * comes goes straight to the tree.
 */
export const OF_THE_END: Things = { code: ['epilogue'], drawings: OF_THE_SCENE };
/** Once the workshop stands: what its upgrades make different on whoever wears them and on whoever burns. */
export const OF_THE_WORKSHOP: Things = { code: ['crafts'], drawings: ['crafts'] };
/** `boss` has also what is common to all of them. A new one does not compile without its line. */
export const OF_EACH_BOSS: Readonly<Record<BossKind, Things>> = {
  [Boss.NestQueen]: { code: ['boss', 'queen', 'fury'], drawings: ['boss', 'turns', 'freed'] },
  [Boss.EmberColossus]: { code: ['boss', 'ember'], drawings: ['ember', 'molten'] },
  [Boss.WhiteHunger]: { code: ['boss', 'hunger'], drawings: ['hunger', 'blizzard', 'famine'] },
  [Boss.LastQueen]: { code: ['boss', 'queen', 'fury'], drawings: ['return', 'feast', 'revenge', 'fury', 'farewell'] },
};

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
  raised: boolean,
): Things {
  const end = [OF_THE_PASS, ...waiting(boss, isLast).map((one) => OF_EACH_BOSS[one])],
    // The hill has what the group has raised. Whoever has come back in the last stretch has not been in the village.
    told = [...(isLast && raised ? [{ code: [], drawings: OF_THE_VILLAGE.drawings }] : []), OF_THE_END];
  const all = {
    road: [OF_THE_ROAD],
    close: [OF_THE_ROAD, ...end, ...told],
    // After the last one there is no village.
    pass: [...end, OF_THE_ROAD, ...(isLast ? [] : [OF_THE_VILLAGE]), ...told],
    // The light of the pass goes on over the shell while the beast goes down.
    village: [OF_THE_VILLAGE, OF_THE_PASS, OF_THE_ROAD, OF_THE_END],
  }[chapter];
  const wanted = [
    ...seeds.flatMap((crop) => OF_EACH_CROP[crop] ?? []),
    ...all,
    // Of the workshop, the last: until it comes, what was there before is seen.
    ...(crafts ? [OF_THE_WORKSHOP] : []),
  ];
  return { code: wanted.flatMap(({ code }) => code), drawings: wanted.flatMap(({ drawings }) => drawings) };
}

/** Follows the beast, and says once what each part of its way needs. */
export class Coming {
  private told = '';
  private readonly ask: (things: Things) => void;

  constructor(ask: (things: Things) => void) {
    this.ask = ask;
  }

  /** Something that was left out is needed now: with the next snapshot it says it all once more. */
  again(): void {
    this.told = '';
  }

  /** With each snapshot, and with what is known of the journey. */
  follow(
    s: Pick<Snapshot, 'leg' | 'progress'>,
    run: Pick<RunState, 'biome' | 'stretch' | 'seeds' | 'village'>,
    crafts: boolean,
  ): void {
    const raised = Object.values(run.village.works).some(({ level }) => level > 0);
    this.step(s, BIOMES[run.biome].boss, isLastStretch(run), run.seeds, crafts, raised);
  }

  /**
   * `boss`: who waits at the end of this stretch. `isLast`: the journey ends there. `crafts`: the workshop
   * stands. `raised`: something does, whatever it is.
   */
  step(
    s: Pick<Snapshot, 'leg' | 'progress'>,
    boss: BossKind | null,
    isLast: boolean,
    seeds: readonly CropKind[],
    crafts = false,
    raised = crafts,
  ): void {
    const chapter = chapterOf(s),
      now = `${chapter} ${boss} ${isLast} ${seeds.join()} ${crafts} ${raised}`;
    if (now === this.told) return;
    this.told = now;
    this.ask(thingsOf(chapter, boss, isLast, seeds, crafts, raised));
  }
}
