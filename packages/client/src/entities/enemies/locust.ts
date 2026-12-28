import type { EnemyKind, StateOf } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { EnemyCard } from '../card.ts';
import { BURNING, COMMON_SOUNDS, HURT, PARASITE, PARASITE_DEATH } from './common.ts';

export const locust: EnemyCard<StateOf<typeof EnemyKind.Locust>> = {
  clips: {
    walk: play('locust.walk', 'locust.rest'),
    warn: toBlow('locust.bite'),
    strike: fromBlow('locust.bite'),
    eat: play('locust.eat'),
  },
  ...PARASITE,
  birth: { ...PARASITE.birth, clip: 'locust.birth' },
  hurt: { ...HURT, clip: 'locust.hurt' },
  burning: { ...BURNING, show: null, clip: 'locust.burn' },
  death: { ...PARASITE_DEATH, show: null, clip: 'locust.die' },
  rings: null,
  alarms: null,

  light: null,

  // Only against the heart, once there is nothing left to eat.
  sounds: { ...COMMON_SOUNDS, warn: 'locustWarn', eat: 'locustEat' },
  threatens: {},
};
