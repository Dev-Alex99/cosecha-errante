import { CORN_SHOT } from '@ce/shared';
import { play, seen } from '../../render/clips.ts';
import type { CropCard, ShotCard } from '../card.ts';
import { aimOf } from '../aim.ts';
import { CHEST, PLANT_SOUNDS, given, plantClips, refused } from './common.ts';

export const corn: CropCard = {
  ...plantClips('corn', 0xffd84a),
  asleep: 'asleep.corn',
  bead: `
    ...yy.
    ..yYya
    .yyyya
    lyyya.
    llyag.
    .lgg..`,

  sounds: { ...PLANT_SOUNDS, restless: 'restlessCorn', awaken: 'awakenCorn' },
  given: given('corn', 'eat', 'feed'),
  refused: refused('corn'),
  eaten: { says: 'Comer maíz: te cura', crumbs: 0xf6c85a },
  use: {
    gesture: seen('player.corn'),
    show: null,
    clip: 'corn.fired',
    spots: [{ ahead: 13, turn: 0, up: CHEST, after: 0 }],
    sound: 'burst',
  },
};

export const kernel: ShotCard = {
  clip: play('kernel.fly'),
  light: null,
  // The whole burst sounds once.
  sound: 'silent',
  spent: { show: null, clip: 'kernel.spent', sound: 'spent' },
  through: null,
  lands: null,
  tail: null,
};

/** How the chips leave whoever the grain goes through: turned from its way, and how fast. */
const CHIPS = [
  [-0.5, 90],
  [-0.16, 140],
  [0.2, 115],
  [0.55, 80],
] as const;
/** At the height of the chest, as the shots. */
const HIGH = 5;

/** That of whoever has the upgrade: it shines, leaves a trail and comes out of the other side with a crack. */
export const hardKernel: ShotCard = {
  ...kernel,
  clip: play('kernel.hard'),
  through: {
    show(fx, x, y, a) {
      const to = aimOf(a);
      for (const [turn, speed] of CHIPS)
        fx.add('kernel.chip', x, y - HIGH, {
          vx: Math.cos(to + turn) * speed,
          vy: Math.sin(to + turn) * speed - 20,
          g: 160,
          life: 0.32,
          to: 0.4,
        });
    },
    clip: 'kernel.through',
    sound: 'pierce',
  },
  tail: {
    clips: [play('kernel.tail'), play('kernel.tailThin'), play('kernel.tailEnd')],
    every: 0.5,
    life: CORN_SHOT.life,
  },
};
