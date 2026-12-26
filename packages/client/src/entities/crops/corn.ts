import { recoil, still, struggle, swell } from '../../render/clips.ts';
import type { CropCard, ShotCard } from '../card.ts';
import { PLANT_LIGHTS, PLANT_SOUNDS, SPROUTS, lootOf } from './common.ts';

export const corn: CropCard = {
  clips: {
    ...SPROUTS,
    ripe: { sprite: 'ripeCorn', motion: swell },
    restless: { sprite: 'ripeCorn', motion: struggle },
  },
  pickup: lootOf('ripeCorn'),

  lights: PLANT_LIGHTS,

  sounds: { ...PLANT_SOUNDS, awaken: 'awakenCorn' },
  use: { gesture: { motion: recoil, ticks: 10 }, show: null, sound: 'burst' },
};

export const kernel: ShotCard = {
  clip: { sprite: 'kernel', motion: still },
  light: null,
  // The whole burst sounds once.
  sound: 'silent',
  spent: { show: null, sound: 'missing' },
};
