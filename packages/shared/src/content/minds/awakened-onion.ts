import { Ev, NO_OWNER, type Projectile } from '../../entities.ts';
import type { World } from '../../world.ts';
import type { Mind } from '../defs.ts';
import { SOB, isInSob } from '../enemies/awakened-onion.ts';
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

/** What it has cried, while it stays there. */
export function soak(w: World, s: Projectile): void {
  if (s.life % SOB.every !== 0) return;
  for (const p of w.players.values()) if (isInSob(s, p.mover)) w.hurtPlayer(p, s.damage);
  for (const e of w.targets()) {
    const { family } = w.defOf(e);
    if ((family === 'parasite' || family === 'boss') && isInSob(s, e)) w.trample(e, SOB.soaks, 0, 0, 0);
  }
}
