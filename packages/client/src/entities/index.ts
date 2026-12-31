import { Crop, EnemyKind, SOB, Shot, type BossKind, type CropKind, type ShotKind, type StateOf } from '@ce/shared';
import type { Act, BossCards, CropCard, EnemyCard, ShotCard } from './card.ts';
import { chili } from './crops/chili.ts';
import { corn, hardKernel, kernel } from './crops/corn.ts';
import { onion, sob, tears, thrownOnion } from './crops/onion.ts';
import { bomb, pumpkin } from './crops/pumpkin.ts';
import { awakenedChili } from './enemies/awakened-chili.ts';
import { awakenedCorn, enemyKernel } from './enemies/awakened-corn.ts';
import { awakenedOnion, cries } from './enemies/awakened-onion.ts';
import { awakenedPumpkin, slam } from './enemies/awakened-pumpkin.ts';
import { locust } from './enemies/locust.ts';
import { nest } from './enemies/nest.ts';
import { tick } from './enemies/tick.ts';
import { spit, wasp } from './enemies/wasp.ts';
import { pebble } from './sling.ts';
import { bossesToCome, broodToCome, shotsToCome } from './stand-in.ts';

// The registry: an id without its card, or a card without one of the states of its enemy, does not compile. Those of the
// events are in events.ts, and those of what is chosen, in gifts.ts.

export const CROP_CARDS: Readonly<Record<CropKind, CropCard>> = {
  [Crop.Corn]: corn,
  [Crop.Chili]: chili,
  [Crop.Pumpkin]: pumpkin,
  [Crop.Onion]: onion,
};

const enemies: { readonly [K in Exclude<EnemyKind, BossKind>]: EnemyCard<StateOf<K>> } = {
  [EnemyKind.Tick]: tick,
  [EnemyKind.Wasp]: wasp,
  [EnemyKind.Locust]: locust,
  [EnemyKind.Corn]: awakenedCorn,
  [EnemyKind.Chili]: awakenedChili,
  [EnemyKind.Pumpkin]: awakenedPumpkin,
  [EnemyKind.Onion]: awakenedOnion,
  [EnemyKind.Nest]: nest,
  [EnemyKind.Brood]: broodToCome,
};
/** By any state: `onlyKnown` (known.ts) leaves only those of each enemy. */
export const ENEMY_CARDS: Readonly<Record<EnemyKind, EnemyCard>> = { ...enemies, ...bossesToCome };

const shots = {
  [Shot.Pebble]: pebble,
  [Shot.Kernel]: kernel,
  [Shot.Bomb]: bomb,
  [Shot.Spit]: spit,
  [Shot.EnemyKernel]: enemyKernel,
  [Shot.HardKernel]: hardKernel,
  [Shot.Onion]: thrownOnion,
  [Shot.Tears]: tears,
  [Shot.Sob]: sob,
} as const satisfies Partial<Record<ShotKind, ShotCard>>;
/** A shot without a card here is of a boss, and has to say in stand-in.ts how it is seen until its own arrives. */
export const SHOT_CARDS: Readonly<Record<ShotKind, ShotCard>> = {
  ...shots,
  ...(shotsToCome satisfies Record<Exclude<ShotKind, keyof typeof shots>, ShotCard>),
};

/** What is seen of a blow on the ground, by who strikes it: see `cardOf`. Until that of a boss arrives, that of a pumpkin. */
export const SLAMS: Record<number, Act> = { 0: slam, [SOB.slam]: cries };

/** The cards of a boss are here: whoever looks for them finds them from now on. They come with its part of the code. */
export function addCards({ enemies, shots = {}, slams = {} }: BossCards): void {
  Object.assign(ENEMY_CARDS, enemies);
  Object.assign(SHOT_CARDS, shots);
  Object.assign(SLAMS, slams);
}
