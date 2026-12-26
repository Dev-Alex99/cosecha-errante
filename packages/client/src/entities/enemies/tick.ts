import type { EnemyKind, StateOf } from '@ce/shared';
import type { EnemyCard } from '../card.ts';
import { COMMON_SOUNDS, HURT, PARASITE_DEATH, commonClips } from './common.ts';

export const tick: EnemyCard<StateOf<typeof EnemyKind.Tick>> = {
  clips: commonClips('tick'),
  hurt: HURT,
  death: PARASITE_DEATH,
  rings: null,

  light: null,

  sounds: COMMON_SOUNDS,
};
