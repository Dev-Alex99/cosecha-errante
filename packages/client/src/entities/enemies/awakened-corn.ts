import type { EnemyKind, StateOf } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { EnemyCard, ShotCard } from '../card.ts';
import {
  AWAKENED,
  AWAKENED_DEATH,
  AWAKENED_LIGHT,
  COMMON_SOUNDS,
  BURNING,
  HURT,
  LOOSE_ALARMS,
  LOOSE_SOUNDS,
} from './common.ts';

export const awakenedCorn: EnemyCard<StateOf<typeof EnemyKind.Corn>> = {
  clips: {
    walk: play('awakened-corn.walk', 'awakened-corn.rest'),
    warn: toBlow('awakened-corn.shoot'),
    strike: fromBlow('awakened-corn.shoot'),
    loose: play('awakened-corn.loose'),
    gnaw: toBlow('awakened-corn.gnaw'),
  },
  ...AWAKENED,
  birth: { ...AWAKENED.birth, clip: 'awakened-corn.birth' },
  hurt: { ...HURT, clip: 'awakened-corn.hurt' },
  burning: { ...BURNING, show: null, clip: 'awakened-corn.burn' },
  death: { ...AWAKENED_DEATH, clip: 'awakened-corn.die' },
  rings: null,
  alarms: LOOSE_ALARMS,

  light: AWAKENED_LIGHT,

  sounds: { ...COMMON_SOUNDS, warn: 'cornWarn', ...LOOSE_SOUNDS },
  threatens: { warn: Infinity },
};

export const enemyKernel: ShotCard = {
  clip: play('kernel.threat'),
  light: { radius: 20, color: 0xff7050, night: 0.6, halo: 0.5, up: 5 },
  sound: 'cornFire',
  spent: { show: null, clip: 'kernel.threatSpent', sound: 'spent' },
  through: null,
  lands: null,
  tail: null,
};
