import { forest } from './biomes/forest.ts';
import { ice } from './biomes/ice.ts';
import { volcano } from './biomes/volcano.ts';
import { compost } from './boons/compost.ts';
import { deepBarn } from './boons/deep-barn.ts';
import { extraBed } from './boons/extra-bed.ts';
import { liveLanterns } from './boons/live-lanterns.ts';
import { strongRoots } from './boons/strong-roots.ts';
import { well } from './boons/well.ts';
import { chili } from './crops/chili.ts';
import { corn, hardKernel, kernel, rowKernel } from './crops/corn.ts';
import { onion, tears, thrownOnion } from './crops/onion.ts';
import { bomb, pumpkin, wick, wickBomb } from './crops/pumpkin.ts';
import type {
  AwakenedDef,
  BiomeDef,
  BoonDef,
  BossDef,
  CropDef,
  EnemyDef,
  GuestDef,
  NestDef,
  ParasiteDef,
  ShotDef,
  UpgradeDef,
} from './defs.ts';
import { awakenedChili } from './enemies/awakened-chili.ts';
import { awakenedCorn, enemyKernel } from './enemies/awakened-corn.ts';
import { awakenedOnion, sob } from './enemies/awakened-onion.ts';
import { awakenedPumpkin } from './enemies/awakened-pumpkin.ts';
import { emberColossus } from './enemies/ember-colossus.ts';
import { lava, swell } from './enemies/ember-lava.ts';
import { frost } from './enemies/hunger-ice.ts';
import { locust } from './enemies/locust.ts';
import { lastQueen } from './enemies/last-queen.ts';
import { nestQueen } from './enemies/nest-queen.ts';
import { nest } from './enemies/nest.ts';
import { brood } from './enemies/queen-brood.ts';
import { rush } from './enemies/queen.ts';
import { tick } from './enemies/tick.ts';
import { spit, wasp } from './enemies/wasp.ts';
import { whiteHunger } from './enemies/white-hunger.ts';
import { glutton } from './guests/glutton.ts';
import { goatherd } from './guests/goatherd.ts';
import { muleteer } from './guests/muleteer.ts';
import { singer } from './guests/singer.ts';
import {
  Awakened,
  Biome,
  Boon,
  Boss,
  Crop,
  Feat,
  Guest,
  Nest,
  Parasite,
  Shot,
  Upgrade,
  type AwakenedKind,
  type BiomeId,
  type BoonId,
  type BossKind,
  type CropKind,
  type EnemyKind,
  type FeatId,
  type GuestId,
  type NestKind,
  type ParasiteKind,
  type ShotKind,
  type UpgradeId,
} from './ids.ts';
import { oakStone, pebble } from './sling.ts';
import { barrow } from './upgrades/barrow.ts';
import { bigRation } from './upgrades/big-ration.ts';
import { goodHand } from './upgrades/good-hand.ts';
import { hardGrain } from './upgrades/hard-grain.ts';
import { heavyPulp } from './upgrades/heavy-pulp.ts';
import { longCry } from './upgrades/long-cry.ts';
import { longEmber } from './upgrades/long-ember.ts';
import { oakSling } from './upgrades/oak-sling.ts';
import { seasoning } from './upgrades/seasoning.ts';
import { tightCob } from './upgrades/tight-cob.ts';
import { wickPumpkin } from './upgrades/wick-pumpkin.ts';
import { wildSeed } from './upgrades/wild-seed.ts';
import { patience } from './upgrades/patience.ts';
import { slowFire } from './upgrades/slow-fire.ts';
import { trial } from './upgrades/trial.ts';

export * from './defs.ts';
export * from './ids.ts';
export { BUILDINGS, isBuilding } from './buildings/index.ts';
export { CHILI_CONE, SLOW_FIRE } from './crops/chili.ts';
export { BARROW } from './upgrades/barrow.ts';
export { WILD } from './upgrades/wild-seed.ts';
export { CORN_SHOT } from './crops/corn.ts';
export { TEARS, Weeps, isInTears, weepsOf } from './crops/onion.ts';
export { BOMB } from './crops/pumpkin.ts';
export { EMBER_BLOWS } from './enemies/ember-colossus.ts';
export { LAVA, isInLava } from './enemies/ember-lava.ts';
export { FROST, isInFrost } from './enemies/hunger-ice.ts';
export { HUNGER_BLOWS } from './enemies/white-hunger.ts';
export { SOB, isInSob } from './enemies/awakened-onion.ts';
export { SLAM_RADIUS } from './enemies/awakened-pumpkin.ts';
export { BROOD } from './enemies/queen-brood.ts';
export { FIRST_REIGN } from './enemies/nest-queen.ts';
export { LAST_REIGN } from './enemies/last-queen.ts';
export { QUEEN, type Reign } from './enemies/queen.ts';
export { DISTRACTED } from './enemies/tick.ts';
export { RUNS } from './guests/glutton.ts';
export { slingshot } from './sling.ts';

// The registry: an id without its piece, a piece of the wrong family or two pieces with one id do not compile.

const crops: Readonly<Record<CropKind, CropDef>> = {
  [Crop.Corn]: corn,
  [Crop.Chili]: chili,
  [Crop.Pumpkin]: pumpkin,
  [Crop.Onion]: onion,
};
/** In the order of the store, that is, by id. */
export const CROPS: readonly CropDef[] = Object.values(crops);
export const CROP_COUNT = CROPS.length;
export const isCrop = (id: number): id is CropKind => id in CROPS;
/** What the parasites leave. */
export const LOOT: readonly CropKind[] = Object.values(Crop).filter((crop) => crops[crop].looted);

