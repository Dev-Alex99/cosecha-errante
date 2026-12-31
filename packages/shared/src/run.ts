import type { Difficulty } from './config.ts';
import type { BiomeId, BoonId, UpgradeId } from './content/index.ts';
import { isOver } from './journey.ts';
import type { Seeds } from './seeds.ts';
import { biomeAhead, landsNow, roadsOf } from './systems/stretches.ts';
import type { Tale } from './tale.ts';
import type { Village } from './village.ts';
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
  /** Those of the whole journey, one for each part of it. While the team chooses, as it would be with what they say now. */
  lands: readonly BiomeId[];
  /** Where the team can choose to go from the village. Nothing when there is nothing to choose. */
  roads: readonly BiomeId[];
  /** Where it goes from here, so that it is there when the beast arrives: null in the last stretch. */
  ahead: BiomeId | null;
  /** The crops that the beast carries, by the key that takes each one. */
  seeds: Seeds;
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
  /** It has not started, and a journey of another day waits at the village. */
  resumes: boolean;
  /** What the group has rebuilt, in this journey and in those before. */
  village: Village;
  /** What there is to tell of the journey. Null until it ends. */
  tale: Tale | null;
  /**
   * What each one has taken, and what they can take now. The kills are null until the game ends: nobody sees them
   * before, and they change all the time. What whoever is absent asked for does not count until they are back: nor that they
   * were `ready` for the beast to go on.
   */
  players: {
    id: number;
    upgrades: readonly UpgradeId[];
    offer: UpgradeId[];
    vote: BoonId | null;
    road: BiomeId | null;
    ready: boolean;
    kills: number | null;
  }[];
}

export function runState(w: World, leader: number): RunState {
  const ended = isOver(w);
  return {
    difficulty: w.difficulty,
    stretch: w.stretch,
    since: w.since,
    biome: w.biome,
    lands: landsNow(w),
    roads: roadsOf(w),
    ahead: biomeAhead(w),
    seeds: w.seeds,
    leader,
    sap: w.sap,
    iced: w.iced,
    dimmed: w.dimmed,
    boons: w.boons,
    choice: w.choice,
    luck: w.luck,
    resumes: w.isResumed(),
    village: w.village,
    tale: ended ? w.tale() : null,
    players: Array.from(w.players.values(), ({ id, upgrades, offer, vote, road, ready, absent, kills }) => ({
      id,
      upgrades,
      offer,
      vote: absent ? null : vote,
      road: absent ? null : road,
      ready: ready && !absent,
      kills: ended ? kills : null,
    })),
  };
}
