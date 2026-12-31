import { PLOTS, Phase, isVigil, type Snapshot } from '@ce/shared';
import { change, type Change } from './changes.ts';
import type { Act } from './entities/card.ts';
import { lagTicks, vigil } from './entities/vigil.ts';

const isAway = ({ leg, players }: Snapshot, me: number): boolean =>
  isVigil(
    leg,
    players.filter(({ id }) => id === me),
  );

/** While nobody is at home nothing wakes up, and whoever goes to the village for the first time does not know. */
export class Leaving {
  private said = false;

  /** `me` has gone from `a` to `b`, which came right after it. The last one to leave is told, once in each visit. */
  from(a: Snapshot, b: Snapshot, me: number): Change[] {
    if (b.leg !== a.leg) this.said = false;
    if (b.phase !== Phase.Playing || b.leg !== a.leg) return [];
    const now = isVigil(b.leg, b.players);
    if (now === isVigil(a.leg, a.players)) return [];
    if (!now) return of(a, vigil.stretches, vigil.stretchesToo, lagTicks);
    // Whoever was already there has left nothing now.
    if (this.said || isAway(a, me) || !isAway(b, me)) return [];
    const calls = of(b, vigil.calls, vigil.callsToo);
    if (calls.length === 0) return [];
    this.said = true;
    return [{ ...change(vigil.said), news: [leftText(calls.length), 4] }, ...calls];
  }
}

/** What each plant that waits does: the first one is heard, and `lag` says how many ticks later each one does it. */
function of({ plots }: Snapshot, first: Act, rest: Act, lag: (plot: number) => number = () => 0): Change[] {
  return [...plots.keys()]
    .filter((i) => plots[i].waits)
    .toSorted((i, j) => lag(i) - lag(j))
    .map((i, nth) => ({ act: { ...(nth === 0 ? first : rest), after: lag(i) }, ...PLOTS[i], a: plots[i].crop }));
}

/** That they wait, and that it is only until somebody comes back. */
export const leftText = (ripe: number): string =>
  `La bestia vela ${ripe === 1 ? 'la planta madura' : `las ${ripe} plantas maduras`}: al volver, habrá que darse prisa`;
