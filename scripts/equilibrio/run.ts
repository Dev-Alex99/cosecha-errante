import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { Difficulty, MAX_PLAYERS, ROUTE, STRETCHES, TICK_RATE, type Route } from '../../packages/shared/src/index.ts';
import { StateHash } from '../../packages/shared/src/hash.ts';
import { SCENARIOS, buildWorld, type Scenario } from '../../packages/shared/src/scenarios.ts';
import { botInput } from '../../packages/shared/test/bot.ts';
import type { RunResult } from '../../packages/shared/test/run.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';

export const SHARED = join(import.meta.dirname, '../../packages/shared');

export interface Job {
  index: number;
  strategy: StrategyName;
  players: number;
  seed: number;
}

export interface Settings {
  /** Games for each strategy and number of players. */
  games: number;
  workers: number;
  /** All of them, if there are none here. */
  strategies?: readonly StrategyName[];
  players?: readonly number[];
  /** The copy of packages/shared that plays, with its own bots. */
  shared?: string;
  difficulty?: Difficulty;
  route?: Route;
  /** Levels that the granary and the lookout of the village already have when each game starts. */
  granary?: number;
  /** The games end after that many: what is measured of the first one costs a fourth of a whole journey. */
  stretches?: number;
  lookout?: number;
  workshop?: number;
  /** Other games of the same: a set of numbers chosen among many has also been lucky with its own. */
  seed?: number;
  /** The first of those games: with this and `games`, they can be played in several goes. */
  from?: number;
  /** Whether other numbers play all of their games again, also those of the teams that they do not touch. */
  exact?: boolean;
  /** False leaves the bots standing still, for the test that proves the bands can fail. */
  act?: boolean;
}

/** The games of one strategy with one number of players. */
export interface Team {
  strategy: StrategyName;
  players: number;
  games: RunResult[];
  /** Some of those games have not been played with these numbers: see `playTouched`. */
  copied?: true;
}

type StrategiesModule = typeof import('../../packages/shared/test/strategies.ts');

/** The strategies of a copy of packages/shared. */
export const loadStrategies = async (shared = SHARED): Promise<StrategiesModule> =>
  (await import(pathToFileURL(join(shared, 'test/strategies.ts')).href)) as StrategiesModule;

/** Of each game of a team, by its place among them. `other` gives other games: see `Settings.seed`. */
export const seedOf = (game: number, other = 0): number => (game + other * 10_000) * 7919 + 1;

/** Those that play with these settings, before they do. Always in the same order. */
export async function teamsOf({
  shared,
  strategies,
  players = Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1),
}: Pick<Settings, 'shared' | 'strategies' | 'players'>): Promise<Team[]> {
  const { STRATEGIES, suits } = await loadStrategies(shared);
  return (strategies ?? (Object.keys(STRATEGIES) as StrategyName[])).flatMap((strategy) =>
    players.filter((n) => suits(STRATEGIES[strategy], n)).map((n): Team => ({ strategy, players: n, games: [] })),
  );
}

/**
 * What came of each game, by its place among those of all the teams: the same whatever the number of workers. Only of
 * those that are `mine`, by the place of the game and of its team.
 */
export async function playGames(
  {
    games,
    workers,
    act = true,
    shared = SHARED,
    difficulty = Difficulty.Normal,
    route = ROUTE,
    granary = 0,
    stretches = STRETCHES,
    lookout = 0,
    workshop = 0,
    seed = 0,
    from = 0,
    ...only
  }: Settings,
  mine: (game: number, team: number) => boolean = () => true,
): Promise<Map<number, RunResult>> {
  const teams = await teamsOf({ shared, ...only });
  const jobs = Array.from({ length: games }, (_, game) =>
    teams.flatMap((team, i): Job[] =>
      mine(game, i)
        ? [
            {
              index: game * teams.length + i,
              strategy: team.strategy,
              players: team.players,
              seed: seedOf(from + game, seed),
            },
          ]
        : [],
    ),
  ).flat();
  const results = new Map<number, RunResult>();
  // Some games take ten times longer than others, so each worker asks for the next one when it ends.
  const pending = jobs.values();
  await Promise.all(
    Array.from({ length: Math.min(workers, jobs.length) }, async () => {
      const worker = new Worker(new URL('worker.ts', import.meta.url), {
        workerData: { act, shared, difficulty, route, granary, stretches, lookout, workshop },
      });
      const next = (): void => worker.postMessage(pending.next().value ?? null);
      worker.on('message', ({ index, result }: { index: number; result: RunResult }) => {
        results.set(index, result);
        next();
      });
      next();
      await once(worker, 'exit');
    }),
  );
  return results;
}

