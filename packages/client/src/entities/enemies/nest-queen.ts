import { ENEMIES, EnemyKind, FIRST_REIGN, PLAYER } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Fx } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, LateCards, EnemyCard } from '../card.ts';
import { NAME, PAPER, ROSE, SOIL, TIPS, queenly, type Doing } from './queen.ts';

const LANDS: Flash = { radius: 120, color: 0xffdc96, night: 1, halo: 0, up: 0, seconds: 0.35 };
/** The blow that finishes her: what was left of the light that was in her gown. */
const FALLS: Flash = { radius: 150, color: 0xffb8d8, night: 1, halo: 0.3, up: 30, seconds: 1.1 };

/** What her weight does when it falls. */
const treads = (fx: Fx, x: number, y: number): void => {
  fx.jolt(1.2);
  for (const side of [-34, 34]) fx.puff(x + side, y + 16, SOIL, 3, 34, 60);
};

const common = queenly(1, ENEMIES[EnemyKind.NestQueen].radius + PLAYER.radius);

export const nestQueen: EnemyCard<Doing> = {
  ...common,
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
    lay: play('queen-turns.lay'),
    mend: play('queen-turns.mend'),
    torn: play('queen-turns.torn'),
    shed: play('queen-turns.shed'),
    run: play('freed-queen.run', 'freed-queen.rest'),
    aim: toBlow('freed-queen.charge'),
    charge: play('freed-queen.dash'),
    stuck: play('freed-queen.stuck'),
    skid: play('freed-queen.skid'),
    gnash: toBlow('freed-queen.gnaw'),
    rend: fromBlow('freed-queen.gnaw'),
  },
  // Something so big, and that is hit all the time, cannot be red most of the fight.
  hurt: { tint: 0xffa8b4, clip: 'nest-queen.hurt' },
  burning: { ...common.burning, clip: 'nest-queen.burn' },
  // She has no life left, but she leaves on her own feet.
  death: {
    show(fx, x, y) {
      fx.jolt(6);
      fx.flash(x, y, FALLS);
      fx.puff(x, y - 26, ROSE, 14, 110, 60);
    },
    clip: 'queen-turns.flee',
    sound: 'queenFlees',
  },
  light: { radius: 86, color: 0xb08cff, night: 0.6, halo: 0.12, up: 34 },
  feet: 16,
  eyes: { ahead: 12, up: 51 },
  regains: { mend: FIRST_REIGN.mends?.part },
  treads: [
    // Her weight falls twice in each turn of the clip, a bit after its first frame.
    { states: ['walk'], from: 2, every: 16, show: treads, sound: 'queenStep' },
    { states: ['run'], from: 6, every: 12, show: treads, sound: 'queenStep' },
  ],

  returns: {
    show: (fx, x, y) => fx.puff(x, y, SOIL, 6, 60, 90),
    clip: 'nest-queen.back',
    // It is already heard how she hides, and then how she comes up.
    sound: 'silent',
  },
  words: {
    comes: ['No amanece hasta que caiga', 4, 'Reina del nido'],
    rages: ['¡La Reina se enfurece!', 2.4],
    ends: 'La Reina huye sin un cuerno. El paso se abre',
    name: NAME,
    tips: TIPS,
    now: { mend: true },
  },
};

/** Her two blades go into the ground: more than the fists of a pumpkin, and farther. */
export const queenSlam: Act = {
  show(fx, x, y) {
    fx.jolt(9);
    fx.flash(x, y, LANDS);
    for (const side of [-1, 1]) fx.puff(x + side * 47, y + 16, SOIL, 9, 110, 160);
    fx.puff(x, y + 6, PAPER, 5, 90, 140);
  },
  clip: 'nest-queen-quake.slam',
  sound: 'queenSlam',
};

export const THE_QUEEN: LateCards = { enemies: { [EnemyKind.NestQueen]: nestQueen }, slams: { 1: queenSlam } };
