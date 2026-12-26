import type { EnemyKind, StateOf } from '@ce/shared';
import { lunge } from '../../render/clips.ts';
import type { EnemyCard } from '../card.ts';
import { AWAKENED_DEATH, AWAKENED_LIGHT, HURT, walking, warning } from './common.ts';

export const awakenedChili: EnemyCard<StateOf<typeof EnemyKind.Chili>> = {
  clips: {
    walk: walking('chili'),
    brace: warning('chili'),
    charge: { sprite: 'chili', motion: lunge },
  },
  hurt: HURT,
  death: AWAKENED_DEATH,
  rings: null,

  light: AWAKENED_LIGHT,

  sounds: {
    walk: 'missing',
    brace: 'missing',
    charge: 'missing',
  },
};
