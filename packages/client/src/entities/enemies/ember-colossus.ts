import { EMBER, type EnemyKind, type StateOf } from '@ce/shared';
import { RAMPS, colour } from '../../art/palette.ts';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Fx } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, EnemyCard, ShotCard } from '../card.ts';
import { BURNING, HURT } from './common.ts';

const LAVA = colour(RAMPS.lava[3]),
  ASH = colour(RAMPS.ash[4]);
const DUST = colour(RAMPS.basalt[4]);
const LANDS: Flash = { radius: 130, color: 0xffb46a, night: 1, halo: 0.1, up: 0, seconds: 0.35 };
const FALLS: Flash = { radius: 210, color: 0xffb046, night: 1, halo: 0.6, up: 30, seconds: 1.6 };
const [FIRST, SECOND, THIRD] = EMBER.chain;
const embers = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 30, LAVA, 2, 40, -70);
const slag = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 40, ASH, 3, 60, 90);

/** In each phase it walks in its own way, and always with the same weight: in its clips it falls twice in each turn. */
const WALKS = { state: ['walk', 'flow', 'burn'], from: 5, every: 18 } as const;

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
    flow: play('molten.flow'),
    heave: toBlow('molten.flowRaise'),
    pound: fromBlow('molten.flowRaise'),
    stoke: toBlow('molten.stoke'),
    pour: fromBlow('molten.stoke'),
    lunge: toBlow('molten.flowGape'),
    gnaw: fromBlow('molten.flowGape'),
    open: play('molten.open'),
    burn: play('molten.bare'),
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
  treads: {
    ...WALKS,
    show(fx, x, y) {
      fx.jolt(1.4);
      fx.puff(x - 30, y + 14, DUST, 3, 34, 60);
      fx.puff(x + 26, y + 14, DUST, 3, 34, 60);
    },
    sound: 'emberStep',
  },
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
  show(fx, x, y, reach) {
    fx.jolt(9);
    fx.flash(x, y, LANDS);
    const many = Math.round(reach / 6);
    for (let i = 0; i < many; i++) {
      const turn = (i / many) * Math.PI * 2;
      fx.puff(x + Math.cos(turn) * reach * 0.92, y + Math.sin(turn) * reach * 0.92, i % 3 ? DUST : LAVA, 2, 46, 120);
    }
  },
  clip: 'quake.slam',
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
