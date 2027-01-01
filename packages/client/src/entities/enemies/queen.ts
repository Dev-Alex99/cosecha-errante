import { QUEEN, type EnemyKind, type StateOf } from '@ce/shared';
import { RAMPS, colour } from '../../art/palette.ts';
import { rnd, type Fx } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { EnemyCard } from '../card.ts';
import { openersOf } from '../openers.ts';
import { BURNING } from './common.ts';

// What is the same in both Queens: how each thing sounds and what jumps from it. What each one is like is in its own file.

export type Doing = StateOf<typeof EnemyKind.NestQueen>;

const LEAF = colour(RAMPS.leaf[3]);
export const SOIL = colour(RAMPS.soil[3]);
export const PAPER = colour(RAMPS.stone[1]);
export const ROSE = colour(RAMPS.locustWing[2]);
const BONE = colour(RAMPS.linen[4]),
  DUST = colour(RAMPS.soil[4]);
/** Her gown breaks with all the light that was in it. */
const BREAKS: Flash = { radius: 190, color: 0xffb8d8, night: 1, halo: 0.45, up: 34, seconds: 0.7 };
const RAMS: Flash = { radius: 70, color: 0xffdc96, night: 1, halo: 0, up: 0, seconds: 0.25 };

/** What is said of both. */
export const NAME = 'la Reina';
export const TIPS: NonNullable<EnemyCard<Doing>['words']>['tips'] = {
  eat: 'Comer la cura: un disparo de cultivo se lo quita de la boca, una piedra no',
  swallow: 'La Reina ha recuperado vida. Sin plantas maduras no tiene qué comer',
  gape: '¡La Reina muerde el corazón!',
  lay: (seeds) => `¡Pone un nido! Ábrelo con ${openersOf(seeds)} antes de que se abra solo`,
  mend: 'Se rehace si nadie la ataca',
  shed: '¡Se le rompe el vestido! Ahora cada golpe le hace más daño, y embiste',
  aim: 'Embiste a quien la hirió el último: sal de su camino',
  run: 'Una planta despierta en su camino la para en seco, pero el último golpe ha de ser tuyo',
  stuck: '¡Se ha quedado clavada! Dispárale ahora todo lo que tengas',
  gnash: '¡La Reina muerde el corazón!',
};

/** In her clip of coming up, when she lands. */
const UP = 64;

/** Paper that comes off her gown. Before a blow, also the light inside it. */
function flakes(fx: Fx, x: number, y: number, strain: number): void {
  const glows = Math.random() < strain;
  fx.add('px', x + rnd(-40, 40), y - rnd(0, 56), {
    vx: rnd(-14, 14),
    vy: glows ? rnd(-60, -20) : rnd(-6, 4),
    g: glows ? -10 : 40,
    life: rnd(0.5, 1.1),
    from: rnd(0.4, 0.9),
    to: 0.2,
    tint: glows ? ROSE : PAPER,
  });
}

type Shared =
  | 'birth'
  | 'struck'
  | 'burning'
  | 'rings'
  | 'lanes'
  | 'alarms'
  | 'beneath'
  | 'goesOn'
  | 'sounds'
  | 'threatens'
  | 'moments'
  | 'vigour';

/** Her horns go into the ground, or into somebody. */
const crashes = (fx: Fx, x: number, y: number): void => {
  fx.jolt(7);
  fx.flash(x, y, RAMS);
  fx.puff(x, y + 12, SOIL, 16, 120, 170);
  fx.puff(x, y + 10, BONE, 5, 90, 120);
};
/** The gown goes everywhere, in the frame in which the light opens it. */
const bursts = (fx: Fx, x: number, y: number): void => {
  fx.jolt(8);
  fx.flash(x, y, BREAKS);
  fx.puff(x, y - 26, PAPER, 26, 190, 130);
  fx.puff(x, y - 30, ROSE, 14, 130, -30);
};

/** She calls, with all her gown new: what she has made is about to be life. */
const calls = (fx: Fx, x: number, y: number): void => {
  fx.jolt(3);
  fx.flash(x, y, BREAKS);
};
/** What she had made comes off in one go. */
const tears = (fx: Fx, x: number, y: number): void => {
  fx.jolt(4);
  fx.puff(x, y - 26, BONE, 22, 170, 120);
  fx.puff(x, y - 20, PAPER, 8, 110, 150);
};

/** `size`: times the one of the forest. `wide`: half of what she sweeps when she charges. */
export const queenly = (size: number, wide: number): Pick<EnemyCard<Doing>, Shared> => ({
  // She climbs, which is her first state and has its own.
  birth: { clip: null, sound: 'silent' },
  // Stones hardly do anything to her: they sound like on a nest.
  struck: {
    show(fx, x, y, damage) {
      if (damage > 0) fx.number(x, y - 20 * size, damage);
      if (damage > QUEEN.grip) fx.puff(x, y - 24 * size, PAPER, 5, 70, 120);
    },
    clip: (damage) => (damage > QUEEN.grip ? 'blow.plant' : 'nest.ping'),
    sound: (damage) => (damage > QUEEN.grip ? 'hitPlant' : 'bounce'),
  },
  burning: BURNING,
  rings: { raise: QUEEN.slam },
  lanes: { aim: wide },
  alarms: { gape: true, gnash: true },
  beneath: { dive: Infinity, climb: UP },
  moments: {
    mend: { at: 42, show: calls },
    torn: { at: 0, show: tears },
    shed: { at: 27, show: bursts },
    stuck: { at: 0, show: crashes },
    skid: { at: 0, show: crashes },
  },
  vigour: {
    dims: 40,
    keeps: 0xff0000,
    gathers: { radius: 110 * size, color: 0xff9ac8, night: 0.6, halo: 0.2, up: 34 * size },
    strains: { mend: 0.6, lay: 0.8, shed: 1, charge: 0.4, stuck: 0.35 },
    lands: {},
    sheds: flakes,
  },
  goesOn: {
    eat: (fx, x, y) => fx.puff(x, y + QUEEN.behind, LEAF, 2, 46, 90),
    swallow: (fx, x, y) => fx.puff(x, y - 26 * size, LEAF, 2, 26, -60),
    mend: (fx, x, y) => fx.puff(x + rnd(-30, 30), y + 8, BONE, 1, 20, -70),
    lay: (fx, x, y) => fx.puff(x, y - 8, ROSE, 2, 40, -50),
    charge(fx, x, y) {
      fx.jolt(1.6);
      for (const side of [-1, 1]) fx.puff(x + side * wide * 0.5, y + 14, DUST, 4, 60, 40);
    },
    stuck: (fx, x, y) => fx.puff(x + rnd(-24, 24), y + 12, SOIL, 2, 44, 120),
  },
  sounds: {
    climb: 'queenClimb',
    dive: 'queenDive',
    // Her steps, one by one.
    walk: 'silent',
    eat: 'queenEat',
    swallow: 'queenSwallow',
    reel: 'queenReel',
    raise: 'queenWarn',
    // The event of each of the two blows already sounds.
    slam: 'silent',
    gape: 'queenGape',
    bite: 'silent',
    lay: 'queenLay',
    mend: 'queenMend',
    torn: 'queenTorn',
    shed: 'queenShed',
    run: 'silent',
    aim: 'queenAim',
    charge: 'queenCharge',
    stuck: 'queenStuck',
    skid: 'queenSkid',
    gnash: 'queenGape',
    rend: 'silent',
  },
  threatens: { raise: QUEEN.slam },
});
