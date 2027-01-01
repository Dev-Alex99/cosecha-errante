import { BIOMES, Biome, STRETCHES } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import { compareVersions, contest, has, measureTeam, twins, type Contest, type Move, type Row } from './compare.ts';
import { METRIC_NAMES, metricDef, type Metric } from './metrics.ts';
import type { Team } from './run.ts';
import { estimate, together, type Estimate } from './stats.ts';
import type { Gap } from './targets.ts';

const half = ({ low, high }: Estimate): number => (high - low) / 2;

/** As many decimals as the margin gives meaning to, and never a margin of zero. */
export function show(e: Estimate, sign = false): string {
  const margin = half(e);
  const decimals = margin >= 0.95 ? 0 : margin >= 0.095 ? 1 : margin >= 0.0095 ? 2 : 3;
  const mean = (e.mean + 0).toFixed(decimals);
  return `${sign && e.mean > 0 ? '+' : ''}${Number(mean) === 0 ? '0' : mean} ±${margin.toFixed(decimals)}`;
}

function table(lines: string[][]): string {
  const widths = lines[0].map((_, column) => Math.max(...lines.map((line) => line[column].length)));
  return lines.map((line) => line.map((text, i) => text.padEnd(widths[i])).join('  ')).join('\n');
}

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];
const playersOf = (teams: readonly Team[]): number[] => unique(teams.map((t) => t.players));
export const people = (n: number): string => `${n} ${n === 1 ? 'jugador' : 'jugadores'}`;

const MARKS: Record<Contest['verdict'], string> = { more: ' ▲', less: ' ▼', same: '' };

/** Which strategies win, for each number of players. */
export function winsTable(teams: readonly Team[]): string {
  const verdicts = contest(teams);
  const players = playersOf(teams);
  return table([
    ['victorias %', ...players.map(people)],
    ...unique(teams.map((t) => t.strategy)).map((strategy) => [
      strategy,
      ...players.map((n) => {
        const team = teams.find((t) => t.strategy === strategy && t.players === n);
        if (!team) return '-';
        const rival = verdicts.find((v) => v.strategy === strategy && v.players === n);
        return show(measureTeam(team, 'victorias')) + (rival ? MARKS[rival.verdict] : '');
      }),
    ]),
  ]);
}

/** What each strategy uses and what it costs, with all the numbers of players together. */
export function usageTable(teams: readonly Team[]): string {
  const strategies = unique(teams.map((t) => t.strategy));
  const mean = (strategy: StrategyName, metric: Metric): string => {
    const those = teams.filter((t) => t.strategy === strategy && has(t, metric));
    return those.length === 0 ? '-' : show(together(those.map((team) => measureTeam(team, metric))));
  };
  return table([
    ['por partida', ...strategies, ''],
    ...METRIC_NAMES.filter((metric) => metric !== 'victorias').map((metric) => [
      metric,
      ...strategies.map((strategy) => mean(strategy, metric)),
      metricDef(metric).unit,
    ]),
  ]);
}

/** Of the games that start each stretch, those that pass it and the life of the beast at its start. */
export function stretchesTable(teams: readonly Team[]): string {
  const players = playersOf(teams);
  const cell = ({ games }: Team): string =>
    Array.from({ length: STRETCHES }, (_, i) => {
      const there = games.flatMap(({ stretches }) => stretches[i] ?? []);
      if (there.length === 0) return '-';
      const passed = there.filter((stretch) => stretch.passed).length / there.length;
      const life = there.reduce((sum, stretch) => sum + stretch.life, 0) / there.length;
      return `${Math.round(passed * 100)}%${i > 0 ? ` (${Math.round(life)})` : ''}`;
    }).join(' → ');
  return table([
    ['por etapa', ...players.map(people)],
    ...unique(teams.map((t) => t.strategy)).map((strategy) => [
      strategy,
      ...players.map((n) => {
        const team = teams.find((t) => t.strategy === strategy && t.players === n);
        return team ? cell(team) : '-';
      }),
    ]),
  ]);
}

