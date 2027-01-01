import type { RunResult } from '../../packages/shared/test/run.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Team } from './run.ts';

/** A whole game that nobody has played, for the tests that only read results. */
export const GAME: RunResult = {
  won: true,
  seconds: 50,
  day: 1,
  beastHp: 50,
  kills: 50,
  damage: { sling: 0, crops: [0, 0, 0], plants: 0 },
  harvested: { ripe: 0, restless: 0, ground: 0 },
  plants: { ripe: 0, restless: 0 },
  meals: 0,
  suffered: 0,
  tale: { days: [], ran: 0, healed: 0, players: [] },
  shot: [0, 0, 0],
  lost: 0,
  fed: [0, 0, 0],
  haste: 0,
  healed: 0,
  spare: 0,
  hunt: null,
  last: null,
  back: null,
  ember: null,
  hunger: null,
  hungry: 0,
  half: 0,
  wounds: 0,
  down: 0,
  downs: 50,
  bites: 0,
  alone: 0,
  awakened: 50,
  sap: 0,
  upgrades: 0,
  took: {},
  crowd: 0,
  nests: 0,
  idle: 0,
  idleAtNight: 0,
  finale: null,
  together: 0,
  days: [1, 0, 0],
  stretches: [],
  idleAtStop: 0,
  granary: 0,
  maxBytes: 0,
  hash: '',
  onion: { byHand: 0, byBeast: 0, faced: 0, cried: 0, longest: 0 },
  turnip: { decoys: 0, stood: 0, called: 0, pricked: 0, bristled: 0 },
};

/** Teams that win as many games out of a hundred as given, in order, for each number of players. */
export const teamsWinning = (wins: Partial<Record<StrategyName, number[]>>): Team[] =>
  Object.entries(wins).flatMap(([strategy, percentages]) =>
    percentages.map((won, i) => ({
      strategy: strategy as StrategyName,
      players: i + 1,
      games: Array.from({ length: 100 }, (_, game) => ({ ...GAME, won: game < won })),
    })),
  );
