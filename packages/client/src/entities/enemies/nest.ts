import type { EnemyKind, StateOf } from '@ce/shared';
import { play } from '../../render/clips.ts';
import type { Act, EnemyCard } from '../card.ts';
import { BURNING, HURT } from './common.ts';

/** A stone or a pellet does nothing to it, and has to look and sound like that. */
const struck: Act = {
  show(fx, x, y, damage) {
    if (damage > 0) fx.number(x, y, damage);
  },
  clip: (damage) => (damage > 0 ? 'blow.parasite' : 'nest.ping'),
  sound: (damage) => (damage > 0 ? 'hitPlant' : 'bounce'),
};

export const nest: EnemyCard<StateOf<typeof EnemyKind.Nest>> = {
  clips: { shut: play('nest.shut'), open: play('nest.open') },
  // Dawn already sounds, and so does the player who comes later and brings one.
  birth: { clip: 'nest.birth', sound: 'silent' },
  struck,
  hurt: { ...HURT, clip: 'nest.hurt' },
  burning: { ...BURNING, show: null, clip: 'nest.burn' },
  death: {
    show(fx, x, y) {
      fx.jolt(3);
      fx.add('ring', x, y, { from: 0.1, to: 0.6, life: 0.3, tint: 0xffa060 });
    },
    clip: 'nest.burst',
    sound: 'nestBreak',
  },
  rings: null,
  alarms: null,

  light: null,

  // Its death says that it has opened.
  sounds: { shut: 'silent', open: 'silent' },
  threatens: {},
};
