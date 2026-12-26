import { bounce, still, struggle, swell } from '../../render/clips.ts';
import type { CropCard, ShotCard } from '../card.ts';
import { PLANT_LIGHTS, PLANT_SOUNDS, SPROUTS } from './common.ts';

export const corn: CropCard = {
  clips: {
    ...SPROUTS,
    ripe: { sprite: 'ripeCorn', motion: swell },
    restless: { sprite: 'ripeCorn', motion: struggle },
  },
  pickup: { sprite: 'ripeCorn', motion: bounce },

  lights: PLANT_LIGHTS,

  sounds: { ...PLANT_SOUNDS, awaken: 'awakenCorn' },
  use: { show: null, sound: 'burst' },
};

export const kernel: ShotCard = {
  clip: { sprite: 'kernel', motion: still },
  light: null,
  // The whole burst sounds once.
  sound: 'silent',
};
