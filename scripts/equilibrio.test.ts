import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { World } from '../packages/shared/src/index.ts';
import type { RunResult } from '../packages/shared/test/run.ts';
import type { StrategyName } from '../packages/shared/test/strategies.ts';
import { BANDS, type Bands } from './equilibrio/bands.ts';
import { alarms, compareVersions, contest, judge } from './equilibrio/compare.ts';
import { movesReport, show, winsTable } from './equilibrio/report.ts';
import { SHARED, hashAll, playAll, type Team } from './equilibrio/run.ts';
import { difference, estimate, isReal } from './equilibrio/stats.ts';

const ROOT = resolve(import.meta.dirname, '..');
const LAB = join(ROOT, '.verify/equilibrio-test');
const command = (...args: string[]) =>
  spawnSync(process.execPath, [join(ROOT, 'scripts/equilibrio.ts'), ...args], { encoding: 'utf8' });

/** Whole games in new processes: half a second here, and several on the machine of the CI. */
const SLOW = { timeout: 30_000 };

const GAME: RunResult = {
  won: true,
  seconds: 50,
  day: 1,
  beastHp: 50,
  kills: 50,
  damage: { sling: 0, crops: [0, 0, 0], plants: 0 },
  harvested: { ripe: 0, restless: 0, ground: 0 },
  shot: [0, 0, 0],
  lost: 0,
  fed: 0,
  spare: 0,
  hungry: 0,
  wounds: 0,
  down: 0,
  downs: 50,
  bites: 0,
  alone: 0,
  awakened: 50,
  crowd: 0,
  nests: 0,
  idle: 0,
  together: 0,
  maxBytes: 0,
  hash: '',
};

/** Teams that win as many games out of a hundred as given, in order, for each number of players. */
const teamsWinning = (wins: Partial<Record<StrategyName, number[]>>): Team[] =>
  Object.entries(wins).flatMap(([strategy, percentages]) =>
    percentages.map((won, i) => ({
      strategy: strategy as StrategyName,
      players: i + 1,
      games: Array.from({ length: 100 }, (_, game) => ({ ...GAME, won: game < won })),
    })),
  );

describe('the balance report', () => {
  // With five, chance alone still explains that none is won.
  const idleGames = { games: 6, strategies: ['medio'], act: false } as const;
  let idle: Team[] = [];
  beforeAll(async () => {
    idle = await playAll({ ...idleGames, workers: 1 });
  });

  it('fails when nobody plays: the beast falls and the bands say so', () => {
    const failed = judge(idle, BANDS).filter((r) => !r.ok);
    for (const players of [1, 2, 3, 4])
      expect(failed.filter((r) => r.players === players).map((r) => r.metric)).toEqual(
        expect.arrayContaining(['victorias', 'segundos', 'vidaBestia', 'bajas']),
      );
  });

  it('judges every metric by its band, on both sides, and only those with a band', () => {
    const teams = teamsWinning({ medio: [100, 100, 100, 100], madura: [0, 0, 0, 0] });
    const verdict = (band: readonly [number, number]) => {
      const bands: Bands = [
        { segundos: band, vidaBestia: band, bajas: band, despertadas: band, caidas: band },
        { victorias: [0, 80] },
        {},
        {},
      ];
      return judge(teams, bands)
        .filter((r) => !r.ok)
        .map((r) => `${r.players} ${r.metric}`)
        .toSorted();
    };
    const others = ['1 bajas', '1 caidas', '1 despertadas', '1 segundos', '1 vidaBestia'];
    expect(verdict([40, 60])).toEqual(['2 victorias']);
    expect(verdict([51, 60])).toEqual([...others, '2 victorias']);
    expect(verdict([40, 49])).toEqual([...others, '2 victorias']);
  });

  it('plays the same games whatever the number of workers', async () => {
    const again = await playAll({ ...idleGames, workers: 3 });
    expect(again).toEqual(idle);
    expect(hashAll(again)).toBe(hashAll(idle));
  });

  it('gives a hash that also depends on the scenarios', () => {
    const before = hashAll([]);
    const step = Reflect.get(World.prototype, 'step') as (this: World) => void;
    const spy = vi.spyOn(World.prototype, 'step').mockImplementation(function (this: World) {
      step.call(this);
      this.food -= 1e-9;
    });
    const after = hashAll([]);
    spy.mockRestore();
    expect(after).not.toBe(before);
  });
});

