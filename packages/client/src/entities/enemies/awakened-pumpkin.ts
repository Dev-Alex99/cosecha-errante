import { SLAM_RADIUS, type EnemyKind, type StateOf } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, EnemyCard } from '../card.ts';
import {
  AWAKENED,
  AWAKENED_DEATH,
  AWAKENED_LIGHT,
  BURNING,
  COMMON_SOUNDS,
  HURT,
  LOOSE_ALARMS,
  LOOSE_SOUNDS,
} from './common.ts';

export const awakenedPumpkin: EnemyCard<StateOf<typeof EnemyKind.Pumpkin>> = {
  clips: {
    walk: play('awakened-pumpkin.walk', 'awakened-pumpkin.rest'),
    raise: toBlow('awakened-pumpkin.raise'),
    slam: fromBlow('awakened-pumpkin.raise'),
    loose: play('awakened-pumpkin.loose'),
    gnaw: toBlow('awakened-pumpkin.gnaw'),
  },
  ...AWAKENED,
  birth: { ...AWAKENED.birth, clip: 'awakened-pumpkin.birth' },
  hurt: { ...HURT, clip: 'awakened-pumpkin.hurt' },
  burning: { ...BURNING, show: null, clip: 'awakened-pumpkin.burn' },
  death: { ...AWAKENED_DEATH, show: null, clip: 'awakened-pumpkin.die' },
  rings: { raise: SLAM_RADIUS },
  alarms: LOOSE_ALARMS,

  light: AWAKENED_LIGHT,

  sounds: {
    walk: COMMON_SOUNDS.walk,
    raise: 'pumpkinWarn',
    // Its event already sounds.
    slam: 'silent',
    ...LOOSE_SOUNDS,
  },
  threatens: { raise: Infinity },
};

const SLAM_FLASH: Flash = { radius: 90, color: 0xffdc96, night: 1, halo: 0, up: 0, seconds: 0.35 };

export const slam: Act = {
  show(fx, x, y) {
    fx.jolt(6);
    fx.flash(x, y, SLAM_FLASH);
  },
  clip: 'quake.slam',
  sound: 'slam',
};
