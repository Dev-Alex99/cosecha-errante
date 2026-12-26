import { SLAM_RADIUS, type EnemyKind, type StateOf } from '@ce/shared';
import type { Act, EnemyCard } from '../card.ts';
import { AWAKENED_DEATH, AWAKENED_LIGHT, HURT, walking, warning } from './common.ts';

export const awakenedPumpkin: EnemyCard<StateOf<typeof EnemyKind.Pumpkin>> = {
  clips: {
    walk: walking('pumpkin'),
    raise: warning('pumpkin'),
    slam: walking('pumpkin'),
  },
  hurt: HURT,
  death: AWAKENED_DEATH,
  rings: { raise: SLAM_RADIUS },

  light: AWAKENED_LIGHT,

  sounds: {
    walk: 'missing',
    raise: 'missing',
    // Its event already sounds.
    slam: 'silent',
  },
};

export const slam: Act = {
  show(fx, x, y) {
    fx.jolt(6);
    fx.add('ring', x, y, { from: 0.3, to: 1, life: 0.25, tint: 0xffa060 });
    fx.puff(x, y, 0xb8925f, 16, 110);
  },
  sound: 'slam',
};
