/** What the cards and the interface can ask for. `pnpm sonidos` says which ones nobody has made yet. */
export const SOUND_NAMES = [
  'shoot',
  'burst',
  'flame',
  'throwBomb',
  'boom',
  'dash',
  'step',
  'hurt',
  'down',
  'revive',
  'plant',
  'water',
  'harvest',
  'pickup',
  'feed',
  'feedChili',
  'feedPumpkin',
  'eaten',
  'awakenCorn',
  'awakenChili',
  'awakenPumpkin',
  'hit',
  'hitPlant',
  'bounce',
  'burn',
  'catch',
  'stoneHit',
  'wick',
  'spice',
  'thorns',
  'barrow',
  'kill',
  'nestBreak',
  'tickWarn',
  'tickBite',
  'waspWarn',
  'waspSpit',
  'locustEat',
  'cornWarn',
  'cornFire',
  'chiliWarn',
  'chiliCharge',
  'pumpkinWarn',
  'slam',
  'heart',
  'beastStep',
  'beastHungry',
  'night',
  'dawn',
  'victory',
  'defeat',
  'sap',
  'offer',
  'upgrade',
  'bed',
  'accept',
  'cancel',
  'choose',
  'hatch',
  'locustWarn',
  'spent',
  'loose',
  'gnaw',
  'ripe',
  'restlessCorn',
  'restlessChili',
  'restlessPumpkin',
  'wakingRise',
  'wakingLast',
  'wakingGather',
  'saved',
  'justInTime',
  'drop',
  'expiring',
  'wither',
  'help',
  'join',
  'leave',
  'beastSnort',
  'beastRumble',
  'beastPain',
  'beastRun',
  'beastHeal',
  'open',
  'denied',
  'last',
  'full',
  'alarm',
  'heartLow',
  'lifeLow',
  'pierce',
  'beastPleased',
  'beastSigh',
  'beastFull',
  'cradle',
  'bounty',
  'feast',
  'boon',
  'boonBuild',
  'spill',
  'nearPass',
  'arrivePass',
  'passOpens',
  'lastNight',
  'assault',
  'onward',
  'queenClimb',
  'queenStep',
  'queenEat',
  'queenSwallow',
  'queenReel',
  'queenWarn',
  'queenSlam',
  'queenGape',
  'queenDive',
  'queenDeath',
  'queenLay',
  'queenMend',
  'queenTorn',
  'broodBeats',
  'queenShed',
  'queenAim',
  'queenAimAgain',
  'queenRages',
  'queenCharge',
  'queenStuck',
  'queenSkid',
  'queenFlees',
  'forestGrows',
  'sunShuts',
  'emberClimb',
  'emberStep',
  'emberWarn',
  'emberChain',
  'emberSlam',
  'emberGape',
  'emberGlow',
  'emberCrack',
  'emberShed',
  'emberStoke',
  'emberPour',
  'emberOpen',
  'emberKindle',
  'emberSwell',
  'emberLava',
  'emberDeath',
  'hungerClimb',
  'hungerStep',
  'hungerWarn',
  'hungerLoom',
  'hungerSlam',
  'hungerGape',
  'hungerLurk',
  'hungerMaw',
  'hungerInhale',
  'hungerBlast',
  'hungerChoke',
  'hungerCrack',
  'hungerScatter',
  'hungerWind',
  'hungerBared',
  'hungerGust',
  'hungerHollow',
  'hungerCrave',
  'hungerGorge',
  'hungerFreeze',
  'hungerThaw',
  'hungerDeath',
  'lieDown',
  'give',
  'relic',
  'plank',
  'hammer',
  'built',
  'treeGrows',
  'dayBlooms',
  'dayWithers',
  'treeBlooms',
  'treeSprouts',
  'restlessOnion',
  'awakenOnion',
  'onionWarn',
  'onionSob',
  'onionCry',
  'onionPeel',
  'onionShake',
  'hollow',
  'feedOnion',
  'song',
  'toss',
  'munch',
  'guardBreaks',
  'bell',
  'hatSprouts',
  'hatSwells',
  'hatOpens',
  'hatLands',
  'hillBeats',
  'hillOpens',
  'hillBirds',
  'hillStrains',
  'hillBreaks',
  'hillLands',
  'hillRises',
  'hillCalls',
  'hillTreads',
  'hillPasses',
  'lessonAsk',
  'lessonBud',
  'lessonWarn',
  'lessonThanks',
  'nightfall',
  'beastSing',
] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

