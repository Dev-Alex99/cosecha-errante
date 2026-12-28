import type { EnemyKind, StateOf } from '@ce/shared';
import type { EnemyCard } from '../card.ts';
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
