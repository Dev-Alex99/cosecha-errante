import type { EnemyKind, StateOf } from '@ce/shared';
import { still } from '../../render/clips.ts';
import type { EnemyCard, ShotCard } from '../card.ts';
import {
  AWAKENED,
  AWAKENED_DEATH,
  AWAKENED_LIGHT,
  COMMON_SOUNDS,
  HURT,
  LOOSE_ALARMS,
  LOOSE_SOUNDS,
  commonClips,
  looseClips,
} from './common.ts';

export const awakenedCorn: EnemyCard<StateOf<typeof EnemyKind.Corn>> = {
  clips: { ...commonClips('corn'), ...looseClips('corn') },
  ...AWAKENED,
  hurt: HURT,
  death: AWAKENED_DEATH,
  rings: null,
  alarms: LOOSE_ALARMS,

  light: AWAKENED_LIGHT,

  sounds: { ...COMMON_SOUNDS, warn: 'cornWarn', ...LOOSE_SOUNDS },
  threatens: { warn: Infinity },
};

export const enemyKernel: ShotCard = {
  clip: { sprite: 'kernel', motion: still, tint: 0xff9070 },
  light: { radius: 20, color: 0xff7050, night: 0.6, halo: 0.5, up: 5 },
  sound: 'cornFire',
  spent: { show: null, sound: 'missing' },
};
