import type { BiomeId, BoonId, GameCommand, RunState } from '@ce/shared';
import { councilOf, crossroadsOf, type Council, type Crossroads } from './council.ts';
import type { OfferedId } from './entities/gifts.ts';
import { standingOf, type Standing } from './upgrades.ts';

/** For this player, with the sap of all, for the shell of all, or where all of them go. */
export type Choice = { upgrade: OfferedId } | { boon: BoonId } | { road: BiomeId };

/** As the server is told. */
export function orderOf(taken: Choice): GameCommand {
  if ('boon' in taken) return { t: 'boon', ...taken };
  return 'road' in taken ? { t: 'road', ...taken } : { t: 'upgrade', ...taken };
}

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
