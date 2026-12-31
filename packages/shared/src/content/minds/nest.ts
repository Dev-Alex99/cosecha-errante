import { NO_OWNER } from '../../entities.ts';
import type { NestMind } from '../defs.ts';
import type { Nest } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { enter } from './moves.ts';

export const nestMind: NestMind<StateOf<typeof Nest.Nest>> = {
  crack(e) {
    enter(e, 'open');
    Object.assign(e, { hp: e.maxHp, burn: 0, cooldown: 0 });
  },
  think(w, e) {
    if (e.state === 'shut' && w.night) {
      // Nobody broke it.
      e.lastHitBy = NO_OWNER;
      w.killEnemy(e);
    } else if (e.state === 'open' && e.cooldown === 0) w.hatch(e);
  },
};
