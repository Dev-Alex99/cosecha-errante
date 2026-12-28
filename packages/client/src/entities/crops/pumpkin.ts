import { BOMB } from '@ce/shared';
import { lob, struggle, swell, swing } from '../../render/clips.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, CropCard, ShotCard } from '../card.ts';
import { PLANT_LIGHTS, PLANT_SOUNDS, SPROUTS, lootOf } from './common.ts';

export const pumpkin: CropCard = {
  clips: {
    ...SPROUTS,
    ripe: { sprite: 'ripePumpkin', motion: swell },
    restless: { sprite: 'ripePumpkin', motion: struggle },
  },
  endings: {},
  pickup: lootOf('ripePumpkin'),

  lights: PLANT_LIGHTS,

  sounds: { ...PLANT_SOUNDS, awaken: 'awakenPumpkin' },
  use: { gesture: { motion: swing, ticks: 8 }, show: null, sound: 'throwBomb' },
};

export const bomb: ShotCard = {
  clip: { sprite: 'bomb', motion: lob(BOMB.flight) },
  light: null,
  // Throwing it is what should sound, and it lands with an event.
  sound: 'silent',
  // It lands, and that is another event.
  spent: { show: null, clip: null, sound: 'silent' },
};

const BOOM_FLASH: Flash = { radius: 100, color: 0xffdc96, night: 1, halo: 0, up: 0, seconds: 0.35 };

export const boom: Act = {
  show(fx, x, y) {
    fx.jolt(6);
    fx.flash(x, y, BOOM_FLASH);
    fx.add('glow', x, y, { from: 0.9, to: 0.3, life: 0.3, tint: 0xffc060 });
    fx.add('ring', x, y, { from: 0.2, to: 1, life: 0.28, tint: 0xffe0a0 });
    fx.puff(x, y, 0xf28c38, 18, 130);
    fx.puff(x, y, 0x6b4433, 10, 70);
  },
  sound: 'boom',
};
