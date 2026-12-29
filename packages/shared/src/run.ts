import type { Difficulty } from './config.ts';
import type { UpgradeId } from './content/index.ts';
import { Phase } from './entities.ts';
import type { World } from './world.ts';

/**
 * What the players must know and changes a few times in a game. GameHost sends it to each one when they come in, when
 * they come back and when it changes, always before the snapshot of that moment. What changes all the time goes in the
 * snapshot.
 */
export interface RunState {
  difficulty: Difficulty;
  /** The player who can change the difficulty while nobody plays. */
  leader: number;
  /** The kills are null until the game ends: nobody sees them before, and they change all the time. */
  players: { id: number; upgrades: UpgradeId[]; kills: number | null }[];
}

export function runState(w: World, leader: number): RunState {
  const ended = w.phase === Phase.Won || w.phase === Phase.Lost;
  return {
    difficulty: w.difficulty,
    leader,
    players: Array.from(w.players.values(), ({ id, upgrades, kills }) => ({
      id,
      upgrades,
      kills: ended ? kills : null,
    })),
  };
}
