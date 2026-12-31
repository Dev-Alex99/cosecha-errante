import type { BiomeId, BoonId, RunState } from '@ce/shared';
import { councilOf, crossroadsOf, type Council, type Crossroads } from './council.ts';
import type { OfferedId } from './entities/gifts.ts';
import { standingOf, type Standing } from './upgrades.ts';

/** For this player, with the sap of all, for the shell of all, or where all of them go. */
export type Choice = { upgrade: OfferedId } | { boon: BoonId } | { road: BiomeId };

/** What waits for this player and for the team. */
export interface Waiting {
  standing: Standing;
  council: Council | null;
  crossroads: Crossroads | null;
}

/** As the corner tells it. Once the game is over nothing is chosen, though the server had not closed it. */
export function waitingFor(run: RunState, me: number, asked: OfferedId | null, playing: boolean): Waiting {
  const standing = standingOf(run, me, asked);
  return playing
    ? { standing, council: councilOf(run, me), crossroads: crossroadsOf(run, me) }
    : { standing: { ...standing, waiting: 0, offer: [] }, council: null, crossroads: null };
}
