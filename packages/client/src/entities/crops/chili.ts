import { CHILI_CONE } from '@ce/shared';
import { bounce, struggle, swell } from '../../render/clips.ts';
import { rnd } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, CropCard } from '../card.ts';
import { PLANT_LIGHTS, PLANT_SOUNDS, SPROUTS } from './common.ts';

export const chili: CropCard = {
  clips: {
    ...SPROUTS,
    ripe: { sprite: 'ripeChili', motion: swell },
    restless: { sprite: 'ripeChili', motion: struggle },
  },
  pickup: { sprite: 'ripeChili', motion: bounce },

  lights: PLANT_LIGHTS,

  sounds: { ...PLANT_SOUNDS, awaken: 'awakenChili' },
  // The flame of the server comes at once.
  use: { show: null, sound: 'silent' },
};

const FIRE = [0xffe070, 0xff9a30, 0xe5483f];

const FLAME_FLASH: Flash = { radius: 90, color: 0xff9a50, night: 1, halo: 0, up: 0, seconds: 0.3 };

export const flame: Act = {
  /** `a` is where it points, from 0 to 255. */
  show(fx, x, y, a) {
    const aim = (a / 255) * Math.PI * 2 - Math.PI;
    for (let i = 0; i < 34; i++) {
      const angle = aim + rnd(-1, 1) * CHILI_CONE.halfAngle,
        v = rnd(0.35, 1) * CHILI_CONE.range * 2.6;
      fx.add('px', x, y - 5, {
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: rnd(0.2, 0.38),
        from: rnd(0.8, 1.6),
        to: rnd(1.4, 3),
        tint: FIRE[i % 3],
        alpha: 0.9,
      });
    }
    fx.jolt(2);
    fx.flash(x, y, FLAME_FLASH);
  },
  sound: 'flame',
};
