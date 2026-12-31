import { BARN, BARN_MOST, barnLeft } from './config.ts';
import { BOONS, type BoonId } from './content/index.ts';

/** What the shell has different for the whole team. What each player has is in stats.ts. */
export interface ShellStats {
  /** Units that fit in the store. */
  barn: number;
  /** Beds besides those that come with the players. */
  beds: number;
  /** Part of its speed that a parasite loses next to a lantern. */
  dazzle: number;
  /** Part of each bite at the heart that does nothing. */
  bark: number;
  /** Plants that get compost each day: the first ones. */
  compost: number;
  /** Plots to each side that the water reaches too, in the same bed. */
  spill: number;
}

const START: Readonly<ShellStats> = { barn: BARN, beds: 0, dazzle: 0, bark: 0, compost: 0, spill: 0 };
const NAMES = Object.keys(START) as (keyof ShellStats)[];

/** It is asked for many times in every tick, and a list never changes: whoever chooses one makes a new list. */
const known = new WeakMap<readonly BoonId[], Readonly<ShellStats>>();

/**
 * The only place that knows what the shell can do, and how big the store is. The server and the client ask it the same.
 * `iced`: what the store has under the ice, which still takes room.
 */
export function computeShell(boons: readonly BoonId[], iced?: readonly number[]): Readonly<ShellStats> {
  if (iced) {
    const shell = computeShell(boons);
    return { ...shell, barn: barnLeft(shell.barn, iced) };
  }
  const before = known.get(boons);
  if (before) return before;
  const shell = { ...START };
  boons.forEach((id, i) => {
    // Whatever comes after the last level does nothing.
    const adds = BOONS[id].levels[boons.slice(0, i).filter((before) => before === id).length] ?? {};
    for (const name of NAMES) shell[name] += adds[name] ?? 0;
  });
  // The end is for what the team adds: a store that is bigger from the start stays as it is.
  shell.barn = Math.max(BARN, Math.min(BARN_MOST, shell.barn));
  known.set(boons, shell);
  return shell;
}