describe('the margins', () => {
  const same = (n: number, value: number): number[] => Array.from({ length: n }, () => value);

  it('shrink with more games and are never zero', () => {
    const wins = (n: number) => estimate(same(n, 100), true);
    expect(wins(10).low).toBeLessThan(75);
    expect(wins(100).low).toBeGreaterThan(95);
    const noisy = (n: number) => estimate(Array.from({ length: n }, (_, i) => (i % 2) * 100));
    expect(noisy(10).high - noisy(10).low).toBeGreaterThan(3 * (noisy(200).high - noisy(200).low));
    // Nobody fell in a hundred games: that does not prove that nobody ever will.
    expect(estimate(same(100, 0)).high).toBeCloseTo(0.038, 3);
    for (const n of [5, 100, 2000]) expect(show(estimate(same(n, 0)))).not.toMatch(/±0(\.0*)?$/);
  });

  it('of a difference come from both sides', () => {
    const wins = (won: number, n: number) => estimate([...same(won, 100), ...same(n - won, 0)], true);
    // Newcombe (1998), 56 of 70 against 48 of 80.
    const { mean, low, high } = difference(wins(48, 80), wins(56, 70));
    expect(mean).toBeCloseTo(20, 5);
    expect(low).toBeCloseTo(5.24, 1);
    expect(high).toBeCloseTo(33.39, 1);
    expect(isReal(difference(wins(50, 100), wins(60, 100)))).toBe(false);
    expect(isReal(difference(wins(500, 1000), wins(600, 1000)))).toBe(true);
  });
});

describe('the strategies against the one that adapts', () => {
  const teams = teamsWinning({ adaptativa: [50, 100], madura: [90, 95], sinGranja: [55, 0] });

  it('says for each number of players which ones win more or less, if chance does not explain it', () => {
    expect(contest(teams).map((c) => `${c.strategy} ${c.players} ${c.verdict}`)).toEqual([
      'madura 1 more',
      'madura 2 same',
      'sinGranja 1 same',
      'sinGranja 2 less',
    ]);
  });

  it('raises the alarm when a fixed rule wins more, or ignoring the farm wins', () => {
    expect(alarms(teams)).toEqual(['madura gana 40 puntos más que adaptativa con 1 jugador']);
    const old = teamsWinning({ adaptativa: [100, 100], sinGranja: [0, 95], medio: [100], faltaUno: [100] });
    expect(alarms(old)).toEqual(['ignorar la granja (sinGranja) gana con 2 jugadores']);
    // Hiding at night is a choice, and losing the connection is not.
    expect(alarms(teamsWinning({ adaptativa: [0, 50], seEsconde: [0, 90] }))).toEqual([
      'seEsconde gana 40 puntos más que adaptativa con 2 jugadores',
    ]);
    // They are not rules: whoever leaves plays as the one that adapts.
    expect(alarms(teamsWinning({ adaptativa: [10], medio: [90], todosFuera: [90] }))).toEqual([]);
  });

  it('shows it in the table', () => {
    const [, , ripe, noFarm] = winsTable(teams).split('\n');
    expect(ripe).toMatch(/^madura +90 ±6 ▲ +95 ±\d\s*$/);
    expect(noFarm).toMatch(/^sinGranja +55 ±10 +0 ±\d ▼/);
  });
});

/** Another version of the simulation, with one text of its numbers changed. */
function versionWith(path: string, from: string, to: string): string {
  const dir = join(LAB, to.replaceAll(/\W/g, ''));
  cpSync(SHARED, dir, { recursive: true, filter: (path) => !/(node_modules|tsconfig\.json)$/.test(path) });
  const file = join(dir, 'src', path);
  const before = readFileSync(file, 'utf8');
  if (!before.includes(from)) throw new Error(`${path} no longer contains "${from}": update this test`);
  writeFileSync(file, before.replace(from, to));
  return dir;
}

