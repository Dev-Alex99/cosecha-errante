import { BOMB } from '@ce/shared';
import { bounce, lob, struggle, swell } from '../../render/clips.ts';
import type { Act, CropCard, ShotCard } from '../card.ts';
import { PLANT_LIGHTS, PLANT_SOUNDS, SPROUTS } from './common.ts';

export const pumpkin: CropCard = {
  clips: {
    ...SPROUTS,
    ripe: { sprite: 'ripePumpkin', motion: swell },
    restless: { sprite: 'ripePumpkin', motion: struggle },
  },
  pickup: { sprite: 'ripePumpkin', motion: bounce },

  lights: PLANT_LIGHTS,

  sounds: PLANT_SOUNDS,
  use: { show: null, sound: 'missing' },
};

export const bomb: ShotCard = {
  clip: { sprite: 'bomb', motion: lob(BOMB.flight) },
  light: null,
  // Throwing it is what should sound, and it lands with an event.
  sound: 'silent',
};

export const boom: Act = {
  show(fx, x, y) {
    fx.jolt(6);
    fx.add('glow', x, y, { from: 0.9, to: 0.3, life: 0.3, tint: 0xffc060 });
    fx.add('ring', x, y, { from: 0.2, to: 1, life: 0.28, tint: 0xffe0a0 });
    fx.puff(x, y, 0xf28c38, 18, 130);
    fx.puff(x, y, 0x6b4433, 10, 70);
  },
  sound: 'boom',
};
