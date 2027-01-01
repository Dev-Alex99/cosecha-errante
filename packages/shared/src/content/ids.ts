/**
 * What the network, the recordings and the hash call each piece of content. An id never changes nor gets a second use.
 * New content takes the first one free among those reserved for its kind. If two branches take the same one, the
 * registry (index.ts) stops compiling when they meet: the second to arrive takes the next. In a snapshot there is room
 * for ids up to 31, and up to 15 for the crops.
 */

/** Also the place of the crop in the store, so there are no gaps. Reserved: 4 to 9. Up to 7 they fit in what a recording keeps (seeds.ts). */
export const Crop = { Corn: 0, Chili: 1, Pumpkin: 2, Onion: 3 } as const;
export type CropKind = (typeof Crop)[keyof typeof Crop];

/** Reserved: 6 to 10. */
export const Parasite = { Tick: 0, Wasp: 1, Locust: 2 } as const;
export type ParasiteKind = (typeof Parasite)[keyof typeof Parasite];

/** One for each crop. Reserved: 11 to 17, the id of the crop plus 8. */
export const Awakened = { Corn: 3, Chili: 4, Pumpkin: 5, Onion: 11 } as const satisfies Record<
  keyof typeof Crop,
  number
>;
export type AwakenedKind = (typeof Awakened)[keyof typeof Awakened];

/** Reserved: 18 to 20, one for each biome. The Queen that ends the journey is another one: 24. */
export const Boss = { NestQueen: 18, EmberColossus: 19, WhiteHunger: 20, LastQueen: 24 } as const;
export type BossKind = (typeof Boss)[keyof typeof Boss];

/** Reserved: 21 to 23. */
/** `Brood`: the one that the Queen lays in the middle of a fight. */
export const Nest = { Nest: 21, Brood: 22 } as const;
export type NestKind = (typeof Nest)[keyof typeof Nest];

export const EnemyKind = { ...Parasite, ...Awakened, ...Boss, ...Nest } as const;
export type EnemyKind = (typeof EnemyKind)[keyof typeof EnemyKind];

/** What flies, and what somebody leaves on the ground for a while. Free from 13. */
export const Shot = {
  Pebble: 0,
  Kernel: 1,
  Bomb: 2,
  Spit: 3,
  EnemyKernel: 4,
  HardKernel: 5,
  Swell: 6,
  Lava: 7,
  Frost: 8,
  /** Where the charge of the Queen ends. It does nothing: it is what tells people of it. */
  Rush: 9,
  /** In the air, what it leaves where it breaks, and what its awakened plant cries. */
  Onion: 10,
  Tears: 11,
  Sob: 12,
  OakStone: 13,
  RowKernel: 14,
  /** That of whoever puts a wick in it: on its way, and once it lies on the ground. */
  WickBomb: 15,
  Wick: 16,
  /** Tears that also water. */
  WaterTears: 17,
} as const;
export type ShotKind = (typeof Shot)[keyof typeof Shot];

/** Where the beast walks. The first one is where every game starts. Reserved: 3, for the swamp. */
export const Biome = { Forest: 0, Volcano: 1, Ice: 2 } as const;
export type BiomeId = (typeof Biome)[keyof typeof Biome];

/** What a player takes during a game. Free from 14; the last one is only for the tests. */
export const Upgrade = {
  HardGrain: 0,
  LongEmber: 1,
  HeavyPulp: 2,
  GoodHand: 3,
  Patience: 4,
  BigRation: 5,
  LongCry: 6,
  SlowFire: 7,
  OakSling: 8,
  TightCob: 9,
  WickPumpkin: 10,
  WildSeed: 11,
  Seasoning: 12,
  WaterTears: 13,
  Trial: 255,
} as const;
export type UpgradeId = (typeof Upgrade)[keyof typeof Upgrade];

/** What there is to rebuild in the village. What a village keeps is written with these. Free from 5. */
export const Building = { Granary: 0, Seedhouse: 1, Workshop: 2, Inn: 3, Lookout: 4 } as const;
export type BuildingId = (typeof Building)[keyof typeof Building];

/** What a group is remembered for: see feats.ts. */
export const Feat = {
  Queen: 0,
  Ember: 1,
  Hunger: 2,
  /** A whole journey. */
  Journey: 3,
  /** A stretch without any plant waking up, and one without anybody falling. */
  Asleep: 4,
  Standing: 5,
  /** Many restless plants pulled out in a journey. */
  Late: 6,
  /** All the village rebuilt. */
  Whole: 7,
} as const;
export type FeatId = (typeof Feat)[keyof typeof Feat];

/** Who a player goes as. Everybody starts as the first one, and the inn opens the rest. Reserved: 3 and 4 (issue #262). */
export const Guest = { Usual: 0, Singer: 1, Muleteer: 2 } as const;
export type GuestId = (typeof Guest)[keyof typeof Guest];

/** What the whole team gets for the shell when it outlives a night. Free from 6. */
export const Boon = {
  ExtraBed: 0,
  DeepBarn: 1,
  LiveLanterns: 2,
  StrongRoots: 3,
  Compost: 4,
  Well: 5,
} as const;
export type BoonId = (typeof Boon)[keyof typeof Boon];
