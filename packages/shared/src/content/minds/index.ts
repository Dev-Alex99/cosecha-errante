import type { BossMind, Mind, NestMind } from '../defs.ts';
import {
  Awakened,
  Boss,
  Nest,
  Parasite,
  type AwakenedKind,
  type BossKind,
  type EnemyKind,
  type NestKind,
  type ParasiteKind,
} from '../ids.ts';
import type { StateOf } from '../index.ts';
import { awakenedChiliMind } from './awakened-chili.ts';
import { awakenedCornMind } from './awakened-corn.ts';
import { awakenedOnionMind } from './awakened-onion.ts';
import { awakenedPumpkinMind } from './awakened-pumpkin.ts';
import { awakenedTurnipMind } from './awakened-turnip.ts';
import { emberColossusMind } from './ember-colossus.ts';
import { lastQueenMind } from './last-queen.ts';
import { locustMind } from './locust.ts';
import { nestQueenMind } from './nest-queen.ts';
import { nestMind } from './nest.ts';
import { broodMind } from './queen-brood.ts';
import { tickMind } from './tick.ts';
import { waspMind } from './wasp.ts';
import { whiteHungerMind } from './white-hunger.ts';

// What each enemy does. Only whoever runs the game loads it: a player of a server never downloads any of this.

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
  [Awakened.Turnip]: awakenedTurnipMind,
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
