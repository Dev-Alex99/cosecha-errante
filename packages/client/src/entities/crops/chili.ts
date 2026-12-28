import { CHILI_CONE } from '@ce/shared';
import { recoil, struggle, swell } from '../../render/clips.ts';
import { rnd } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';
import type { CropCard, DeedCard } from '../card.ts';
import { PLANT_LIGHTS, PLANT_SOUNDS, SPROUTS, lootOf } from './common.ts';

const FIRE = [0xffe070, 0xff9a30, 0xe5483f];

const FLAME_FLASH: Flash = { radius: 90, color: 0xff9a50, night: 1, halo: 0, up: 0, seconds: 0.3 };

const flame: DeedCard = {
  gesture: { motion: recoil, ticks: 9 },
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

export const chili: CropCard = {
  clips: {
    ...SPROUTS,
    ripe: { sprite: 'ripeChili', motion: swell },
    restless: { sprite: 'ripeChili', motion: struggle },
  },
  endings: {},
  pickup: lootOf('ripeChili'),

  lights: PLANT_LIGHTS,

  sounds: { ...PLANT_SOUNDS, awaken: 'awakenChili' },
  use: flame,
};
