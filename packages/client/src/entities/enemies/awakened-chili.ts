import type { EnemyKind, StateOf } from '@ce/shared';
import { lunge } from '../../render/clips.ts';
import type { EnemyCard } from '../card.ts';
import { AWAKENED_DEATH, HURT, walking, warning } from './common.ts';

export const awakenedChili: EnemyCard<StateOf<typeof EnemyKind.Chili>> = {
  clips: {
    walk: walking('chili'),
    brace: warning('chili'),
    charge: { sprite: 'chili', motion: lunge },
  },
  hurt: HURT,
  death: AWAKENED_DEATH,
  rings: null,

  light: { radius: 52, color: 0xff4028, night: 0.5, halo: 0, up: 6 },

  sounds: {
    walk: 'missing',
    brace: 'chiliWarn',
    charge: 'chiliCharge',
  },
  threatens: { brace: Infinity },
};
