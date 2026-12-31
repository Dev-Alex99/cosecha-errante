import { ENEMIES, EnemyKind, PLAYER, Shot } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Fx } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { LateCards, EnemyCard } from '../card.ts';
import { NAME, ROSE, SOIL, TIPS, queenly, type Doing } from './queen.ts';
import { rush } from './queen-brood.ts';

const FALLS: Flash = { radius: 200, color: 0xffb8d8, night: 1, halo: 0.4, up: 40, seconds: 1.3 };
const FURY: Flash = { radius: 220, color: 0xff5a5a, night: 1, halo: 0.5, up: 40, seconds: 1 };
/** Times the one of the forest: see `LAST_STAGE` (art/queen/queen.ts). */
const SIZE = 1.41;

/** What her weight does when it falls. */
const treads = (fx: Fx, x: number, y: number): void => {
  fx.jolt(2);
  for (const side of [-48, 48]) fx.puff(x + side, y + 22, SOIL, 5, 44, 70);
};

const common = queenly(SIZE, ENEMIES[EnemyKind.LastQueen].radius + PLAYER.radius);

/** The one that comes back at the end of the journey: bigger, without a horn, and with more light in her. */
export const lastQueen: EnemyCard<Doing> = {
  ...common,
  sounds: { ...common.sounds, aim: 'queenAimAgain' },
  clips: {
    climb: play('last-queen.climb'),
    dive: play('last-queen.dive'),
    walk: play('last-queen.walk', 'last-queen.rest'),
    eat: play('last-feast.eat'),
    swallow: play('last-feast.swallow'),
    reel: play('last-feast.reel'),
    raise: toBlow('last-queen.raise'),
    slam: fromBlow('last-queen.raise'),
    gape: toBlow('last-queen.gnaw'),
    bite: fromBlow('last-queen.gnaw'),
    lay: play('last-feast.lay'),
    // She never does: see `LAST_REIGN`.
    mend: play('last-queen.rest'),
    torn: play('last-queen.rest'),
    shed: play('last-feast.shed'),
    run: play('last-freed.run', 'last-freed.rest'),
    aim: toBlow('last-freed.charge'),
    charge: play('last-freed.dash'),
    stuck: play('last-fury.stuck'),
    skid: play('last-fury.skid'),
    gnash: toBlow('last-fury.gnaw'),
    rend: fromBlow('last-fury.gnaw'),
  },
  hurt: { tint: 0xffa8b4, clip: 'last-queen.hurt' },
  burning: { ...common.burning, clip: 'last-queen.burn' },
  death: {
    show(fx, x, y) {
      fx.jolt(7);
      fx.flash(x, y, FALLS);
      fx.puff(x, y - 40, ROSE, 20, 150, 60);
    },
    clip: 'last-end.die',
    sound: 'queenDeath',
  },
  light: { radius: 116, color: 0xd08cff, night: 0.7, halo: 0.16, up: 46 },
  feet: 22,
  eyes: { ahead: 17, up: 71 },
  treads: [
    // Her weight falls twice in each turn of the clip, a bit after its first frame.
    { states: ['walk'], from: 2, every: 16, show: treads, sound: 'queenStep' },
    { states: ['run'], from: 6, every: 12, show: treads, sound: 'queenStep' },
  ],

  returns: {
    show: (fx, x, y) => fx.puff(x, y, SOIL, 10, 80, 100),
    clip: 'last-queen.back',
    sound: 'silent',
  },
  words: {
    name: NAME,
    comes: ['La Reina trae el bosque: aquí las plantas crecen como en casa', 4, '¡Ha vuelto!'],
    rages: ['La Reina pierde la paciencia: muerde cada vez más fuerte', 3],
    roars: {
      show(fx, x, y) {
        fx.jolt(7);
        fx.flash(x, y, FURY);
        fx.puff(x, y - 40, ROSE, 18, 130, -60);
      },
      clip: null,
      beast: 'pain',
      sound: 'queenRages',
    },
    // What is said would cover the light that comes out of her.
    quiet: 1.5,
    tips: {
      ...TIPS,
      aim: 'Embiste dos veces seguidas a quien la hirió el último: esquiva las dos',
    },
  },
};

/** With the way that both of them are about to run. */
export const THE_LAST_QUEEN: LateCards = {
  enemies: { [EnemyKind.LastQueen]: lastQueen },
  shots: { [Shot.Rush]: rush },
};