const parasites = {
  [Parasite.Tick]: tick,
  [Parasite.Wasp]: wasp,
  [Parasite.Locust]: locust,
} as const satisfies Record<ParasiteKind, ParasiteDef>;
const awakened = {
  [Awakened.Corn]: awakenedCorn,
  [Awakened.Chili]: awakenedChili,
  [Awakened.Pumpkin]: awakenedPumpkin,
  [Awakened.Onion]: awakenedOnion,
} as const satisfies Record<AwakenedKind, AwakenedDef>;
const bosses = {
  [Boss.NestQueen]: nestQueen,
  [Boss.EmberColossus]: emberColossus,
  [Boss.WhiteHunger]: whiteHunger,
  [Boss.LastQueen]: lastQueen,
} as const satisfies Record<BossKind, BossDef>;
const nests = { [Nest.Nest]: nest, [Nest.Brood]: brood } as const satisfies Record<NestKind, NestDef>;
const enemies = { ...parasites, ...awakened, ...bosses, ...nests };
export const ENEMIES: Readonly<Record<EnemyKind, EnemyDef>> = enemies;
/** The one rule of what can be hit, for every weapon and for the shots that the client shows without waiting. */
export const canBeHit = ({ kind, state, hp }: { kind: EnemyKind; state: string; hp: number }): boolean =>
  hp > 0 && !ENEMIES[kind].states[state].untouchable;
/** The names of the states of one enemy: whoever draws it must know them all. */
export type StateOf<K extends EnemyKind> = keyof (typeof enemies)[K]['states'] & string;
const firstNight = ({ nights }: ParasiteDef): number => nights.findIndex((weight) => weight > 0);
/** By the night they first come and by id. Another order would change every game, although not how often each comes. */
export const PARASITES: readonly { readonly kind: ParasiteKind; readonly def: ParasiteDef }[] = Object.values(Parasite)
  .map((kind) => ({ kind, def: parasites[kind] }))
  .toSorted((a, b) => firstNight(a.def) - firstNight(b.def) || a.kind - b.kind);

export const BOSSES: readonly { readonly kind: BossKind; readonly def: BossDef }[] = Object.values<BossKind>(Boss).map(
  (kind) => ({
    kind,
    def: bosses[kind],
  }),
);

export const SHOTS: Readonly<Record<ShotKind, ShotDef>> = {
  [Shot.Pebble]: pebble,
  [Shot.Kernel]: kernel,
  [Shot.Bomb]: bomb,
  [Shot.Spit]: spit,
  [Shot.EnemyKernel]: enemyKernel,
  [Shot.HardKernel]: hardKernel,
  [Shot.OakStone]: oakStone,
  [Shot.RowKernel]: rowKernel,
  [Shot.WickBomb]: wickBomb,
  [Shot.Wick]: wick,
  [Shot.Swell]: swell,
  [Shot.Lava]: lava,
  [Shot.Frost]: frost,
  [Shot.Rush]: rush,
  [Shot.Onion]: thrownOnion,
  [Shot.Tears]: tears,
  [Shot.Sob]: sob,
};

export const UPGRADES: Readonly<Record<UpgradeId, UpgradeDef>> = {
  [Upgrade.HardGrain]: hardGrain,
  [Upgrade.LongEmber]: longEmber,
  [Upgrade.HeavyPulp]: heavyPulp,
  [Upgrade.GoodHand]: goodHand,
  [Upgrade.Patience]: patience,
  [Upgrade.BigRation]: bigRation,
  [Upgrade.LongCry]: longCry,
  [Upgrade.SlowFire]: slowFire,
  [Upgrade.OakSling]: oakSling,
  [Upgrade.TightCob]: tightCob,
  [Upgrade.WickPumpkin]: wickPumpkin,
  [Upgrade.WildSeed]: wildSeed,
  [Upgrade.Seasoning]: seasoning,
  [Upgrade.Barrow]: barrow,
  [Upgrade.Trial]: trial,
};
export const BIOMES: Readonly<Record<BiomeId, BiomeDef>> = {
  [Biome.Forest]: forest,
  [Biome.Volcano]: volcano,
  [Biome.Ice]: ice,
};
export const isBiome = (id: unknown): id is BiomeId => typeof id === 'number' && id in BIOMES;

/** Those of a real game, by id: in the order they are offered. */
export const OFFERED: readonly UpgradeId[] = Object.values(Upgrade).filter(
  (id) => id !== Upgrade.Trial && id !== Upgrade.Barrow,
);
export const isUpgrade = (id: unknown): id is UpgradeId => typeof id === 'number' && id in UPGRADES;

export const GUESTS: Readonly<Record<GuestId, GuestDef>> = {
  [Guest.Usual]: { name: 'De siempre', level: 0, stats: {} },
  [Guest.Singer]: singer,
  [Guest.Muleteer]: muleteer,
  [Guest.Goatherd]: goatherd,
  [Guest.Glutton]: glutton,
};
const FEATS: ReadonlySet<unknown> = new Set(Object.values(Feat));
export const isFeat = (id: unknown): id is FeatId => FEATS.has(id);
export const isGuest = (id: unknown): id is GuestId => typeof id === 'number' && id in GUESTS;

export const BOONS: Readonly<Record<BoonId, BoonDef>> = {
  [Boon.ExtraBed]: extraBed,
  [Boon.DeepBarn]: deepBarn,
  [Boon.LiveLanterns]: liveLanterns,
  [Boon.StrongRoots]: strongRoots,
  [Boon.Compost]: compost,
  [Boon.Well]: well,
};
export const isBoon = (id: unknown): id is BoonId => typeof id === 'number' && id in BOONS;
