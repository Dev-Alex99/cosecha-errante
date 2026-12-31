import { EMBER, type EnemyKind, type StateOf } from '@ce/shared';
import { RAMPS, colour } from '../../art/palette.ts';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Fx } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { EnemyCard, ShotCard } from '../card.ts';
import { BURNING, HURT } from './common.ts';

const LAVA = colour(RAMPS.lava[3]),
  ASH = colour(RAMPS.ash[4]);
const FALLS: Flash = { radius: 210, color: 0xffb046, night: 1, halo: 0.6, up: 30, seconds: 1.6 };
const [FIRST, SECOND, THIRD] = EMBER.chain;
const embers = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 30, LAVA, 2, 40, -70);
const slag = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 40, ASH, 3, 60, 90);

/** Its drawings and sounds are borrowed or provisional until the second part of issue #162. */
export const emberColossus: EnemyCard<StateOf<typeof EnemyKind.EmberColossus>> = {
  clips: {
    climb: play('ember-colossus.climb'),
    walk: play('ember-colossus.walk'),
    raise: toBlow('ember-colossus.raise'),
    slam: fromBlow('ember-colossus.raise'),
    gape: toBlow('ember-colossus.gape'),
    bite: fromBlow('ember-colossus.gape'),
    glow: play('ember-colossus.glow'),
    crack: play('ember-colossus.crack'),
    shed: play('ember-colossus.shed'),
    flow: play('ember-colossus.flow'),
    heave: toBlow('ember-colossus.flowRaise'),
    pound: fromBlow('ember-colossus.flowRaise'),
    stoke: toBlow('ember-colossus.flowRaise'),
    pour: fromBlow('ember-colossus.flowRaise'),
    lunge: toBlow('ember-colossus.flowGape'),
    gnaw: fromBlow('ember-colossus.flowGape'),
    open: play('ember-colossus.open'),
    burn: play('ember-colossus.bare'),
    first: toBlow('ember-colossus.bareRaise'),
    second: toBlow('ember-colossus.bareRaise'),
    third: toBlow('ember-colossus.bareRaise'),
    spent: fromBlow('ember-colossus.bareRaise'),
    kindle: toBlow('ember-colossus.bareRaise'),
    reach: toBlow('ember-colossus.bareGape'),
    clutch: fromBlow('ember-colossus.bareGape'),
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
    sound: 'nestBreak',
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
  words: {
    comes: ['No amanece hasta que caiga', 4, 'El Rescoldo'],
    rages: ['¡El Rescoldo se aviva!', 2.4],
    name: 'el Rescoldo',
    tips: {
      walk: 'Las piedras rebotan en su costra. El chile la pone al rojo; las plantas despiertas la pisotean',
      glow: '¡Al rojo! Una calabaza le arranca una placa entera',
      stoke: 'Llama a la lava: cosecha ese bancal, o deja que lo que ha crecido despierte de golpe',
      burn: 'Tiene el corazón al aire: las plantas despiertas le hacen casi el doble',
      first: 'Tres golpes seguidos: tras el primero, métete dentro',
    },
  },
  goesOn: { glow: embers, shed: slag, crack: slag, open: slag, spent: embers, burn: embers },
  sounds: {
    climb: 'assault',
    walk: 'silent',
    raise: 'pumpkinWarn',
    // The event of each blow already sounds.
    slam: 'silent',
    gape: 'gnaw',
    bite: 'silent',
    glow: 'chiliWarn',
    crack: 'nestBreak',
    shed: 'nestBreak',
    flow: 'silent',
    heave: 'pumpkinWarn',
    pound: 'silent',
    stoke: 'wakingGather',
    pour: 'slam',
    lunge: 'gnaw',
    gnaw: 'silent',
    open: 'nestBreak',
    burn: 'silent',
    first: 'pumpkinWarn',
    second: 'pumpkinWarn',
    third: 'pumpkinWarn',
    spent: 'silent',
    kindle: 'wakingGather',
    reach: 'gnaw',
    clutch: 'silent',
  },
  threatens: { raise: EMBER.slam, heave: EMBER.slam, first: FIRST, second: SECOND, third: THIRD },
};

/** The ground that is about to open. */
export const swell: ShotCard = {
  clip: toBlow('lava.swell'),
  flat: true,
  light: { radius: 60, color: 0xff7a30, night: 0.7, halo: 0.1, up: 0 },
  sound: 'wakingRise',
  // The pool that comes up says it.
  spent: { show: null, clip: null, sound: 'silent' },
  through: null,
  tail: null,
};
export const lava: ShotCard = {
  clip: play('lava.pool'),
  flat: true,
  light: { radius: 80, color: 0xff9a3c, night: 1, halo: 0.2, up: 0 },
  sound: 'boom',
  spent: { show: null, clip: 'lava.cools', sound: 'spent' },
  through: null,
  tail: null,
};
