import { NO_OWNER } from '../../entities.ts';
import type { NestDef } from '../defs.ts';
import { enter } from './moves.ts';

export const nest: NestDef<'shut' | 'open'> = {
  family: 'nest',
  name: 'Nido',
  states: { shut: {}, open: { untouchable: true } },
  /** One flame breaks it, once it has burnt, and so does one bomb. Stones bounce off, and corn too without `hardGrain`. */
  hp: 27,
  armour: 11,
  speed: 0,
  radius: 10,
  damage: 0,
  flies: false,
  rooted: true,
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
