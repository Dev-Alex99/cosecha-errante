import { Ev, NO_OWNER } from '../../entities.ts';
import type { Mind } from '../defs.ts';
import { SOB } from '../enemies/awakened-onion.ts';
import { Shot, type Awakened } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { enter, goLoose, moveTo, preyOf, recover, strikeAround } from './moves.ts';

export const awakenedOnionMind: Mind<StateOf<typeof Awakened.Onion>> = {
  think(w, e) {
    if (e.state === 'warn') {
      if (e.age < SOB.warning) return;
      enter(e, 'strike');
      w.emit(Ev.Slam, e.x, e.y, SOB.slam);
      strikeAround(w, e, SOB.radius, { radius: SOB.radius, damage: SOB.tramples });
      const { x, y } = e;
      w.launch({ kind: Shot.Sob, owner: NO_OWNER, x, y, vx: 0, vy: 0, life: SOB.lasts, damage: SOB.damage, hits: 1 });
      e.cooldown = SOB.rests;
      return;
    }
    recover(e);
    const prey = preyOf(w, e);
    if (goLoose(w, e, prey) || !prey) return;
    if (prey.d < SOB.from && e.cooldown === 0) enter(e, 'warn');
    // Whoever stays by it does not have it on top of them.
    else if (prey.d > SOB.from / 2) moveTo(w, e, prey.x, prey.y);
  },
};
