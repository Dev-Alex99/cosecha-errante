import { play, seen } from '../../render/clips.ts';
import type { CropCard, ShotCard } from '../card.ts';
import { CHEST, PLANT_LIGHTS, PLANT_SOUNDS, given, plantClips } from './common.ts';

export const corn: CropCard = {
  ...plantClips('corn'),

  lights: PLANT_LIGHTS,

  sounds: { ...PLANT_SOUNDS, awaken: 'awakenCorn' },
  given: given('corn', 'eat', 'feed'),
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
};
