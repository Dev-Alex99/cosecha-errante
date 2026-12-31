import { DAY_TICKS, type World } from '../src/index.ts';

/** The day of the village ends in the next tick. The game was already over, or that is where the beast is. */
export function endStop(w: World): void {
  w.clock = DAY_TICKS - 1;
}