/** Gives each team its games, in the order of their seeds. */
export const deal = (teams: readonly Team[], results: ReadonlyMap<number, RunResult>): Team[] =>
  teams.map((team, i) => ({
    ...team,
    games: Array.from({ length: results.size / teams.length }, (_, game) => results.get(game * teams.length + i)!),
  }));

/** The opposite of `deal`. */
export const gather = (teams: readonly Team[]): Map<number, RunResult> =>
  new Map(teams.flatMap(({ games }, i) => games.map((game, n) => [n * teams.length + i, game] as const)));

/** Games of each team that say whether other numbers touch it. If none of them changes, 7% of the rest may still do. */
export const SAMPLE = 40;

/** Which ones. Neither the first ones nor one in so many, because what the seed draws could go at that same pace. */
export function sampleOf(games: number): ReadonlySet<number> {
  const order = (game: number): string => createHash('sha256').update(String(game)).digest('hex');
  return new Set(
    Array.from({ length: games }, (_, game) => ({ game, place: order(game) }))
      .toSorted((a, b) => (a.place < b.place ? -1 : 1))
      .slice(0, SAMPLE)
      .map(({ game }) => game),
  );
}

/** The strategies that do not play as in `base`, and all those that have something played. */
function look(
  teams: readonly Team[],
  base: ReadonlyMap<number, RunResult>,
  played: ReadonlyMap<number, RunResult>,
): { seen: Set<StrategyName>; touched: Set<StrategyName> } {
  const seen = new Set<StrategyName>(),
    touched = new Set<StrategyName>();
  for (const [index, { hash }] of played) {
    const { strategy } = teams[index % teams.length];
    seen.add(strategy);
    if (hash !== base.get(index)?.hash) touched.add(strategy);
  }
  return { seen, touched };
}

/**
 * The games of `base` again, with other numbers. Many strategies never use what has changed, and all of their games are the
 * same ones: the sample goes first, and of those in which it changes nothing, with any number of players, no more is played.
 */
export async function playTouched(
  settings: Settings,
  base: ReadonlyMap<number, RunResult>,
  mine: (game: number, team: number) => boolean = () => true,
): Promise<Map<number, RunResult>> {
  if (settings.exact || settings.games <= SAMPLE) return playGames(settings, mine);
  const teams = await teamsOf(settings),
    sample = sampleOf(settings.games);
  const first = await playGames(settings, (game, team) => sample.has(game) && mine(game, team));
  const { seen, touched } = look(teams, base, first);
  const rest = await playGames(settings, (game, team) => {
    const { strategy } = teams[team];
    // A small part may have none of its sample: then it cannot tell.
    return !sample.has(game) && mine(game, team) && (touched.has(strategy) || !seen.has(strategy));
  });
  return new Map([...first, ...rest]);
}

/**
 * All the games of each team, with what `playTouched` has left. What was not played comes from `base`, and the team says so.
 * When another machine has seen a change in that strategy, it is played now.
 */
export async function fillIn(
  settings: Settings,
  base: ReadonlyMap<number, RunResult>,
  played: ReadonlyMap<number, RunResult>,
): Promise<Team[]> {
  const teams = await teamsOf(settings);
  const { touched } = look(teams, base, played);
  const late = await playGames(
    settings,
    (game, team) => touched.has(teams[team].strategy) && !played.has(game * teams.length + team),
  );
  const own = new Map([...played, ...late]);
  return deal(teams, new Map([...base, ...own])).map((team, i) =>
    team.games.every((_, game) => own.has(game * teams.length + i)) ? team : { ...team, copied: true },
  );
}

export const playAll = async (settings: Settings): Promise<Team[]> =>
  deal(await teamsOf(settings), await playGames(settings));

/** Whoever plays all the games of some settings: `playAll`, or another way of sharing them out. */
export type Play = typeof playAll;

const SCENARIO_SECONDS = 10;

/** Bots seldom let a pumpkin wake up or fight 48 enemies at once: the scenarios cover what whole games miss. */
function scenarioHash(scenario: Scenario): string {
  const w = buildWorld(scenario);
  const hash = new StateHash();
  for (let seq = 1; seq <= SCENARIO_SECONDS * TICK_RATE; seq++) {
    for (const p of w.players.values()) w.applyInput(p.id, botInput(w, p, seq, 22));
    w.step();
    hash.add(w);
    w.events.length = 0;
  }
  return hash.toString();
}

/** The same only if every game is, bit by bit. */
export const hashGames = (teams: readonly Team[]): string =>
  teams.flatMap(({ games }) => games.map(({ hash }) => hash)).join();

/** One fingerprint for every game and every scenario. */
export function hashAll(teams: readonly Team[]): string {
  const games = teams.flatMap((team) => team.games.map((game) => game.hash));
  const scenarios = Object.values(SCENARIOS).map(scenarioHash);
  return createHash('sha256')
    .update([...games, ...scenarios].join())
    .digest('hex')
    .slice(0, 12);
}