/**
 * Days that each strategy walks through each biome and what it passes of the stretches it walks there, with all the
 * numbers of players together.
 */
export function biomesTable(teams: readonly Team[]): string {
  const strategies = unique(teams.map((t) => t.strategy));
  const each = (read: (games: Team['games']) => string): string[] =>
    strategies.map((strategy) => read(teams.filter((t) => t.strategy === strategy).flatMap(({ games }) => games)));
  const rows = Object.values(BIOMES).flatMap(({ name }, biome) => [
    [`${name}, días`, ...each((games) => show(estimate(games.map(({ days }) => days[biome]))))],
    [
      `${name}, etapas superadas %`,
      ...each((games) => {
        const there = games
          .flatMap(({ stretches }) => stretches)
          .filter((stretch) => stretch.biome === biome)
          .map(({ passed }) => (passed ? 100 : 0));
        return there.length === 0 ? '-' : `${show(estimate(there, true))} (${there.length})`;
      }),
    ],
  ]);
  return table([['por bioma', ...strategies], ...rows]);
}

/**
 * What each team gets in each biome, and how far apart the lowest and the highest are: ✗ if chance does not explain it, and
 * how many games there are if they are too few to tell.
 */
export const gapsTable = (heads: readonly string[], gaps: readonly Gap[], limit = Infinity): string =>
  table([
    ['%', '', '', ...heads, 'diferencia'],
    ...gaps.map(({ strategy, players, metric, games, shares, apart }) => [
      strategy,
      people(players),
      metric,
      ...shares.map((one) => (one ? show(one) : '-')),
      apart ? `${apart.low > limit ? '✗ ' : ''}${show(apart)}` : `sin datos suficientes (${games.join(' y ')})`,
    ]),
  ]);

/** What each team passes of the stretches that it starts, by its place in the journey and its biome. */
export function placesTable(teams: readonly Team[]): string {
  const places = Array.from({ length: STRETCHES }, (_, place) =>
    Object.values(Biome)
      .filter((biome) => (biome === Biome.Forest) === (place === 0))
      .map((biome) => ({ place, biome })),
  ).flat();
  return table([
    ['etapas superadas, %', '', ...places.map(({ place, biome }) => `${place + 1}.ª ${BIOMES[biome].name}`)],
    ...teams.map(({ strategy, players, games }) => [
      strategy,
      people(players),
      ...places.map(({ place, biome }) => {
        const there = games
          .flatMap(({ stretches }) => stretches[place] ?? [])
          .filter((stretch) => stretch.biome === biome)
          .map(({ passed }) => (passed ? 100 : 0));
        return there.length === 0 ? '-' : `${show(estimate(there, true))} (${there.length})`;
      }),
    ]),
  ]);
}

/** One table for each of the bots that have bands. */
export const bandsTable = (rows: readonly Row[]): string =>
  unique(rows.map((r) => r.strategy))
    .map((strategy) => bandsOf(rows.filter((r) => r.strategy === strategy)))
    .join('\n\n');

function bandsOf(rows: readonly Row[]): string {
  const metrics = unique(rows.map((r) => r.metric));
  return table([
    [rows[0].strategy, ...metrics],
    ...unique(rows.map((r) => r.players)).map((players) => [
      people(players),
      ...metrics.map((metric) => {
        const row = rows.find((r) => r.players === players && r.metric === metric);
        if (!row) return '-';
        return `${row.ok ? '' : '✗ '}${show(row)}${row.band ? ` [${row.band.join('-')}]` : ''}`;
      }),
    ]),
  ]);
}

const SHOWN = 30;

