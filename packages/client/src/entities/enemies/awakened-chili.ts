import type { EnemyKind, StateOf } from '@ce/shared';
import { lunge } from '../../render/clips.ts';
import type { EnemyCard } from '../card.ts';
import { AWAKENED, AWAKENED_DEATH, HURT, LOOSE_ALARMS, LOOSE_SOUNDS, looseClips, walking, warning } from './common.ts';

export const awakenedChili: EnemyCard<StateOf<typeof EnemyKind.Chili>> = {
  clips: {
    walk: walking('chili'),
    brace: warning('chili'),
    charge: { sprite: 'chili', motion: lunge },
    ...looseClips('chili'),
  },
  ...AWAKENED,
  hurt: HURT,
  death: AWAKENED_DEATH,
  rings: null,
  alarms: LOOSE_ALARMS,

  light: { radius: 52, color: 0xff4028, night: 0.5, halo: 0, up: 6 },

  sounds: {
    walk: 'missing',
    brace: 'chiliWarn',
    charge: 'chiliCharge',
    ...LOOSE_SOUNDS,
  },
  threatens: { brace: Infinity },
};
