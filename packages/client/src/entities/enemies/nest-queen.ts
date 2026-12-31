import { EnemyKind, QUEEN, type StateOf } from '@ce/shared';
import { RAMPS, colour } from '../../art/palette.ts';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, BossCards, EnemyCard } from '../card.ts';
import { BURNING } from './common.ts';

const LEAF = colour(RAMPS.leaf[3]);
const SOIL = colour(RAMPS.soil[3]);
const PAPER = colour(RAMPS.stone[1]);
const LANDS: Flash = { radius: 120, color: 0xffdc96, night: 1, halo: 0, up: 0, seconds: 0.35 };
/** The blow that finishes her, and the light that was in her gown, which comes out when it breaks: the brightest one. */
const FALLS: Flash = { radius: 150, color: 0xffb8d8, night: 1, halo: 0.3, up: 30, seconds: 1.1 };

/** Of her clip of walking: her weight falls twice in each turn, a bit after its first frame. */
const WALKS = { state: 'walk', from: 2, every: 16 } as const;
/** In her clip of coming up, when she lands. */
const UP = 64;

export const nestQueen: EnemyCard<StateOf<typeof EnemyKind.NestQueen>> = {
  clips: {
    climb: play('nest-queen.climb'),
    dive: play('nest-queen.dive'),
    walk: play('nest-queen.walk', 'nest-queen.rest'),
    eat: play('nest-queen.eat'),
    swallow: play('nest-queen.swallow'),
    reel: play('nest-queen.reel'),
    raise: toBlow('nest-queen.raise'),
    slam: fromBlow('nest-queen.raise'),
    gape: toBlow('nest-queen.gnaw'),
    bite: fromBlow('nest-queen.gnaw'),
  },
  // She climbs, which is her first state and has its own.
  birth: { clip: null, sound: 'silent' },
  // Stones hardly do anything to her: they sound like on a nest.
  struck: {
    show(fx, x, y, damage) {
      if (damage > 0) fx.number(x, y - 20, damage);
      if (damage > QUEEN.grip) fx.puff(x, y - 24, PAPER, 5, 70, 120);
    },
    clip: (damage) => (damage > QUEEN.grip ? 'blow.plant' : 'nest.ping'),
    sound: (damage) => (damage > QUEEN.grip ? 'hitPlant' : 'bounce'),
  },
  // Something so big, and that is hit all the time, cannot be red most of the fight.
  hurt: { tint: 0xffa8b4, clip: 'nest-queen.hurt' },
  burning: { ...BURNING, clip: 'nest-queen.burn' },
  death: {
    show(fx, x, y) {
      fx.jolt(6);
      fx.flash(x, y, FALLS);
    },
    clip: 'nest-queen.die',
    sound: 'queenDeath',
  },
  rings: { raise: QUEEN.slam },
  alarms: { gape: true },
  light: { radius: 86, color: 0xb08cff, night: 0.6, halo: 0.12, up: 34 },
  feet: 16,
  treads: {
    ...WALKS,
    show(fx, x, y) {
      fx.jolt(1.2);
      fx.puff(x - 34, y + 16, SOIL, 3, 34, 60);
      fx.puff(x + 34, y + 16, SOIL, 3, 34, 60);
    },
    sound: 'queenStep',
  },
  returns: {
    show: (fx, x, y) => fx.puff(x, y, SOIL, 6, 60, 90),
    clip: 'nest-queen.back',
    // It is already heard how she hides, and then how she comes up.
    sound: 'silent',
  },
  beneath: { dive: Infinity, climb: UP },
  words: {
    comes: ['No amanece hasta que caiga', 4, 'Reina del nido'],
    rages: ['¡La Reina se enfurece!', 2.4],
    name: 'la Reina',
    tips: {
      eat: 'Comer la cura: un disparo de cultivo se lo quita de la boca, una piedra no',
      swallow: 'La Reina ha recuperado vida. Sin plantas maduras no tiene qué comer',
      gape: '¡La Reina muerde el corazón!',
    },
  },
  goesOn: {
    eat: (fx, x, y) => fx.puff(x, y + QUEEN.behind, LEAF, 2, 46, 90),
    swallow: (fx, x, y) => fx.puff(x, y - 26, LEAF, 2, 26, -60),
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
  },
  threatens: { raise: QUEEN.slam },
};

/** Her two blades go into the ground: more than the fists of a pumpkin, and farther. */
export const queenSlam: Act = {
  show(fx, x, y) {
    fx.jolt(9);
    fx.flash(x, y, LANDS);
    for (const side of [-1, 1]) fx.puff(x + side * 47, y + 16, SOIL, 9, 110, 160);
  },
  clip: 'nest-queen-quake.slam',
  sound: 'queenSlam',
};

export const THE_QUEEN: BossCards = { enemies: { [EnemyKind.NestQueen]: nestQueen }, slams: { 1: queenSlam } };
