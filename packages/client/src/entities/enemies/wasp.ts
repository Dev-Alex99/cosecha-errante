import type { EnemyKind, StateOf } from '@ce/shared';
import { still } from '../../render/clips.ts';
import type { EnemyCard, ShotCard } from '../card.ts';
import { COMMON_SOUNDS, HURT, PARASITE, PARASITE_DEATH, commonClips } from './common.ts';

export const wasp: EnemyCard<StateOf<typeof EnemyKind.Wasp>> = {
  clips: commonClips('wasp'),
  ...PARASITE,
  hurt: HURT,
  death: PARASITE_DEATH,
  rings: null,
  alarms: null,

  light: null,

  sounds: { ...COMMON_SOUNDS, warn: 'waspWarn' },
  threatens: { warn: Infinity },
};

export const spit: ShotCard = {
  clip: { sprite: 'spit', motion: still },
  light: { radius: 20, color: 0x9dff60, night: 0.6, halo: 0.5, up: 5 },
  sound: 'waspSpit',
  spent: { show: null, sound: 'missing' },
};
