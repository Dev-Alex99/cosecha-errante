import { Boss, ENEMIES, SOB, Shot, type BossKind, type EnemyKind, type StateOf } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { play } from '../render/clips.ts';
import type { Act, EnemyCard, ShotCard } from './card.ts';
import { kernel } from './crops/corn.ts';
import { bomb } from './crops/pumpkin.ts';
import {
  AWAKENED,
  AWAKENED_DEATH,
  AWAKENED_LIGHT,
  COMMON_SOUNDS,
  HURT,
  LOOSE_ALARMS,
  LOOSE_SOUNDS,
  PARASITE,
  PARASITE_DEATH,
} from './enemies/common.ts';
import { nest } from './enemies/nest.ts';
import { pebble } from './sling.ts';

// The cards of a boss, its words and its sounds arrive with its own part of the code, and nobody waits for them. Until
// then it is seen like this: still walking whatever it does, and with its silhouette if its drawings are
// not here either. It is hit and it dies like any other.

/** A boss without its line does not compile. */
const WALKS: Readonly<Record<BossKind, ClipName>> = {
  [Boss.NestQueen]: 'nest-queen.walk',
  [Boss.EmberColossus]: 'ember-colossus.walk',
  [Boss.WhiteHunger]: 'white-hunger.walk',
  [Boss.LastQueen]: 'last-queen.walk',
};

function standIn(kind: BossKind): EnemyCard {
  const { name, states: all } = ENEMIES[kind],
    states = Object.keys(all),
    each = <T>(one: T): Record<string, T> => Object.fromEntries(states.map((state) => [state, one]));
  return {
    clips: each(play(WALKS[kind])),
    ...PARASITE,
    birth: { clip: null, sound: 'silent' },
    hurt: HURT,
    death: PARASITE_DEATH,
    rings: null,
    alarms: null,
    light: null,
    sounds: each('silent'),
    threatens: {},
    words: {
      comes: ['No amanece hasta que caiga', 4, name],
      rages: ['¡El jefe se enfurece!', 2.4],
      name: 'el jefe',
      tips: {},
    },
  };
}
export const bossesToCome = Object.fromEntries(Object.values(Boss).map((kind) => [kind, standIn(kind)])) as Record<
  BossKind,
  EnemyCard
>;

const { birth, struck, hurt, burning, death } = nest;
/** What the Queen lays: as any other nest, which is what a player does with it. */
export const broodToCome: EnemyCard<StateOf<typeof EnemyKind.Brood>> = {
  birth,
  struck,
  hurt,
  burning,
  death,
  rings: null,
  alarms: null,
  light: null,
  threatens: {},
  clips: { laid: play('brood.laid'), open: play('brood.open') },
  sounds: { laid: 'silent', open: 'nestBreak' },
};

const crawls = play('awakened-onion.walk');
/** The same for an onion, which only whoever carries them asks for. What it warns of is known from the start. */
export const onionToCome: EnemyCard<StateOf<typeof EnemyKind.Onion>> = {
  clips: { walk: crawls, loose: crawls, gnaw: crawls, warn: crawls, strike: crawls },
  ...AWAKENED,
  hurt: HURT,
  death: AWAKENED_DEATH,
  rings: { warn: SOB.radius },
  alarms: LOOSE_ALARMS,
  light: AWAKENED_LIGHT,
  sounds: { ...COMMON_SOUNDS, warn: 'silent', ...LOOSE_SOUNDS },
  threatens: { warn: SOB.radius + 20 },
};

const NOTHING: Act = { show: null, clip: null, sound: 'silent' };
/** Something on the ground that hurts whoever stands in it: that is seen from the first moment. */
const onTheGround = (clip: ClipName): ShotCard => ({
  clip: play(clip),
  flat: true,
  light: null,
  sound: 'silent',
  spent: NOTHING,
  through: null,
  lands: null,
  tail: null,
});
export const shotsToCome = {
  [Shot.Tears]: onTheGround('tears.rain'),
  [Shot.Sob]: onTheGround('tears.threat'),
  [Shot.Swell]: onTheGround('lava.swell'),
  [Shot.Lava]: onTheGround('lava.pool'),
  [Shot.Frost]: onTheGround('frost.whitens'),
  [Shot.Rush]: onTheGround('rush.mark'),
  // That of the workshop, whose part comes when it stands.
  [Shot.OakStone]: pebble,
  [Shot.RowKernel]: kernel,
  [Shot.WickBomb]: bomb,
  [Shot.WaterTears]: onTheGround('tears.rain'),
  // It lies there as the one that somebody throws: it is heavier than nothing.
  [Shot.Wick]: { ...bomb, arc: undefined, flat: true },
} as const;
