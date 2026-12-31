import { EnemyKind, type StateOf } from '@ce/shared';
import { play, toBlow } from '../../render/clips.ts';
import type { LateCards, EnemyCard, ShotCard } from '../card.ts';
import { nest } from './nest.ts';
import { PAPER, ROSE } from './queen.ts';

// Whatever a player does to it is as with any other nest.
const { struck, hurt, burning, rings, alarms, threatens } = nest;

/** A nest that the Queen has laid. Its clip lasts as much as it takes to open, and beats faster each time. */
const brood: EnemyCard<StateOf<typeof EnemyKind.Brood>> = {
  struck,
  hurt,
  burning,
  rings,
  alarms,
  threatens,
  clips: { laid: play('brood.laid'), open: play('brood.open') },
  // She is already heard laying it.
  birth: { clip: 'brood.birth', sound: 'silent' },
  death: {
    show(fx, x, y) {
      fx.jolt(3);
      fx.puff(x, y - 8, PAPER, 10, 90, 120);
      fx.puff(x, y - 8, ROSE, 6, 60, -30);
    },
    clip: 'brood.burst',
    sound: 'nestBreak',
  },
  goesOn: { laid: (fx, x, y) => fx.puff(x, y - 10, ROSE, 1, 26, -40) },
  light: { radius: 46, color: 0xff9ac8, night: 0.8, halo: 0.14, up: 10 },
  sounds: { laid: 'broodBeats', open: 'nestBreak' },
};

export const THE_BROOD: LateCards = { enemies: { [EnemyKind.Brood]: brood } };

/** Where the charge of the Queen will end. What there is in between is drawn by `render/lane.ts`. */
export const rush: ShotCard = {
  clip: toBlow('rush.mark'),
  flat: true,
  light: null,
  // She already calls.
  sound: 'silent',
  spent: { show: null, clip: null, sound: 'silent' },
  through: null,
  lands: null,
  tail: null,
};
