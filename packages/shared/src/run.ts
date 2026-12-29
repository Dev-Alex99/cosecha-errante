import type { Difficulty } from './config.ts';
import type { UpgradeId } from './content/index.ts';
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
  players: { id: number; upgrades: UpgradeId[] }[];
}

export function runState(w: World, leader: number): RunState {
  return {
    difficulty: w.difficulty,
    leader,
    players: Array.from(w.players.values(), ({ id, upgrades }) => ({ id, upgrades })),
  };
}
