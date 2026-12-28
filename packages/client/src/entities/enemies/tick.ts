import { DISTRACTED, type EnemyKind, type StateOf } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { EnemyCard } from '../card.ts';
import { BURNING, COMMON_SOUNDS, HURT, PARASITE, PARASITE_DEATH } from './common.ts';

export const tick: EnemyCard<StateOf<typeof EnemyKind.Tick>> = {
  clips: {
    walk: play('tick.walk', 'tick.rest'),
    warn: toBlow('tick.bite'),
    strike: fromBlow('tick.bite'),
  },
  ...PARASITE,
  birth: { ...PARASITE.birth, clip: 'tick.birth' },
  hurt: { ...HURT, clip: 'tick.hurt' },
  burning: { ...BURNING, show: null, clip: 'tick.burn' },
  death: { ...PARASITE_DEATH, show: null, clip: 'tick.die' },
  rings: null,
  alarms: null,

  light: null,

  sounds: { ...COMMON_SOUNDS, warn: 'tickWarn', strike: 'tickBite' },
  threatens: { warn: DISTRACTED },
};
