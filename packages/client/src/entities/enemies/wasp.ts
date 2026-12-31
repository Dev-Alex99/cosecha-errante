import type { EnemyKind, StateOf } from '@ce/shared';
import { fromBlow, play, toBlow } from '../../render/clips.ts';
import type { EnemyCard, ShotCard } from '../card.ts';
import { BURNING, COMMON_SOUNDS, HURT, PARASITE, PARASITE_DEATH } from './common.ts';

export const wasp: EnemyCard<StateOf<typeof EnemyKind.Wasp>> = {
  clips: {
    walk: play('wasp.fly'),
    warn: toBlow('wasp.spit'),
    strike: fromBlow('wasp.spit'),
  },
  ...PARASITE,
  birth: { ...PARASITE.birth, clip: 'wasp.birth' },
  hurt: { ...HURT, clip: 'wasp.hurt' },
  burning: { ...BURNING, show: null, clip: 'wasp.burn' },
  death: { ...PARASITE_DEATH, show: null, clip: 'wasp.die' },
  rings: null,
  alarms: null,

  light: null,

  sounds: { ...COMMON_SOUNDS, warn: 'waspWarn' },
  threatens: { warn: Infinity },
};

export const spit: ShotCard = {
  clip: play('spit.fly'),
  light: { radius: 20, color: 0xff7050, night: 0.6, halo: 0.5, up: 5 },
  sound: 'waspSpit',
  spent: { show: null, clip: 'spit.spent', sound: 'spent' },
  through: null,
  lands: null,
  tail: null,
};
