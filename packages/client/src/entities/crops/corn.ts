import { play, recoil } from '../../render/clips.ts';
import type { CropCard, ShotCard } from '../card.ts';
import { PLANT_LIGHTS, PLANT_SOUNDS } from './common.ts';

export const corn: CropCard = {
  clips: {
    dry: play('corn.dry'),
    sprout: play('corn.sprout'),
    tall: play('corn.tall'),
    ripe: play('corn.ripe'),
    restless: play('corn.restless'),
  },
  endings: { harvested: 'corn.harvested', eaten: 'corn.eaten', awaken: 'corn.awaken' },
  pickup: {
    lie: play('corn.lie'),
    last: play('corn.last'),
    drop: { show: null, clip: 'corn.drop', sound: 'missing' },
    // From then on it is drawn as `last`.
    expiring: { show: null, clip: null, sound: 'missing' },
    lost: { show: null, clip: 'corn.lost', sound: 'missing' },
  },

  lights: PLANT_LIGHTS,

  sounds: { ...PLANT_SOUNDS, awaken: 'awakenCorn' },
  use: { gesture: { motion: recoil, ticks: 10 }, show: null, clip: 'corn.fired', ahead: 13, sound: 'burst' },
};

export const kernel: ShotCard = {
  clip: play('kernel.fly'),
  light: null,
  // The whole burst sounds once.
  sound: 'silent',
  spent: { show: null, clip: 'kernel.spent', sound: 'missing' },
};
