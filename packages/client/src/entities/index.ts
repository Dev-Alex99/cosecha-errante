import {
  Boon,
  Crop,
  EnemyKind,
  Shot,
  Upgrade,
  type BoonId,
  type CropKind,
  type ShotKind,
  type StateOf,
  type UpgradeId,
} from '@ce/shared';
import type { BoonCard, CropCard, EnemyCard, ShotCard, UpgradeCard } from './card.ts';
import { compost } from './boons/compost.ts';
import { deepBarn } from './boons/deep-barn.ts';
import { extraBed } from './boons/extra-bed.ts';
import { liveLanterns } from './boons/live-lanterns.ts';
import { strongRoots } from './boons/strong-roots.ts';
import { well } from './boons/well.ts';
import { chili } from './crops/chili.ts';
import { corn, hardKernel, kernel } from './crops/corn.ts';
import { bomb, pumpkin } from './crops/pumpkin.ts';
import { awakenedChili } from './enemies/awakened-chili.ts';
import { awakenedCorn, enemyKernel } from './enemies/awakened-corn.ts';
import { awakenedPumpkin } from './enemies/awakened-pumpkin.ts';
import { emberColossus, lava, swell } from './enemies/ember-colossus.ts';
import { frost, whiteHunger } from './enemies/white-hunger.ts';
import { locust } from './enemies/locust.ts';
import { nestQueen } from './enemies/nest-queen.ts';
import { nest } from './enemies/nest.ts';
import { tick } from './enemies/tick.ts';
import { spit, wasp } from './enemies/wasp.ts';
import { pebble } from './sling.ts';
import { bigRation } from './upgrades/big-ration.ts';
import { goodHand } from './upgrades/good-hand.ts';
import { hardGrain } from './upgrades/hard-grain.ts';
import { heavyPulp } from './upgrades/heavy-pulp.ts';
import { longEmber } from './upgrades/long-ember.ts';
import { patience } from './upgrades/patience.ts';

// The registry: an id without its card, or a card without one of the states of its enemy, does not compile. Those of the
// events are in events.ts.

export const CROP_CARDS: Readonly<Record<CropKind, CropCard>> = {
  [Crop.Corn]: corn,
  [Crop.Chili]: chili,
  [Crop.Pumpkin]: pumpkin,
};

const enemies: { readonly [K in EnemyKind]: EnemyCard<StateOf<K>> } = {
  [EnemyKind.Tick]: tick,
  [EnemyKind.Wasp]: wasp,
  [EnemyKind.Locust]: locust,
  [EnemyKind.Corn]: awakenedCorn,
  [EnemyKind.Chili]: awakenedChili,
  [EnemyKind.Pumpkin]: awakenedPumpkin,
  [EnemyKind.NestQueen]: nestQueen,
  [EnemyKind.EmberColossus]: emberColossus,
  [EnemyKind.WhiteHunger]: whiteHunger,
  [EnemyKind.Nest]: nest,
};
/** By any state: `onlyKnown` (known.ts) leaves only those of each enemy. */
export const ENEMY_CARDS: Readonly<Record<EnemyKind, EnemyCard>> = enemies;

export const SHOT_CARDS: Readonly<Record<ShotKind, ShotCard>> = {
  [Shot.Pebble]: pebble,
  [Shot.Kernel]: kernel,
  [Shot.Bomb]: bomb,
  [Shot.Spit]: spit,
  [Shot.EnemyKernel]: enemyKernel,
  [Shot.HardKernel]: hardKernel,
  [Shot.Swell]: swell,
  [Shot.Lava]: lava,
  [Shot.Frost]: frost,
};

/** Those that a game offers: the one of the tests has none. */
export type OfferedId = Exclude<UpgradeId, typeof Upgrade.Trial>;
export const UPGRADE_CARDS: Readonly<Record<OfferedId, UpgradeCard>> = {
  [Upgrade.HardGrain]: hardGrain,
  [Upgrade.LongEmber]: longEmber,
  [Upgrade.HeavyPulp]: heavyPulp,
  [Upgrade.GoodHand]: goodHand,
  [Upgrade.Patience]: patience,
  [Upgrade.BigRation]: bigRation,
};

export const BOON_CARDS: Readonly<Record<BoonId, BoonCard>> = {
  [Boon.ExtraBed]: extraBed,
  [Boon.DeepBarn]: deepBarn,
  [Boon.LiveLanterns]: liveLanterns,
  [Boon.StrongRoots]: strongRoots,
  [Boon.Compost]: compost,
  [Boon.Well]: well,
};
