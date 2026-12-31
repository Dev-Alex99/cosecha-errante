import { DT, sec } from '../../config.ts';
import type { Mind } from '../defs.ts';
import { CHARGE, awakenedChili } from '../enemies/awakened-chili.ts';
import type { Awakened } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { enter, goLoose, moveTo, preyOf, strikeAround, touching } from './moves.ts';

export const awakenedChiliMind: Mind<StateOf<typeof Awakened.Chili>> = {
  think(w, e) {
    const { radius } = awakenedChili;
    if (e.state === 'charge') {
      e.x += e.dx * CHARGE.speed * DT;
      e.y += e.dy * CHARGE.speed * DT;
      strikeAround(w, e, touching(radius, 3), { radius: radius + 6, damage: 4 });
      if (e.age >= CHARGE.ticks) {
        enter(e, 'walk');
        e.cooldown = sec(1.4);
      }
      return;
    }
    if (e.state === 'brace') {
      if (e.age >= CHARGE.warning) enter(e, 'charge');
      return;
    }
    const prey = preyOf(w, e);
    if (goLoose(w, e, prey) || !prey) return;
    const { x, y, d } = prey;
    if (d < CHARGE.from && e.cooldown === 0) {
      e.dx = (x - e.x) / (d || 1);
      e.dy = (y - e.y) / (d || 1);
      enter(e, 'brace');
    } else moveTo(w, e, x, y);
  },
};
