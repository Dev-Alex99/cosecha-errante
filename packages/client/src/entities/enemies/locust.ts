import type { EnemyKind, StateOf } from '@ce/shared';
import type { Act, EnemyCard } from '../card.ts';
import { COMMON_SOUNDS, HURT, PARASITE, PARASITE_DEATH, commonClips, warning } from './common.ts';

export const locust: EnemyCard<StateOf<typeof EnemyKind.Locust>> = {
  clips: { ...commonClips('locust'), eat: warning('locust') },
  ...PARASITE,
  hurt: HURT,
  death: PARASITE_DEATH,
  rings: null,
  alarms: null,

  light: null,

  // Only against the heart, once there is nothing left to eat.
  sounds: { ...COMMON_SOUNDS, warn: 'missing', eat: 'locustEat' },
  threatens: {},
};

/** It has finished a plant. */
export const eaten: Act = {
  show: (fx, x, y) => fx.puff(x, y - 4, 0x74b84c, 12, 60, 60),
  sound: 'eaten',
};