describe('before and after', SLOW, () => {
  afterAll(() => rmSync(LAB, { recursive: true, force: true }));

  // The first three moved nothing when the only bots were those of `medio`.
  it.each<[string, string, string, StrategyName, string]>([
    ['config.ts', 'RESTLESS_MULT = 2', 'RESTLESS_MULT = 1', 'inquieta', 'vidaBestia'],
    ['config.ts', 'starvingHpPerSec: 2', 'starvingHpPerSec: 20', 'sinComida', 'hambre'],
    ['content/crops/pumpkin.ts', 'damage: 70', 'damage: 0', 'calabaza', 'porCalabaza'],
  ])('in %s sees %s → %s', async (path, from, to, strategy, metric) => {
    const settings = { games: 6, workers: 1, strategies: [strategy], players: [1] };
    const before = await playAll(settings);
    const after = await playAll({ ...settings, shared: versionWith(path, from, to) });
    const moved = compareVersions(before, after).filter((move) => move.real);
    expect(moved.map((move) => move.metric)).toContain(metric);
    expect(movesReport(before, after)).toMatch(new RegExp(`${metric} +${strategy} +1 jugador .+ → .+ \\([+-]`));
  });

  it('leaves out what the other version did not measure', () => {
    const teams = teamsWinning({ madura: [50] });
    const older = teams.map((team) => ({
      ...team,
      games: team.games.map((game) => ({ ...game, harvested: undefined, crowd: undefined }) as unknown as RunResult),
    }));
    const metrics = (before: Team[]) => compareVersions(before, teams).map((move) => move.metric);
    const missing = ['cosechaMadura', 'cosechaInquieta', 'delSuelo', 'aLaVez'];
    expect(metrics(older)).toEqual(metrics(teams).filter((metric) => !missing.includes(metric)));
  });

  it('does not take chance for a change', async () => {
    const teams = await playAll({ games: 12, workers: 1, strategies: ['guarda'], players: [1] });
    const [first, second] = [0, 6].map((from) => teams.map((t) => ({ ...t, games: t.games.slice(from, from + 6) })));
    const moves = compareVersions(first, second);
    expect(moves.some((m) => m.change.mean !== 0)).toBe(true);
    expect(moves.filter((m) => m.real)).toEqual([]);
    expect(movesReport(first, second)).toContain(`cambian 0 de ${moves.length} cifras`);
  });
});

describe('the command', SLOW, () => {
  const few = ['--partidas', '5', '--procesos', '1', '--jugadores', '1'];

  it('ends with 1 when the hash is another one, and names both', () => {
    const { status, stdout } = command(...few, '--estrategias', 'medio', '--hash', '0123456789ab');
    expect(status).toBe(1);
    expect(stdout).toMatch(/FALLO el hash era 0123456789ab y ahora es [0-9a-f]{12}/);
  });

  it('shows who wins and what they use, and ends with 0', () => {
    const { status, stdout } = command(...few, '--estrategias', 'sinComida,adaptativa');
    expect(status).toBe(0);
    expect(stdout).toMatch(/^victorias % +1 jugador/);
    expect(stdout).toMatch(/^por partida +adaptativa +sinComida/m);
    expect(stdout).toMatch(/^hambre +\S+ ±\S+ +[1-9][\d.]+ ±/m);
  });

  it.each([
    [['--partidas', '2'], 'usa un entero de 5 a 2000'],
    [['--procesos', '14'], 'usa un entero de 1 a 3'],
    [['--jugadores', '5'], 'usa un entero de 1 a 4'],
    [['--estrategias', 'otra'], '"otra" no existe; hay adaptativa'],
    [['--dificultad', 'otra'], '"otra" no existe; hay normal, alta'],
    [['--hash', 'x'], 'no es un hash'],
    [['--contra', 'nada'], 'no es un commit'],
  ])('rejects %j', (args, message) => {
    const { status, stderr } = command(...args);
    expect(status).toBe(1);
    expect(stderr).toContain(message);
  });
});
