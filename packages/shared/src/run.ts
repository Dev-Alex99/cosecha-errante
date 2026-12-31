import type { Difficulty } from './config.ts';
import type { BiomeId, BoonId, UpgradeId } from './content/index.ts';
import { Phase } from './entities.ts';
import { biomeOn } from './systems/biomes.ts';
import { isLastStretch } from './systems/stretches.ts';
import type { World } from './world.ts';

/**
 * What the players must know and changes a few times in a game. GameHost sends it to each one when they come in, when
 * they come back and when it changes, always before the snapshot of that moment. What changes all the time goes in the
 * snapshot.
 */
export interface RunState {
  difficulty: Difficulty;
  /** Which part of the journey this is, from 0, and the day on which it started. */
  stretch: number;
  since: number;
  /** Where the beast walks in it: its rule is another one in each place. */
  biome: BiomeId;
  /** The one beyond the next pass, so that it is there when the beast crosses it. Null in the last stretch. */
  ahead: BiomeId | null;
  /** The player who can change the difficulty while nobody plays. */
  leader: number;
  /** Collected by the team: `SAP` says what each amount opens. */
  sap: number;
  /** What the White Hunger keeps under the ice: units of each crop in the store, and lanterns. */
  iced: readonly number[];
  dimmed: readonly number[];
  /** What the team has for the shell, in the order it was chosen, and what it can choose now. */
  boons: readonly BoonId[];
  choice: BoonId[];
  /** Whether chance decided the last one. */
  luck: boolean;
  /**
   * What each one has taken, and what they can take now. The kills are null until the game ends: nobody sees them
   * before, and they change all the time. So is what whoever is absent asked for: it does not count until they are back.
   */
  players: {
    id: number;
    upgrades: readonly UpgradeId[];
    offer: UpgradeId[];
    vote: BoonId | null;
    kills: number | null;
  }[];
}

export function runState(w: World, leader: number): RunState {
  const ended = w.phase === Phase.Won || w.phase === Phase.Lost;
  return {
    difficulty: w.difficulty,
    stretch: w.stretch,
    since: w.since,
    biome: w.biome,
    ahead: isLastStretch(w) ? null : biomeOn(w.route, w.seed, w.stretch + 1),
    leader,
    sap: w.sap,
    iced: w.iced,
    dimmed: w.dimmed,
    boons: w.boons,
    choice: w.choice,
    luck: w.luck,
    players: Array.from(w.players.values(), ({ id, upgrades, offer, vote, absent, kills }) => ({
      id,
      upgrades,
      offer,
      vote: absent ? null : vote,
      kills: ended ? kills : null,
    })),
  };
}
