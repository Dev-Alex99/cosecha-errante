import type { Player, Projectile } from '../../entities.ts';
import type { PlayerInput } from '../../movement.ts';
import type { World } from '../../world.ts';
import type { BossMind, Mind, NestMind } from '../defs.ts';
import {
  Awakened,
  Boss,
  Crop,
  Nest,
  Parasite,
  Shot,
  type AwakenedKind,
  type BossKind,
  type CropKind,
  type EnemyKind,
  type NestKind,
  type ParasiteKind,
  type ShotKind,
} from '../ids.ts';
import type { StateOf } from '../index.ts';
import { awakenedChiliMind } from './awakened-chili.ts';
import { awakenedCornMind } from './awakened-corn.ts';
import { awakenedOnionMind, soak } from './awakened-onion.ts';
import { awakenedPumpkinMind } from './awakened-pumpkin.ts';
import { flame } from './chili.ts';
import { emberColossusMind } from './ember-colossus.ts';
import { burn, openGround } from './ember-lava.ts';
import { freeze } from './hunger-ice.ts';
import { lastQueenMind } from './last-queen.ts';
import { locustMind } from './locust.ts';
import { nestQueenMind } from './nest-queen.ts';
import { nestMind } from './nest.ts';
import { breakOpen, makeWeep, waterAndWeep } from './onion.ts';
import { burst, lightWick } from './pumpkin.ts';
import { broodMind } from './queen-brood.ts';
import { tickMind } from './tick.ts';
import { waspMind } from './wasp.ts';
import { whiteHungerMind } from './white-hunger.ts';

// What each enemy does, and each crop and shot that does more than fly. Only whoever runs the game loads it: a player of a server never downloads any of this.

const parasites: { readonly [K in ParasiteKind]: Mind<StateOf<K>> } = {
  [Parasite.Tick]: tickMind,
  [Parasite.Wasp]: waspMind,
  [Parasite.Locust]: locustMind,
};
const awakened: { readonly [K in AwakenedKind]: Mind<StateOf<K>> } = {
  [Awakened.Corn]: awakenedCornMind,
  [Awakened.Chili]: awakenedChiliMind,
  [Awakened.Pumpkin]: awakenedPumpkinMind,
  [Awakened.Onion]: awakenedOnionMind,
};
const bosses: { readonly [K in BossKind]: BossMind<StateOf<K>> } = {
  [Boss.NestQueen]: nestQueenMind,
  [Boss.EmberColossus]: emberColossusMind,
  [Boss.WhiteHunger]: whiteHungerMind,
  [Boss.LastQueen]: lastQueenMind,
};
const nests: { readonly [K in NestKind]: NestMind<StateOf<K>> } = {
  [Nest.Nest]: nestMind,
  [Nest.Brood]: broodMind,
};

export const MINDS: Readonly<Record<EnemyKind, Mind>> = { ...parasites, ...awakened, ...bosses, ...nests };

/** The weapon of a crop that fires nothing. The unit is already spent. */
export const USES: Readonly<Partial<Record<CropKind, (w: World, p: Player, input: PlayerInput) => void>>> = {
  [Crop.Chili]: flame,
};

type ShotRules = Readonly<Partial<Record<ShotKind, (w: World, s: Projectile) => void>>>;
/** What those with `lands` do where their life ends. */
export const LANDINGS: ShotRules = {
  [Shot.Bomb]: burst,
  [Shot.Swell]: openGround,
  [Shot.Frost]: freeze,
  [Shot.Onion]: breakOpen,
  [Shot.WickBomb]: lightWick,
  [Shot.Wick]: burst,
};
/** What those with `stays` do in each tick. */
export const STAYS: ShotRules = {
  [Shot.Lava]: burn,
  // The one that hurts there is her.
  [Shot.Rush]: () => {},
  [Shot.Tears]: makeWeep,
  [Shot.WaterTears]: waterAndWeep,
  [Shot.Sob]: soak,
};
