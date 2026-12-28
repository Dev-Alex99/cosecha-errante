import type { EnemyKind, StateOf } from '@ce/shared';
import { play, toBlow } from '../../render/clips.ts';
import type { EnemyCard } from '../card.ts';
import { AWAKENED, AWAKENED_DEATH, BURNING, COMMON_SOUNDS, HURT, LOOSE_ALARMS, LOOSE_SOUNDS } from './common.ts';

export const awakenedChili: EnemyCard<StateOf<typeof EnemyKind.Chili>> = {
  clips: {
    walk: play('awakened-chili.walk', 'awakened-chili.rest'),
    brace: toBlow('awakened-chili.brace'),
    charge: play('awakened-chili.charge'),
    loose: play('awakened-chili.loose'),
    gnaw: toBlow('awakened-chili.gnaw'),
  },
  ...AWAKENED,
  birth: { ...AWAKENED.birth, clip: 'awakened-chili.birth' },
  hurt: { ...HURT, clip: 'awakened-chili.hurt' },
  burning: { ...BURNING, show: null, clip: 'awakened-chili.burn' },
  death: { ...AWAKENED_DEATH, show: null, clip: 'awakened-chili.die' },
  rings: null,
  alarms: LOOSE_ALARMS,

  light: { radius: 52, color: 0xff4028, night: 0.5, halo: 0, up: 6 },

  sounds: {
    walk: COMMON_SOUNDS.walk,
    brace: 'chiliWarn',
    charge: 'chiliCharge',
    ...LOOSE_SOUNDS,
  },
  threatens: { brace: Infinity },
};
