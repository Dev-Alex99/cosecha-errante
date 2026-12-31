import { EMBER, type EnemyKind, type StateOf } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, EnemyCard, ShotCard } from '../card.ts';
import { BURNING, HURT } from './common.ts';

const FALLS: Flash = { radius: 210, color: 0xffb046, night: 1, halo: 0.6, up: 30, seconds: 1.6 };
const [FIRST, SECOND, THIRD] = EMBER.chain;
/** What it takes to see it, hear it and know what warns. The rest arrives with its own part of the code (ember-later.ts). */
export const emberColossus: EnemyCard<StateOf<typeof EnemyKind.EmberColossus>> = {
  clips: {
    climb: play('ember-colossus.climb'),
    walk: play('ember-colossus.walk', 'ember-colossus.rest'),
    raise: toBlow('ember-colossus.raise'),
    slam: fromBlow('ember-colossus.raise'),
    gape: toBlow('ember-colossus.gape'),
    bite: fromBlow('ember-colossus.gape'),
    glow: play('ember-colossus.glow'),
    crack: play('ember-colossus.crack'),
    shed: play('ember-colossus.shed'),
    flow: play('molten.flow', 'molten.flowRest'),
    heave: toBlow('molten.flowRaise'),
    pound: fromBlow('molten.flowRaise'),
    stoke: toBlow('molten.stoke'),
    pour: fromBlow('molten.stoke'),
    lunge: toBlow('molten.flowGape'),
    gnaw: fromBlow('molten.flowGape'),
    open: play('molten.open'),
    burn: play('molten.bare', 'molten.bareRest'),
    first: toBlow('molten.bareRaise'),
    second: toBlow('molten.bareClaw'),
    third: toBlow('molten.bareRaise'),
    spent: play('molten.spent'),
    kindle: play('molten.kindle'),
    reach: toBlow('molten.bareGape'),
    clutch: fromBlow('molten.bareGape'),
  },
  // It climbs, which is its first state and has its own.
  birth: { clip: null, sound: 'silent' },
  // What its crust stops leaves no number: it sounds like on a stone.
  struck: {
    show: (fx, x, y, damage) => damage > 0 && fx.number(x, y - 30, damage),
    clip: (damage) => (damage > 0 ? 'blow.plant' : 'nest.ping'),
    sound: (damage) => (damage > 0 ? 'hitPlant' : 'bounce'),
  },
  hurt: { ...HURT, clip: 'ember-colossus.hurt' },
  burning: { ...BURNING, clip: 'ember-colossus.burn' },
  death: {
    show(fx, x, y) {
      fx.jolt(6);
      fx.flash(x, y, FALLS);
    },
    clip: 'ember-colossus.die',
    sound: 'emberDeath',
  },
  rings: {
    raise: EMBER.slam,
    heave: EMBER.slam,
    first: FIRST,
    second: [FIRST, SECOND],
    third: [SECOND, THIRD],
  },
  alarms: { gape: true, lunge: true, reach: true },
  light: { radius: 90, color: 0xffa050, night: 0.7, halo: 0.16, up: 40 },
  feet: 14,
  sounds: {
    climb: 'emberClimb',
    // Its steps, one by one.
    walk: 'silent',
    raise: 'emberWarn',
    // The event of each blow already sounds.
    slam: 'silent',
    gape: 'emberGape',
    bite: 'silent',
    glow: 'emberGlow',
    crack: 'emberCrack',
    shed: 'emberShed',
    flow: 'silent',
    heave: 'emberWarn',
    pound: 'silent',
    stoke: 'emberStoke',
    pour: 'emberPour',
    lunge: 'emberGape',
    gnaw: 'silent',
    open: 'emberOpen',
    burn: 'silent',
    first: 'emberWarn',
    second: 'emberChain',
    third: 'emberChain',
    spent: 'silent',
    kindle: 'emberKindle',
    reach: 'emberGape',
    clutch: 'silent',
  },
  threatens: { raise: EMBER.slam, heave: EMBER.slam, first: FIRST, second: SECOND, third: THIRD },
};

/** Its hammer, or its claws: what jumps says how far it has got. */
export const emberSlam: Act = {
  // It arrives later (ember-later.ts).
  show: null,
  clip: 'fissure.opens',
  flat: true,
  sound: 'emberSlam',
};

/** The ground that is about to open. */
export const swell: ShotCard = {
  clip: toBlow('lava.swell'),
  flat: true,
  light: { radius: 60, color: 0xff7a30, night: 0.7, halo: 0.1, up: 0 },
  sound: 'emberSwell',
  // The pool that comes up says it.
  spent: { show: null, clip: null, sound: 'silent' },
  through: null,
  tail: null,
};
export const lava: ShotCard = {
  clip: play('lava.pool'),
  flat: true,
  light: { radius: 80, color: 0xff9a3c, night: 1, halo: 0.2, up: 0 },
  sound: 'emberLava',
  spent: { show: null, clip: 'lava.cools', sound: 'spent' },
  through: null,
  tail: null,
};
