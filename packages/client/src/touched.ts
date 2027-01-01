import { SHOTS, canBeHit, goesOn, hitReach, reaches, stepFlight, type EnemyView, type Snapshot } from '@ce/shared';
import type { Ghost } from './render/moment.ts';

/** Less than this of a flight is nothing: what is left after adding up its parts. */
const ALMOST = 1e-6;

/** The enemy that a shot of this player has just reached, if there is one. */
export function touched({ x, y, vx, struck }: Ghost, { enemies }: Snapshot): EnemyView | undefined {
  for (const e of enemies.values()) {
    // Almost all of them are out of reach to a side, and asking with numbers worked out here leaves garbage each time.
    if (Math.abs(e.x - x) >= hitReach(e.kind)) continue;
    if (e.id !== struck && canBeHit(e) && reaches(e.kind, e.x - x, e.y - y, vx)) return e;
  }
  return undefined;
}

/** The shots of this player a tick later, without those that have ended. */
export const flown = (ghosts: readonly Ghost[], s: Snapshot): Ghost[] =>
  ghosts.filter((g) => {
    stepFlight(g, g.pace);
    if (g.life <= ALMOST) return false;
    const e = SHOTS[g.kind].lands ? undefined : touched(g, s);
    return !e || goesOn(g, e);
  });
