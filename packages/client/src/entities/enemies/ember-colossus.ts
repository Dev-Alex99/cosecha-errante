import { Crop, EMBER_BLOWS, EnemyKind, Shot, type StateOf } from '@ce/shared';
import { RAMPS, colour } from '../../art/palette.ts';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import { rnd, type Fx } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, LateCards, EnemyCard, ShotCard } from '../card.ts';
import { BURNING, HURT } from './common.ts';

const LAVA = colour(RAMPS.lava[3]),
  ASH = colour(RAMPS.ash[4]);
/** It is as useful when the ground already swells: whoever was reading something else still has time. */
const LAVA_TIP = 'Llama a la lava: cosecha ese bancal, o deja que lo que ha crecido despierte de golpe';
const DUST = colour(RAMPS.basalt[4]);
const LANDS: Flash = { radius: 130, color: 0xffb46a, night: 1, halo: 0.1, up: 0, seconds: 0.35 };
const FALLS: Flash = { radius: 210, color: 0xffb046, night: 1, halo: 0.6, up: 30, seconds: 1.6 };
const [FIRST, SECOND, THIRD] = EMBER_BLOWS.chain;
const FIRE = colour(RAMPS.lava[4]),
  SMOKE = colour(RAMPS.ash[1]);
const embers = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 30, LAVA, 2, 40, -70);
/** Its chimneys never stop, and lava drips from it. Before a blow, sparks go up with the smoke. */
function fumes(fx: Fx, x: number, y: number, strain: number): void {
  const at = x + rnd(-20, 20);
  fx.add('px', at, y - 88, { vx: rnd(-9, 9), vy: -20, g: -6, life: 1.1, from: 0.4, to: 1, alpha: 0.45, tint: SMOKE });
  fx.add('px', x + rnd(-36, 40), y - rnd(8, 44), { vy: 8, g: 190, life: 0.5, from: 0.7, to: 0.35, tint: LAVA });
  if (Math.random() >= strain) return;
  const up = { vx: rnd(-34, 34), vy: rnd(-90, -40), g: 70, life: rnd(0.4, 0.9), from: 0.6, to: 0.15 };
  fx.add('px', x + rnd(-38, 38), y - rnd(0, 70), { ...up, tint: Math.random() < 0.5 ? FIRE : LAVA });
}
const slag = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 40, ASH, 3, 60, 90);

/** In each phase it walks in its own way, and always with the same weight: in its clips it falls twice in each turn. */
const WALKS = { states: ['walk', 'flow', 'burn'], from: 5, every: 18 } as const;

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
    raise: EMBER_BLOWS.slam,
    heave: EMBER_BLOWS.slam,
    first: FIRST,
    second: [FIRST, SECOND],
    third: [SECOND, THIRD],
  },
  alarms: { gape: true, lunge: true, reach: true },
  light: { radius: 90, color: 0xffa050, night: 0.7, halo: 0.16, up: 40 },
  feet: 14,
  eyes: { ahead: 33, up: 60 },
  treads: [
    {
      ...WALKS,
      show(fx, x, y) {
        fx.jolt(1.4);
        fx.puff(x - 30, y + 14, DUST, 3, 34, 60);
        fx.puff(x + 26, y + 14, DUST, 3, 34, 60);
      },
      sound: 'emberStep',
    },
  ],
  vigour: {
    dims: 72,
    keeps: 0xff0000,
    gathers: { radius: 120, color: 0xff8a3c, night: 0.5, halo: 0.18, up: 34 },
    strains: { climb: 0.3, glow: 0.7, crack: 0.6, shed: 0.9, pour: 0.6, open: 1, spent: 0.2, kindle: 0.8 },
    lands: { second: true, third: true, spent: true },
    sheds: fumes,
  },
  words: {
    quiet: 1.5,
    comes: ['No amanece hasta que caiga', 4, 'El Rescoldo'],
    rages: ['¡El Rescoldo se aviva!', 2.4],
    name: 'el Rescoldo',
    tips: {
      walk(seeds) {
        const opens = [
          ...(seeds.includes(Crop.Chili) ? ['el chile la pone al rojo'] : []),
          ...(seeds.includes(Crop.Onion) ? ['el Llanto la ablanda'] : []),
        ];
        // At least one of them goes along. With both there is enough to remember.
        return `Las piedras rebotan en su costra: ${opens.join(' y ')}${opens.length > 1 ? '' : ', y las plantas despiertas la pisotean'}`;
      },
      glow: (seeds) =>
        seeds.includes(Crop.Pumpkin)
          ? '¡Al rojo! Una calabaza le arranca una placa entera'
          : '¡Al rojo! Su costra ya no la protege: dispárale ahora',
      stoke: LAVA_TIP,
      pour: LAVA_TIP,
      burn: 'Tiene el corazón al aire: las plantas despiertas le hacen casi el doble, pero remátalo tú',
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
  threatens: { raise: EMBER_BLOWS.slam, heave: EMBER_BLOWS.slam, first: FIRST, second: SECOND, third: THIRD },
};

/** Its hammer, or its claws: what jumps says how far it has got. */
export const emberSlam: Act = {
  show(fx, x, y, reach) {
    fx.jolt(9);
    fx.flash(x, y, LANDS);
    const many = Math.round(reach / 6);
    for (let i = 0; i < many; i++) {
      const turn = (i / many) * Math.PI * 2,
        cos = Math.cos(turn),
        sin = Math.sin(turn);
      const tint = i % 3 ? DUST : LAVA;
      fx.puff(x + cos * reach * 0.92, y + sin * reach * 0.92, tint, 2, 46, 120);
      // Stones that jump out of what opens.
      const jump = { vx: cos * 34, vy: rnd(-150, -70), g: 420, life: rnd(0.45, 0.7), from: rnd(0.6, 1.5), to: 0.5 };
      fx.add('px', x + cos * rnd(10, 50), y + 14 + sin * rnd(6, 30), { ...jump, tint });
    }
  },
  clip: 'fissure.opens',
  flat: true,
  sound: 'emberSlam',
};

/** The ground that is about to open. */
const swell: ShotCard = {
  clip: toBlow('lava.swell'),
  flat: true,
  light: { radius: 60, color: 0xff7a30, night: 0.7, halo: 0.1, up: 0 },
  sound: 'emberSwell',
  // The pool that comes up says it.
  spent: { show: null, clip: null, sound: 'silent' },
  through: null,
  lands: null,
  tail: null,
};
const lava: ShotCard = {
  clip: play('lava.pool'),
  flat: true,
  light: { radius: 80, color: 0xff9a3c, night: 1, halo: 0.2, up: 0 },
  sound: 'emberLava',
  spent: { show: null, clip: 'lava.cools', sound: 'spent' },
  through: null,
  lands: null,
  tail: null,
};

export const THE_RESCOLDO: LateCards = {
  enemies: { [EnemyKind.EmberColossus]: emberColossus },
  shots: { [Shot.Swell]: swell, [Shot.Lava]: lava },
  slams: Object.fromEntries([EMBER_BLOWS.slam, ...EMBER_BLOWS.chain].map((reach) => [reach, emberSlam])),
};