/** `silent`: on purpose. `missing`: it should sound, and nobody has even given it a name. */
export type Cue = SoundName | 'silent' | 'missing';

/** Each one has its volume in the settings. */
export const VOLUMES = ['music', 'effects', 'interface'] as const;
export type Volume = (typeof VOLUMES)[number];

/** Warnings and ambience obey the volume of the effects. A warning for somebody else is heard lower. */
export type Group = Volume | 'warnings' | 'ambience';

export interface Sound {
  /** The file it comes in, and where each take is: from which second and for how many. */
  pack: string;
  takes: readonly (readonly [from: number, seconds: number])[];
  group: Exclude<Group, 'music'>;
  /** In dB, over the level of the file. */
  gain: number;
  /** From 1 to 5. When there is no room for all, the lowest ones fall. */
  priority: number;
  /** How many of it can be heard at once. */
  voices: number;
  /** Each time it goes up or down at random, by up to these semitones. */
  pitch: number;
  /** The least time between two of it, in ms. */
  gap: number;
  /** Heard whole up to `full` units of the world, and half as loud `half` units farther. Null: the same everywhere. */
  distance: { full: number; half: number } | null;
  /** How much the music and the ambience go down while it is heard. */
  ducks: 'soft' | 'hard' | null;
}

/** What the game is like now, for the music and the ambience. */
export const SCENES = ['day', 'night', 'boss', 'beneath', 'won', 'lost'] as const;
/** `boss`: there is one on the shell, and nothing else dares to sing. `beneath`: it is under it, on its way up. */
export type Scene = (typeof SCENES)[number];

/** What a recording comes in. Every browser plays one of them. */
export type Format = 'webm' | 'm4a';

/**
 * How many bytes of the file it takes, and how many seconds of sound come in it before its place in the loop. A decoder
 * needs a little of what comes before to give the right wave.
 */
export type Part = readonly [bytes: number, lead: number];

/** Something that repeats without end. All of them count the time from the same moment, whether they are heard or not. */
export interface Loop {
  group: 'music' | 'ambience';
  gain: number;
  scenes: readonly Scene[];
  /** What it takes to start again. */
  seconds: number;
  /** It only comes in or goes out on a beat of these seconds. 0: at any time. */
  beat: number;
  /**
   * Its file is several, one after another, each with an equal part of the loop: this way they are decoded one at a
   * time. `pnpm sonidos partir` cuts them without losing anything.
   */
  parts: Readonly<Record<Format, readonly Part[]>>;
}

/**
 * When a file is needed, in the order in which it matters. `menu`: with the page open. `game`: as soon as there is one,
 * and before its first night. `end`: near the end of the journey, good or bad. `boss`, `ember` and `hunger`: at the pass where that
 * boss waits. `return`: at the last one, before the Queen comes back. `village`: on the way down to it. `entrance`: while the
 * scene that opens the game is told. `hill`: then, and near the end, for the two that close it. `day` and `night`: what plays
 * then. `occasions.ts` says when each one comes.
 */
export const OCCASIONS = [
  'menu',
  'entrance',
  'hill',
  'game',
  'end',
  'boss',
  'fury',
  'return',
  'ember',
  'hunger',
  'village',
  'day',
  'night',
] as const;
export type Occasion = (typeof OCCASIONS)[number];

/** What `set/manifest.json` says of a set of recorded sounds. AGENTS.md explains how to add one. */
export interface Manifest {
  /**
   * The files without their extension, and when each one is needed. They are asked for then and not before, those of the
   * same moment in this order. Each one comes as .webm and as .m4a.
   */
  files: Readonly<Record<string, Occasion>>;
  sounds: Readonly<Partial<Record<SoundName, Sound>>>;
  /** By the name of its file. */
  loops: Readonly<Record<string, Loop>>;
}

export const fromDb = (db: number): number => 10 ** (db / 20);
