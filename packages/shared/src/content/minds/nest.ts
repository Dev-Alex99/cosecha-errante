import { NO_OWNER } from '../../entities.ts';
import type { NestMind } from '../defs.ts';
import type { Nest } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { DECOY } from '../crops/turnip.ts';
import { lureOf } from './lure.ts';
import { enter } from './moves.ts';

export const nestMind: NestMind<StateOf<typeof Nest.Nest>> = {
  crack(e) {
    enter(e, 'open');
    Object.assign(e, { hp: e.maxHp, burn: 0, cooldown: 0 });
  },
  think(w, e) {
    const lure = e.state === 'shut' ? lureOf(w, e, DECOY.opens) : null;
    if (e.state === 'shut' && (w.night || lure)) {
      // By night nobody broke it, and by day what is inside comes out to bite the turnip.
      e.lastHitBy = w.night ? NO_OWNER : lure!.owner;
      w.killEnemy(e);
    } else if (e.state === 'open' && e.cooldown === 0) w.hatch(e);
  },
};
