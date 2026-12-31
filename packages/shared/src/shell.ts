import { BARN, BARN_MOST, roomIn } from './config.ts';
import { BOONS, BUILDINGS, type BoonId, type BuildingId } from './content/index.ts';
import { RUINS, type Village } from './village.ts';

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
  /** Whether the team says where to go from the village, when there is more than one land left. */
  roads: number;
  /** Of the workshop: up to which level its upgrades are among those that the sap offers. */
  crafts: number;
}

const START: Readonly<ShellStats> = {
  barn: BARN,
  beds: 0,
  dazzle: 0,
  bark: 0,
  compost: 0,
  spill: 0,
  roads: 0,
  crafts: 0,
};
const NAMES = Object.keys(START) as (keyof ShellStats)[];

/** It is asked for many times in every tick, and neither a list nor a village changes: whoever adds something makes a new one. */
const known = new WeakMap<readonly BoonId[], { village: Village; shell: Readonly<ShellStats> }>();

/**
 * The only place that knows what the shell can do, and how big the store is. The server and the client ask it the same.
 * `iced`: what the store has under the ice, which still takes room.
 */
export function computeShell(
  boons: readonly BoonId[],
  village = RUINS,
  iced?: readonly number[],
): Readonly<ShellStats> {
  if (iced) {
    const shell = computeShell(boons, village);
    return { ...shell, barn: roomIn(iced, shell.barn) };
  }
  const before = known.get(boons);
  if (before?.village === village) return before.shell;
  const shell = { ...START };
  for (const [id, works] of Object.entries(village.works))
    for (const { adds } of BUILDINGS[Number(id) as BuildingId].levels.slice(0, works.level))
      for (const name of NAMES) shell[name] += adds[name] ?? 0;
  boons.forEach((id, i) => {
    // Whatever comes after the last level does nothing.
    const adds = BOONS[id].levels[boons.slice(0, i).filter((before) => before === id).length] ?? {};
    for (const name of NAMES) shell[name] += adds[name] ?? 0;
  });
  // The end is for what the team adds: a store that is bigger from the start stays as it is.
  shell.barn = Math.max(BARN, Math.min(BARN_MOST, shell.barn));
  known.set(boons, { village, shell });
  return shell;
}
