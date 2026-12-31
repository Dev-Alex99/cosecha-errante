import { PEBBLE, Shot } from '@ce/shared';
import { play } from '../render/clips.ts';
import { aimOf } from './aim.ts';
import type { LateCards, ShotCard } from './card.ts';
import { pebble } from './sling.ts';

/** How the chips jump back: turned from its way, and how fast. */
const CHIPS = [
  [-1, 75],
  [-0.55, 120],
  [-0.1, 90],
  [0.4, 130],
  [0.9, 80],
] as const;
/** At the height of the chest, as the shots. */
const HIGH = 5;

/** That of the oak sling: heavier, and the air behind it is seen. */
const oakStone: ShotCard = {
  ...pebble,
  clip: play('oak.stone'),
  spent: { show: null, clip: 'oak.spent', sound: 'spent' },
  /** It weighs: chips fly back at whoever fired it, and dust stays where it hit. */
  lands: {
    show(fx, x, y, a) {
      const back = aimOf(a) + Math.PI;
      for (const [turn, speed] of CHIPS)
        fx.add(speed > 100 ? 'oak.chip' : 'oak.bit', x, y - HIGH, {
          vx: Math.cos(back + turn) * speed,
          vy: Math.sin(back + turn) * speed - 40,
          g: 340,
          life: 0.4,
        });
    },
    clip: 'oak.lands',
    sound: 'stoneHit',
  },
  tail: { clips: [play('oak.wake'), play('oak.wakeThin')], every: 1, life: PEBBLE.life },
};
export const THE_OAK: LateCards = { enemies: {}, shots: { [Shot.OakStone]: oakStone } };
