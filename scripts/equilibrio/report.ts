import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import { compareVersions, contest, measureTeam, type Contest, type Move, type Row } from './compare.ts';
import { METRIC_NAMES, metricDef, type Metric } from './metrics.ts';
import type { Team } from './run.ts';
import { together, type Estimate } from './stats.ts';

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
  const mean = (strategy: StrategyName, metric: Metric): string =>
    show(together(teams.filter((t) => t.strategy === strategy).map((team) => measureTeam(team, metric))));
  return table([
    ['por partida', ...strategies, ''],
    ...METRIC_NAMES.filter((metric) => metric !== 'victorias').map((metric) => [
      metric,
      ...strategies.map((strategy) => mean(strategy, metric)),
      metricDef(metric).unit,
    ]),
  ]);
}

export function bandsTable(rows: readonly Row[]): string {
  const metrics = unique(rows.map((r) => r.metric));
  return table([
    ['medio', ...metrics],
    ...unique(rows.map((r) => r.players)).map((players) => [
      people(players),
      ...metrics.map((metric) => {
        const row = rows.find((r) => r.players === players && r.metric === metric)!;
        return `${row.ok ? '' : '✗ '}${show(row)} [${row.band.join('-')}]`;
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
