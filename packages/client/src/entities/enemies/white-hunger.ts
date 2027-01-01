import { Crop, EnemyKind, HUNGER_BLOWS, Shot, type StateOf } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Act, LateCards, EnemyCard, ShotCard } from '../card.ts';
import { ICE_LIGHT } from '../ice.ts';
import { openersOf } from '../openers.ts';
import { BURNING, HURT } from './common.ts';
import { dies, feeds, gale, grains, lands, shards, steps, storm } from './white-hunger-flying.ts';

export const whiteHunger: EnemyCard<StateOf<typeof EnemyKind.WhiteHunger>> = {
  clips: {
    climb: play('blizzard.climb'),
    walk: play('white-hunger.walk', 'white-hunger.rest'),
    inhale: toBlow('white-hunger.inhale'),
    exhale: fromBlow('white-hunger.inhale'),
    choke: play('white-hunger.choke'),
    rear: toBlow('white-hunger.rear'),
    stomp: fromBlow('white-hunger.rear'),
    gape: toBlow('white-hunger.gape'),
    bite: fromBlow('white-hunger.gape'),
    crack: play('white-hunger.crack'),
    scatter: play('blizzard.scatter'),
    stalk: play('blizzard.stalk'),
    loom: toBlow('blizzard.loom'),
    rake: fromBlow('blizzard.loom'),
    lurk: toBlow('blizzard.lurk'),
    snap: fromBlow('blizzard.lurk'),
    bared: play('blizzard.bared'),
    fade: play('blizzard.fade'),
    gust: play('blizzard.gust'),
    hollow: play('famine.hollow'),
    starve: play('famine.walk', 'famine.rest'),
    crave: toBlow('famine.inhale'),
    gorge: fromBlow('famine.inhale'),
    retch: play('famine.choke'),
    lash: toBlow('famine.rear'),
    crash: fromBlow('famine.rear'),
    maw: toBlow('famine.gape'),
    gnash: fromBlow('famine.gape'),
  },
  // It climbs, which is its first state and has its own.
  birth: { clip: null, sound: 'silent' },
  // What the snow stops leaves no number.
  struck: {
    show: (fx, x, y, damage) => damage > 0 && fx.number(x, y - 34, damage),
    clip: (damage) => (damage > 0 ? 'blow.plant' : 'nest.ping'),
    sound: (damage) => (damage > 0 ? 'hitPlant' : 'bounce'),
  },
  hurt: { ...HURT, clip: 'white-hunger.hurt' },
  burning: { ...BURNING, clip: 'white-hunger.burn' },
  death: {
    // Its light, its ice and the first petals.
    show: dies,
    clip: 'famine.die',
    sound: 'hungerDeath',
  },
  rings: { rear: HUNGER_BLOWS.slam, loom: HUNGER_BLOWS.slam, lash: HUNGER_BLOWS.slam },
  alarms: { gape: true, lurk: true, maw: true },
  light: { radius: 84, color: 0xa8dcff, night: 0.7, halo: 0.14, up: 48 },
  eyes: { ahead: 44, up: 62 },
  treads: [{ states: ['walk', 'starve'], from: 5, every: 18, show: steps, leaves: 'crust.print', sound: 'hungerStep' }],
  vigour: {
    dims: 46,
    gathers: { radius: 110, color: 0xa8dcff, night: 0.5, halo: 0.16, up: 40 },
    strains: { climb: 0.3, choke: 0.35, crack: 0.5, scatter: 0.8, bared: 0.35, gust: 0.8, hollow: 0.8, retch: 0.35 },
    lands: {},
    sheds: gale,
  },
  words: {
    quiet: 2.8,
    comes: ['No amanece hasta que caiga', 4, 'El Hambre Blanca'],
    rages: ['¡El Hambre Blanca enloquece de hambre!', 2.4],
    name: 'el Hambre Blanca',
    tips: {
      inhale: (seeds) => `Va a helar ese bancal: cosecha antes, o córtale el aliento con ${openersOf(seeds)}`,
      stalk: (seeds) =>
        `Se esconde en la nieve: espérala junto a un farol encendido${seeds.includes(Crop.Chili) ? ', o búscala con chile' : ''}`,
      bared: '¡Descubierta! Ahora todo le hace más daño',
      crave: (seeds) => `¡Aspira el almacén y un bancal! Un golpe de ${openersOf(seeds)} se lo corta`,
      gorge: 'Dale de comer a la bestia: su calor deshiela el almacén',
    },
  },
  goesOn: {
    climb: storm,
    choke: grains,
    crack: shards,
    scatter: storm,
    stalk: storm,
    loom: storm,
    lurk: storm,
    bared: grains,
    fade: storm,
    gust: storm,
    crave: feeds,
    retch: grains,
  },
  sounds: {
    climb: 'hungerClimb',
    // Its steps, one by one.
    walk: 'silent',
    inhale: 'hungerInhale',
    exhale: 'hungerBlast',
    choke: 'hungerChoke',
    rear: 'hungerWarn',
    // The event of each blow already sounds.
    stomp: 'silent',
    gape: 'hungerGape',
    bite: 'silent',
    crack: 'hungerCrack',
    scatter: 'hungerScatter',
    // It has just been heard to become snow, and whoever listens for it hears its warning.
    stalk: 'silent',
    loom: 'hungerLoom',
    rake: 'silent',
    lurk: 'hungerLurk',
    snap: 'silent',
    bared: 'hungerBared',
    fade: 'hungerWind',
    gust: 'hungerGust',
    hollow: 'hungerHollow',
    starve: 'silent',
    crave: 'hungerCrave',
    gorge: 'hungerGorge',
    retch: 'hungerChoke',
    lash: 'hungerWarn',
    crash: 'silent',
    maw: 'hungerMaw',
    gnash: 'silent',
  },
  threatens: { rear: HUNGER_BLOWS.slam, loom: HUNGER_BLOWS.slam, lash: HUNGER_BLOWS.slam },
};

/** All of its weight on its hooves. */
export const hungerSlam: Act = {
  show: lands,
  clip: 'crust.breaks',
  flat: true,
  sound: 'hungerSlam',
};

/** The ground that its breath is about to freeze. */
export const frost: ShotCard = {
  clip: toBlow('frost.whitens'),
  flat: true,
  light: { ...ICE_LIGHT, radius: 70 },
  // Its breath, which comes with it, already sounds.
  sound: 'silent',
  // Each plot that freezes says it.
  spent: { show: null, clip: null, sound: 'silent' },
  through: null,
  lands: null,
  tail: null,
};

export const THE_WHITE_HUNGER: LateCards = {
  enemies: { [EnemyKind.WhiteHunger]: whiteHunger },
  shots: { [Shot.Frost]: frost },
  slams: { 2: hungerSlam },
};
