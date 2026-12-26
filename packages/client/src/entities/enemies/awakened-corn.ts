import type { EnemyKind, StateOf } from '@ce/shared';
import { still } from '../../render/clips.ts';
import type { EnemyCard, ShotCard } from '../card.ts';
import { AWAKENED_DEATH, AWAKENED_LIGHT, COMMON_SOUNDS, HURT, commonClips } from './common.ts';

export const awakenedCorn: EnemyCard<StateOf<typeof EnemyKind.Corn>> = {
  clips: commonClips('corn'),
  hurt: HURT,
  death: AWAKENED_DEATH,
  rings: null,

  light: AWAKENED_LIGHT,

  sounds: { ...COMMON_SOUNDS, warn: 'cornWarn' },
  threatens: { warn: Infinity },
};

export const enemyKernel: ShotCard = {
  clip: { sprite: 'kernel', motion: still, tint: 0xff9070 },
  light: { radius: 20, color: 0xff7050, night: 0.6, halo: 0.5, up: 5 },
  sound: 'cornFire',
};
