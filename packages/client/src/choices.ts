import type { BoonId, RunState } from '@ce/shared';
import { councilOf, type Council } from './council.ts';
import type { OfferedId } from './entities/gifts.ts';
import { standingOf, type Standing } from './upgrades.ts';

/** For this player, with the sap of all, or for the shell of all. */
export type Choice = { upgrade: OfferedId } | { boon: BoonId };

/** What waits for this player and for the team. */
export interface Waiting {
  standing: Standing;
  council: Council | null;
}

/** As the corner tells it. Once the game is over nothing is chosen, though the server had not closed it. */
export function waitingFor(run: RunState, me: number, asked: OfferedId | null, playing: boolean): Waiting {
  const standing = standingOf(run, me, asked);
  return playing
    ? { standing, council: councilOf(run, me) }
    : { standing: { ...standing, waiting: 0, offer: [] }, council: null };
}
