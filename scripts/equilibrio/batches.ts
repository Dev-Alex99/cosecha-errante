import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_PLAYERS } from '../../packages/shared/src/index.ts';
import { loadStrategies, type Settings, type Team } from './run.ts';

/** Games in each go: some two minutes on this machine, with three workers. */
const MOST = 2500;

/** The goes in which those games are played, whole for every team. */
export function split(games: number, teams: number, most = MOST): { from: number; games: number }[] {
  const each = Math.max(1, Math.floor(most / teams));
  return Array.from({ length: Math.ceil(games / each) }, (_, i) => ({
    from: i * each,
    games: Math.min(each, games - i * each),
  }));
}

/** All the games of each team, from those of every go. They always play the same teams in the same order. */
export const together = (goes: readonly (readonly Team[])[]): Team[] =>
  goes[0].map((team, i) => ({ ...team, games: goes.flatMap((teams) => teams[i].games) }));

/**
 * The same as `playAll`, but it asks for the turn of the machine for each go and gives it back at the end of it, so that
 * whoever waits does not wait for all of them.
 */
export async function playInTurns(settings: Settings): Promise<Team[]> {
  const { STRATEGIES, suits } = await loadStrategies(settings.shared);
  const players = settings.players ?? Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1),
    strategies = settings.strategies ?? (Object.keys(STRATEGIES) as (keyof typeof STRATEGIES)[]);
  const teams = strategies.flatMap((name) => players.filter((n) => suits(STRATEGIES[name], n))).length;
  const folder = mkdtempSync(join(tmpdir(), 'objetivos-'));
  try {
    const goes: Team[][] = [];
    for (const go of split(settings.games, teams)) {
      const [asked, played] = [join(folder, 'asked.json'), join(folder, 'played.json')];
      writeFileSync(asked, JSON.stringify({ ...settings, ...go }));
      const child = spawn(
        'sh',
        [join(import.meta.dirname, '../turn.sh'), process.execPath, join(import.meta.dirname, 'go.ts'), asked, played],
        { stdio: 'inherit' },
      );
      const [status] = (await once(child, 'exit')) as [number | null];
      if (status !== 0) throw new Error('una tanda no ha terminado');
      goes.push(JSON.parse(readFileSync(played, 'utf8')) as Team[]);
    }
    return together(goes);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
