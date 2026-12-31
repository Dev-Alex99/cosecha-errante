import { HUNGER, type EnemyKind, type StateOf } from '@ce/shared';
import { RAMPS, colour } from '../../art/palette.ts';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Fx } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { EnemyCard, ShotCard } from '../card.ts';
import { ICE_LIGHT } from '../ice.ts';
import { BURNING, HURT } from './common.ts';

const FLAKE = colour(RAMPS.snow[4]),
  SHARD = colour(RAMPS.ice[3]);
const FALLS: Flash = { radius: 220, color: 0xbfe8ff, night: 1, halo: 0.6, up: 40, seconds: 1.8 };
const flakes = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 40, FLAKE, 2, 46, -14);
const shards = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 46, SHARD, 3, 60, 100);

/** Its drawings and sounds are borrowed or provisional until the second part of issue #163. */
export const whiteHunger: EnemyCard<StateOf<typeof EnemyKind.WhiteHunger>> = {
  clips: {
    climb: play('white-hunger.climb'),
    walk: play('white-hunger.walk'),
    inhale: toBlow('white-hunger.inhale'),
    exhale: fromBlow('white-hunger.inhale'),
    choke: play('white-hunger.choke'),
    rear: toBlow('white-hunger.rear'),
    stomp: fromBlow('white-hunger.rear'),
    gape: toBlow('white-hunger.gape'),
    bite: fromBlow('white-hunger.gape'),
    crack: play('white-hunger.crack'),
    scatter: play('white-hunger.scatter'),
    stalk: play('white-hunger.stalk'),
    loom: toBlow('white-hunger.loom'),
    rake: fromBlow('white-hunger.loom'),
    lurk: toBlow('white-hunger.lurk'),
    snap: fromBlow('white-hunger.lurk'),
    bared: play('white-hunger.bared'),
    fade: play('white-hunger.fade'),
    gust: play('white-hunger.gust'),
    hollow: play('white-hunger.hollow'),
    starve: play('white-hunger.hungryWalk'),
    crave: toBlow('white-hunger.hungryInhale'),
    gorge: fromBlow('white-hunger.hungryInhale'),
    retch: play('white-hunger.hungryChoke'),
    lash: toBlow('white-hunger.hungryRear'),
    crash: fromBlow('white-hunger.hungryRear'),
    maw: toBlow('white-hunger.hungryGape'),
    gnash: fromBlow('white-hunger.hungryGape'),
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
    show(fx, x, y) {
      fx.jolt(6);
      fx.flash(x, y, FALLS);
    },
    clip: 'white-hunger.die',
    sound: 'nestBreak',
  },
  rings: { rear: HUNGER.slam, loom: HUNGER.slam, lash: HUNGER.slam },
  alarms: { gape: true, lurk: true, maw: true },
  light: { radius: 84, color: 0xa8dcff, night: 0.7, halo: 0.14, up: 48 },
  words: {
    comes: ['No amanece hasta que caiga', 4, 'El Hambre Blanca'],
    rages: ['¡El Hambre Blanca enloquece de hambre!', 2.4],
    name: 'el Hambre Blanca',
    tips: {
      inhale: 'Va a helar ese bancal: cosecha antes, o córtale el aliento con chile o calabaza',
      stalk: 'Se esconde en la nieve: espérala junto a un farol encendido, o búscala con chile',
      bared: '¡Descubierta! Ahora todo le hace más daño',
      crave: '¡Aspira el almacén! Un golpe de chile o calabaza se lo corta',
      gorge: 'Dale de comer a la bestia: su calor deshiela el almacén',
    },
  },
  goesOn: { crack: shards, scatter: flakes, stalk: flakes, gust: flakes, bared: shards, hollow: flakes },
  sounds: {
    climb: 'assault',
    walk: 'silent',
    inhale: 'wakingGather',
    exhale: 'cradle',
    choke: 'beastSnort',
    rear: 'pumpkinWarn',
    // The event of each blow already sounds.
    stomp: 'silent',
    gape: 'gnaw',
    bite: 'silent',
    crack: 'nestBreak',
    scatter: 'assault',
    stalk: 'silent',
    loom: 'pumpkinWarn',
    rake: 'silent',
    lurk: 'gnaw',
    snap: 'silent',
    bared: 'nestBreak',
    fade: 'silent',
    gust: 'assault',
    hollow: 'nestBreak',
    starve: 'silent',
    crave: 'wakingGather',
    gorge: 'locustEat',
    retch: 'beastSnort',
    lash: 'pumpkinWarn',
    crash: 'silent',
    maw: 'gnaw',
    gnash: 'silent',
  },
  threatens: { rear: HUNGER.slam, loom: HUNGER.slam, lash: HUNGER.slam },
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
  tail: null,
};