/** Victories before and after, always, and every other figure that chance does not explain. */
export function movesReport(before: readonly Team[], after: readonly Team[]): string {
  const moves = compareVersions(before, after);
  const change = (m: Move): string => `${show(m.before)} → ${show(m.after)} (${show(m.change, true)})`;
  const wins = moves.filter((m) => m.metric === 'victorias');
  const players = unique(wins.map((m) => m.players));
  const lines = [
    table([
      ['victorias %, antes → ahora', ...players.map(people)],
      ...unique(wins.map((m) => m.strategy)).map((strategy) => [
        strategy,
        ...players.map((n) => {
          const move = wins.find((m) => m.strategy === strategy && m.players === n);
          return !move ? '-' : `${move.real ? '* ' : ''}${change(move)}`;
        }),
      ]),
    ]),
    '',
  ];
  const real = moves.filter((m) => m.real && m.metric !== 'victorias').toSorted((a, b) => b.size - a.size);
  const seen = moves.filter((m) => m.real).length;
  if (real.length > 0) {
    const rows = real.slice(0, SHOWN).map((m) => [m.metric, m.strategy, people(m.players), change(m)]);
    lines.push(table([['cifra', 'estrategia', '', 'antes → ahora (cambio)'], ...rows]));
    if (real.length > SHOWN)
      lines.push(`y ${real.length - SHOWN} más, de ${unique(real.map((m) => m.metric)).join(', ')}`);
  }
  lines.push(`cambian ${seen} de ${moves.length} cifras más de lo que explica el azar`);
  return lines.join('\n');
}

/** What to say of the strategies that cannot be told apart. */
export const twinNotes = (teams: readonly Team[]): string[] =>
  twins(teams).map(
    ({ players, strategies }) =>
      `${strategies.slice(0, -1).join(', ')} y ${strategies.at(-1)} juegan partidas idénticas con ${people(players)}: compararlas no dice nada`,
  );

/**
 * One line for each set of numbers, so that dozens of them can be read together and as they arrive: under each strategy,
 * a figure for each number of players.
 */
export class VariantsTable {
  private readonly base: readonly Team[];
  private readonly metrics: readonly Metric[];
  private readonly strategies: StrategyName[];
  private readonly players: number[];

  constructor(base: readonly Team[], metrics: readonly Metric[]) {
    this.base = base;
    this.metrics = metrics;
    this.strategies = unique(base.map((t) => t.strategy));
    this.players = playersOf(base).toSorted((a, b) => a - b);
  }

  header(): string {
    const { games } = this.base[0];
    const half = Math.max(...this.base.map((t) => measureTeam(t, 'victorias')).map((e) => (e.high - e.low) / 2));
    return [
      `cada casilla, con ${this.players.join(', ')} jugadores · ${games.length} partidas, ±${Math.ceil(half)} en victorias como mucho`,
      this.line((metric, strategy) => (metric === 'victorias' ? strategy : `${metric} ${strategy}`), 'números'),
    ].join('\n');
  }

  row(name: string, teams: readonly Team[]): string {
    const verdicts = contest(teams);
    const moves = teams === this.base ? [] : compareVersions(this.base, teams);
    const shown = (mean: number): number => Number(mean.toPrecision(mean >= 100 ? 3 : 2));
    const cell = (metric: Metric, strategy: StrategyName, players: number): string => {
      const mine = <T extends { strategy: StrategyName; players: number }>(t: T): boolean =>
        t.strategy === strategy && t.players === players;
      const team = teams.find(mine);
      if (!team || !has(team, metric)) return '-';
      const { mean } = measureTeam(team, metric);
      // What has not been played proves nothing.
      if (team.copied) return `${shown(mean)}=`;
      const wins = metric === 'victorias' && verdicts.find(mine)?.verdict === 'more';
      const moved = moves.some((m) => mine(m) && m.metric === metric && m.real);
      return `${shown(mean)}${wins ? '▲' : ''}${moved ? '*' : ''}`;
    };
    return this.line((metric, strategy) => this.players.map((n) => cell(metric, strategy, n).padEnd(5)).join(''), name);
  }

  /** The name goes last: it can be long. */
  private line(text: (metric: Metric, strategy: StrategyName) => string, name: string): string {
    const cells = this.metrics.flatMap((metric) =>
      this.strategies.map((strategy) => {
        const width = Math.max(this.players.length * 5, metric.length + strategy.length + 1);
        return text(metric, strategy).padEnd(metric === 'victorias' ? Math.max(this.players.length * 5, 10) : width);
      }),
    );
    return [...cells, name].join('  ');
  }
}
