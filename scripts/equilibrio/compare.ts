import { STRETCHES } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Band, Bands, Judged } from './bands.ts';
import { METRIC_NAMES, metricDef, type Metric } from './metrics.ts';
import type { Team } from './run.ts';
import { difference, estimate, isReal, type Estimate } from './stats.ts';

export const measureTeam = ({ games }: Team, metric: Metric, z?: number): Estimate => {
  const { read, percentage } = metricDef(metric);
  return estimate(
    games.map(read).filter((value) => value !== null),
    percentage,
    z,
  );
};

export interface Row extends Estimate {
  strategy: Judged;
  players: number;
  metric: Metric;
  band: Band;
  ok: boolean;
}

/**
 * The rows that mean something in games of that many stretches. What nothing judges is of the whole journey, and the bands
 * are of the first stretch: whoever goes on lasts longer, shoots more and so on, and only `etapa1` stays the same.
 */
export const ofStretches = (rows: readonly Row[], stretches: number): Row[] =>
  rows.filter(({ band, metric }) => (band === null ? stretches === STRETCHES : stretches === 1 || metric === 'etapa1'));

/**
 * The bots that have bands against them. A result fails when its whole margin is outside the band, that is, when chance
 * does not explain it. So the same bands serve a few games, which only catch large changes, and many.
 */
export function judge(teams: readonly Team[], bands: Bands): Row[] {
  return (Object.keys(bands) as Judged[]).flatMap((strategy) =>
    teams
      .filter((team) => team.strategy === strategy)
      .flatMap((team) =>
        METRIC_NAMES.flatMap((metric) => {
          const band = bands[strategy]![team.players - 1][metric];
          if (band === undefined || !has(team, metric)) return [];
          const e = measureTeam(team, metric);
          return {
            strategy,
            players: team.players,
            metric,
            band,
            ...e,
            ok: !band || (e.high >= band[0] && e.low <= band[1]),
          };
        }),
      ),
  );
}

/**
 * Many figures are compared at once, and with a margin of 95% chance would move one in twenty. With these, it moves
 * something in one of every twenty reports at most: about 55 results against `adaptativa`, about 1300 between two versions.
 */
const Z_STRATEGIES = 3.3;
const Z_VERSIONS = 4.1;

/**
 * Whoever takes all that the workshop makes also keeps chilli for the Rescoldo, and `adaptativa` does not: against it, what
 * that is worth would be put down to the workshop. This one plays the same but for what is judged.
 */
const PAIR: Readonly<Partial<Record<StrategyName, StrategyName>>> = { soloTaller: 'sinTaller' };
export const rivalOf = (strategy: StrategyName): StrategyName => PAIR[strategy] ?? 'adaptativa';

export interface Contest {
  strategy: StrategyName;
  players: number;
  /** Points of victory over its rival with the same number of players. */
  lead: Estimate;
  /** Whether it wins more or less than its rival, and chance does not explain it. */
  verdict: 'more' | 'less' | 'same';
}

/** Every strategy against the one that adapts, or its pair. Who has no rival among them is not judged. */
export function contest(teams: readonly Team[]): Contest[] {
  return teams.flatMap((team) => {
    const { strategy, players } = team;
    const rival = teams.find((t) => t.strategy === rivalOf(strategy) && t.players === players);
    if (!rival || rival === team) return [];
    const wins = (t: Team) => measureTeam(t, 'victorias', Z_STRATEGIES);
    const lead = difference(wins(rival), wins(team));
    return { strategy, players, lead, verdict: !isReal(lead) ? 'same' : lead.mean > 0 ? 'more' : 'less' };
  });
}

/**
 * They play as `adaptativa` but lose the connection, or are the ones of the bands: none of them is a fixed rule.
 * `seEsconde` is: who does it chooses to.
 */
const NOT_A_RULE: ReadonlySet<StrategyName> = new Set(['todosFuera', 'faltaUno', 'seQuedaSolo', 'medio', 'aLoMismo']);
/** Ignoring the farm must lose more often than not. */
const NO_FARM_WINS = 50;

/**
 * What says that the farm offers no real decision: a rule that never looks at the game wins more than the one that does,
 * or ignoring the farm wins. Only when chance does not explain it.
 */
export function alarms(teams: readonly Team[]): string[] {
  const who = (players: number): string => `con ${players} ${players === 1 ? 'jugador' : 'jugadores'}`;
  const rules = contest(teams)
    .filter(({ strategy, verdict }) => verdict === 'more' && !NOT_A_RULE.has(strategy))
    .map(
      ({ strategy, players, lead }) =>
        `${strategy} gana ${Math.round(lead.mean)} puntos más que ${rivalOf(strategy)} ${who(players)}`,
    );
  const noFarm = teams
    .filter((team) => team.strategy === 'sinGranja' && measureTeam(team, 'victorias', Z_STRATEGIES).low > NO_FARM_WINS)
    .map(({ players }) => `ignorar la granja (sinGranja) gana ${who(players)}`);
  return [...rules, ...noFarm];
}

export interface Move {
  strategy: StrategyName;
  players: number;
  metric: Metric;
  before: Estimate;
  after: Estimate;
  /** With 95% confidence. */
  change: Estimate;
  /** False when chance may explain it. */
  real: boolean;
  /** How many times larger than what chance explains. */
  size: number;
}

/** Whether a team has a figure: another version of the bots may not measure it yet, or it did not happen in any game. */
export function has({ games }: Team, metric: Metric): boolean {
  try {
    const all = games.map((game) => metricDef(metric).read(game)).filter((value) => value !== null);
    return all.length > 0 && all.every((value) => Number.isFinite(value));
  } catch {
    return false;
  }
}

/** Every figure that both versions have. */
export function compareVersions(before: readonly Team[], after: readonly Team[]): Move[] {
  return after.flatMap((team) => {
    const old = before.find((t) => t.strategy === team.strategy && t.players === team.players);
    if (!old) return [];
    return METRIC_NAMES.filter((metric) => has(old, metric) && has(team, metric)).map((metric) => {
      const strict = difference(measureTeam(old, metric, Z_VERSIONS), measureTeam(team, metric, Z_VERSIONS));
      const a = measureTeam(old, metric),
        b = measureTeam(team, metric);
      return {
        strategy: team.strategy,
        players: team.players,
        metric,
        before: a,
        after: b,
        change: difference(a, b),
        real: isReal(strict),
        size: Math.abs(strict.mean) / (strict.mean > 0 ? strict.mean - strict.low : strict.high - strict.mean),
      };
    });
  });
}

/**
 * Strategies that played exactly the same games: the bot does not do what tells them apart, or the rules make it useless.
 * Either way, a table that says they win the same says nothing.
 */
export function twins(teams: readonly Team[]): { players: number; strategies: StrategyName[] }[] {
  const same = Map.groupBy(teams, ({ players, games }) => `${players} ${games.map(({ hash }) => hash).join()}`);
  return [...same.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({ players: group[0].players, strategies: group.map(({ strategy }) => strategy) }));
}
