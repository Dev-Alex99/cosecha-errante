import type { UpgradeId } from './content/index.ts';
import type { World } from './world.ts';

/**
 * What the players must know and changes a few times in a game. GameHost sends it to each one when they come in, when
 * they come back and when it changes, always before the snapshot of that moment. What changes all the time goes in the
 * snapshot.
 */
export interface RunState {
  players: { id: number; upgrades: UpgradeId[] }[];
}

export function runState(w: World): RunState {
  return { players: Array.from(w.players.values(), ({ id, upgrades }) => ({ id, upgrades })) };
}
