import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Biome, Difficulty, World } from '../packages/shared/src/index.ts';
import type { RunResult } from '../packages/shared/test/run.ts';
import type { StrategyName } from '../packages/shared/test/strategies.ts';
import { BANDS, type Bands } from './equilibrio/bands.ts';
import { alarms, compareVersions, contest, has, judge, measureTeam, ofStretches, twins } from './equilibrio/compare.ts';
import { GAME, teamsWinning } from './equilibrio/invented.ts';
import {
  VariantsTable,
  bandsTable,
  biomesTable,
  movesReport,
  show,
  stretchesTable,
  usageTable,
  winsTable,
} from './equilibrio/report.ts';
import { SHARED, hashAll, playAll, type Team } from './equilibrio/run.ts';
import { difference, estimate, isReal } from './equilibrio/stats.ts';
import { VariantMaker, readVariants } from './equilibrio/variants.ts';

const ROOT = resolve(import.meta.dirname, '..');
const LAB = join(ROOT, '.verify/equilibrio-test');
async function command(...args: string[]): Promise<{ status: number; stdout: string; stderr: string }> {
  const child = spawn(process.execPath, [join(ROOT, 'scripts/equilibrio.ts'), ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const said = { stdout: '', stderr: '' };
  child.stdout.on('data', (data) => (said.stdout += String(data)));
  child.stderr.on('data', (data) => (said.stderr += String(data)));
  const [status] = (await once(child, 'close')) as [number];
  return { status, ...said };
}

/** Whole games in new processes: half a second here, and several on the machine of the CI. */
const SLOW = { timeout: 30_000 };
/**
 * For those that do nothing but play. Not in CI: with four cores they end no sooner together, and each one would be charged
 * for the time of the others.
 */
const TOGETHER = { concurrent: !process.env['CI'] };

describe('the balance report', () => {
  // With five, chance alone still explains that none is won.
  const idleGames = { games: 6, strategies: ['medio', 'aLoMismo'], act: false } as const;
  let idle: Team[] = [];
  beforeAll(async () => {
    idle = await playAll({ ...idleGames, workers: 1 });
  });

  it('fails when nobody plays: the beast falls and the bands say so', () => {
    const failed = judge(idle, BANDS[Difficulty.Normal]).filter((r) => !r.ok);
    const of = (strategy: StrategyName, players: number) =>
      failed.filter((r) => r.strategy === strategy && r.players === players).map((r) => r.metric);
    for (const players of [1, 2, 3, 4])
      for (const strategy of ['medio', 'aLoMismo'] as const) expect(of(strategy, players)).toEqual(['etapa1']);
  });

  it('only judges by the bands of the first stretch the games that end there, except for whether they get over it', () => {
    const [team] = teamsWinning({ medio: [50] });
    const stretches = [{ passed: true } as RunResult['stretches'][number]];
    const rows = judge([{ ...team, games: team.games.map((game) => ({ ...game, stretches })) }], {
      medio: [{ segundos: [0, 1], etapa1: [0, 1], victorias: null }],
    });
    const of = (stretches: number) => ofStretches(rows, stretches).map(({ metric }) => metric);
    expect(of(1).toSorted()).toEqual(['etapa1', 'segundos']);
    expect(of(3).toSorted()).toEqual(['etapa1', 'victorias']);
  });

  it('judges every metric by its band, on both sides, and only those with a band', () => {
    const teams = teamsWinning({ medio: [100, 100, 100, 100], madura: [0, 0, 0, 0] });
    const verdict = (band: readonly [number, number]) => {
      const bands: Bands = {
        medio: [
          { segundos: band, vidaBestia: band, bajas: band, despertadas: band, caidas: band },
          { victorias: [0, 80] },
          {},
          {},
        ],
      };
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

  it('shows what has no band yet, and it never fails', () => {
    const rows = judge(teamsWinning({ medio: [0] }), { medio: [{ victorias: null }] });
    expect(rows).toMatchObject([{ metric: 'victorias', band: null, ok: true }]);
    expect(bandsTable(rows)).not.toContain('[');
  });

  it('plays the same games whatever the number of workers', async () => {
    const again = await playAll({ ...idleGames, workers: 3 });
    expect(again).toEqual(idle);
    expect(hashAll(again)).toBe(hashAll(idle));
    // Another seed, none of the same ones.
    const others = await playAll({ ...idleGames, players: [1], workers: 1, seed: 1 });
    const known = new Set(idle.flatMap(({ games }) => games.map(({ hash }) => hash)));
    expect(others[0].games.filter(({ hash }) => known.has(hash))).toEqual([]);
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

  it('compares whoever takes all of the workshop with who never does, which is all that they differ in', () => {
    const more = teamsWinning({ adaptativa: [0], sinTaller: [50], soloTaller: [90] });
    expect(alarms(more)).toContain('soloTaller gana 40 puntos más que sinTaller con 1 jugador');
    const same = contest(teamsWinning({ adaptativa: [0], sinTaller: [90], soloTaller: [90] }));
    expect(same.find((c) => c.strategy === 'soloTaller')?.verdict).toBe('same');
    // Without it there is nobody to compare it with.
    expect(alarms(teamsWinning({ adaptativa: [0], soloTaller: [90] }))).toEqual([]);
  });

  describe('the three crops that are carried', () => {
    const usual = [60, 60, 60, 60];
    const said = (sinLlevarMaiz: number[], adaptativa = usual): string[] =>
      alarms(teamsWinning({ adaptativa, sinLlevarMaiz }));

    it('may win more with some number of players: it is not a fixed rule', () => {
      expect(contest(teamsWinning({ adaptativa: usual, sinLlevarMaiz: [60, 60, 60, 84] })).at(-1)!.verdict).toBe(
        'more',
      );
      expect(said([60, 60, 60, 84])).toEqual([]);
      expect(said([50, 50, 60, 84])).toEqual([]);
    });

    it('win as often as the usual ones on average, neither more nor less, unless chance explains it', () => {
      expect(said([70, 70, 70, 70])).toEqual([]);
      expect(said([78, 78, 78, 78])).toEqual([
        'sinLlevarMaiz gana de media 18 puntos más que el trío de siempre, y el tope es 8',
      ]);
      expect(said([50, 50, 50, 50])).toEqual([]);
      expect(said([42, 42, 42, 42])).toEqual([
        'sinLlevarMaiz gana de media 18 puntos menos que el trío de siempre, y el tope es 8',
      ]);
      // Without all the sizes there is no average.
      expect(said([42, 42, 42], [60, 60, 60])).toEqual([]);
    });

    it('do not win more in three sizes', () => {
      expect(said([84, 84, 60, 20])).toEqual([]);
      expect(said([84, 84, 84, 10])).toEqual(['sinLlevarMaiz gana más que el trío de siempre con 1, 2 y 3 jugadores']);
    });

    it('do not sweep in any of them, which the average would hide', () => {
      expect(said([50, 50, 50, 86])).toEqual([]);
      expect(said([50, 50, 50, 95])).toEqual([
        'sinLlevarMaiz gana 35 puntos más que el trío de siempre con 4 jugadores, y sin contar el azar el tope es 15',
      ]);
    });
  });

  it('shows it in the table', () => {
    const [, , ripe, noFarm] = winsTable(teams).split('\n');
    expect(ripe).toMatch(/^madura +90 ±6 ▲ +95 ±\d\s*$/);
    expect(noFarm).toMatch(/^sinGranja +55 ±10 +0 ±\d ▼/);
  });

  it('and in the line of each set of numbers, with what is no longer as it was', () => {
    const line = new VariantsTable(teams, ['victorias']).row(
      'BARN=8',
      teamsWinning({ adaptativa: [50, 20], madura: [90, 95] }),
    );
    expect(line.split(/\s+/)).toEqual(['50', '20*', '90▲', '95▲', '-', '-', 'BARN=8']);
  });

  it('and nothing is proved of those that have been copied', () => {
    const played = teamsWinning({ adaptativa: [50, 20], madura: [90, 95] }),
      copied = played.map((team) => (team.players === 1 ? team : { ...team, copied: true as const }));
    const line = new VariantsTable(teams, ['victorias']).row('BARN=8', copied);
    expect(line.split(/\s+/)).toEqual(['50', '20=', '90▲', '95=', '-', '-', 'BARN=8']);
  });
});

/** A hundred games that go over the forest, and those that say so, over the volcano too. */
const goingOver = (volcano: boolean, players: number): Team => {
  const stretch = { life: 300, seconds: 60, waited: 0, night: 3, passed: true, stop: 0, given: 0 };
  const stretches = [
    { ...stretch, biome: Biome.Forest },
    { ...stretch, biome: Biome.Volcano, life: 210, passed: volcano },
  ];
  return {
    strategy: 'madura',
    players,
    games: Array.from({ length: 100 }, () => ({ ...GAME, days: [1, 2, 0], stretches, won: false })),
  };
};

it('tells who gets over each stretch, and the life with which the beast starts it', () => {
  const [, row] = stretchesTable([goingOver(true, 1), goingOver(false, 2)]).split('\n');
  expect(row.trim().split(/ {2,}/)).toEqual(['madura', '100% → 100% (210) → -', '100% → 0% (210) → -']);
});

it('tells the days in each biome and who gets over the stretches there, with all the teams together', () => {
  const rows = biomesTable([goingOver(true, 1), goingOver(false, 2)])
    .split('\n')
    .map((row) => row.trim());
  expect(rows).toEqual([
    expect.stringMatching(/^por bioma +madura$/),
    expect.stringMatching(/^Bosque, días +1[.0]* ±/),
    expect.stringMatching(/^Bosque, etapas superadas % +100[.0]* ±\S+ \(200\)$/),
    expect.stringMatching(/^Volcán, días +2[.0]* ±/),
    expect.stringMatching(/^Volcán, etapas superadas % +50 ±7 \(200\)$/),
    expect.stringMatching(/^Tierras heladas, días +0 ±/),
    expect.stringMatching(/^Tierras heladas, etapas superadas % +-$/),
  ]);
});

describe('other numbers', () => {
  const maker = new VariantMaker(LAB);
  const make = (text: string): string => maker.make(readVariants(text)[0]);
  afterAll(() => rmSync(LAB, { recursive: true, force: true }));

  it('are read one set per line, with every combination of the options', () => {
    const names = readVariants('BARN=8 | 10; corn.food=5|6 # both\n\n# nothing\nNIGHT.byTeam[1]=[1, 2, 3, 4]').map(
      (v) => v.name,
    );
    expect(names).toEqual([
      'BARN=8; corn.food=5',
      'BARN=8; corn.food=6',
      'BARN=10; corn.food=5',
      'BARN=10; corn.food=6',
      'NIGHT.byTeam[1]=[1, 2, 3, 4]',
    ]);
    expect(() => readVariants('BARN 8')).toThrow('"BARN 8" no es un cambio');
  });

  it('go into a copy, wherever they are written, and leave the files as they were', () => {
    const read = (dir: string, file: string) => readFileSync(join(dir, 'src', file), 'utf8');
    const files = ['config.ts', 'content/crops/corn.ts'];
    const before = files.map((file) => read(SHARED, file));
    const copy = make('NIGHT.byTeam[1][2]=9.5; DAY_TICKS=sec(1); BEAST.hp=7; corn.grow=sec(2); corn.food=1');
    expect(files.map((file) => read(SHARED, file))).toEqual(before);
    const [config, corn] = files.map((file) => read(copy, file));
    expect(config).toContain('[1, 4.1, 9.5, 5.8]');
    expect(config).toContain('DAY_TICKS = sec(1);');
    expect(config).toContain('  hp: 7,\n  foodMax');
    expect(corn).toMatch(/grow: sec\(2\),[^]*food: 1,/);
  });

  it.each([
    ['NOTHING=1', '"NOTHING" no existe; hay '],
    ['BEAST.legs=4', '"legs" no existe; hay hp, foodMax'],
    ['BEAST.hp=[1, 2]', '"[1, 2]" no puede sustituir a 240'],
    ['BEAST.foodPerSec=[1, 2]', 'no puede sustituir a [2, 3.2, 4, 4.8]'],
    ['BEAST=3', 'no puede sustituir a {'],
  ])('that mean nothing are refused: %s', (text, message) => {
    expect(() => make(text)).toThrow(message);
  });
});

describe('strategies that play the same games', () => {
  it('are named for each number of players, and one different game is enough', () => {
    const team = (strategy: StrategyName, players: number, ...hashes: string[]): Team => ({
      strategy,
      players,
      games: hashes.map((hash) => ({ ...GAME, hash })),
    });
    const teams = [
      team('adaptativa', 1, 'a', 'b'),
      team('madura', 1, 'a', 'b'),
      team('maiz', 1, 'a', 'c'),
      team('adaptativa', 2, 'a', 'b'),
    ];
    expect(twins(teams)).toEqual([{ players: 1, strategies: ['adaptativa', 'madura'] }]);
  });
});

describe('before and after', SLOW, () => {
  const maker = new VariantMaker(`${LAB}-games`);
  afterAll(() => rmSync(`${LAB}-games`, { recursive: true, force: true }));

  // They moved nothing when the only bots were those of `medio`. All of it is already seen in the first stretch.
  it.for<[string, StrategyName, string, number]>([
    // With half of what each plant gave, less of it is left lying until it is lost. Not always seen with 6 games.
    ['RESTLESS_MULT=1', 'inquieta', 'perdidas', 24],
    ['BEAST.starvingHpPerSec=20', 'sinComida', 'hambre', 6],
    ['BOMB.damage=0', 'calabaza', 'porCalabaza', 6],
  ])('sees %s', TOGETHER, async ([change, strategy, metric, games], { expect }) => {
    const settings = { games, workers: 1, strategies: [strategy], players: [1], stretches: 1 };
    const before = await playAll(settings);
    const after = await playAll({ ...settings, shared: maker.make(readVariants(change)[0]) });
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

  it('says how long they waited only for the games that got to the pass', () => {
    const [team] = teamsWinning({ madura: [50] });
    const finale = { seconds: 45, crowd: 2, most: 9, quiet: 0.5, idle: 0.1, bites: 0, wounds: 0, downs: 0 };
    const stretch = { biome: Biome.Forest, life: 300, seconds: 300, night: 3, passed: true, stop: 40, given: 5 };
    // At one pass they had to wait, and at the next one the night fell at once.
    const waiting = (i: number) => [30 + (i % 4) * 5, 0].map((waited) => ({ ...stretch, waited }));
    const games = team.games.map((game, i) => (i % 2 ? game : { ...game, stretches: waiting(i), finale }));
    expect(measureTeam({ ...team, games }, 'espera').mean).toBeCloseTo(35, 0);
    expect(measureTeam({ ...team, games }, 'finalVacio').mean).toBe(50);
    expect(measureTeam({ ...team, games }, 'parada').mean).toBe(40);
    expect(measureTeam({ ...team, games }, 'entregadas').mean).toBe(5);
    // Nobody got there: it is not 0 s.
    expect(has(team, 'espera')).toBe(false);
    expect(has(team, 'parada')).toBe(false);
    expect(usageTable([team])).toMatch(/espera +- /);
  });

  it('says that a figure changed only when it moves far more than chance would', () => {
    // Half the games `spread` over the mean and half under it: the error of the mean is known.
    const team = (mean: number): Team[] => {
      const [games, spread] = [1000, 10];
      const seconds = (i: number): number => mean + (i % 2 ? spread : -spread);
      return [
        {
          strategy: 'medio',
          players: 1,
          games: Array.from({ length: games }, (_, i) => ({ ...GAME, seconds: seconds(i) })),
        },
      ];
    };
    /** With the difference as so many times its error. */
    const changed = (times: number): boolean =>
      compareVersions(team(300), team(300 + (times * Math.hypot(10, 10)) / Math.sqrt(1000))).find(
        ({ metric }) => metric === 'segundos',
      )!.real;
    // With 1.96, one in twenty of more than a thousand figures would change by chance.
    expect([-4.3, -3.9, 2.5, 3.9, 4.3].map(changed)).toEqual([true, false, false, false, true]);
  });

  it('does not take chance for a change', async () => {
    // With 6 games in each half, chance passes for a change in one out of five comparisons; with 12, in none out of ten.
    const teams = await playAll({ games: 24, workers: 1, strategies: ['guarda'], players: [1], stretches: 1 });
    const [first, second] = [0, 12].map((from) => teams.map((t) => ({ ...t, games: t.games.slice(from, from + 12) })));
    const moves = compareVersions(first, second);
    expect(moves.some((m) => m.change.mean !== 0)).toBe(true);
    expect(moves.filter((m) => m.real)).toEqual([]);
    expect(movesReport(first, second)).toContain(`cambian 0 de ${moves.length} cifras`);
  });
});

// Most of what each one takes is starting.
describe('the command', { ...SLOW, ...TOGETHER }, () => {
  const few = ['--partidas', '5', '--procesos', '1', '--jugadores', '1'];

  it('ends with 1 when the hash is another one, and names both', async ({ expect }) => {
    const { status, stdout } = await command(...few, '--estrategias', 'medio', '--hash', '0123456789ab');
    expect(status).toBe(1);
    expect(stdout).toMatch(/FALLO el hash era 0123456789ab y ahora es [0-9a-f]{12}/);
  });

  it('shows who wins and what they use, and ends with 0', async ({ expect }) => {
    const { status, stdout } = await command(...few, '--estrategias', 'sinComida,sinGranja');
    expect(status).toBe(0);
    expect(stdout).toMatch(/^victorias % +1 jugador/);
    expect(stdout).toMatch(/^por partida +sinComida +sinGranja/m);
    expect(stdout).toMatch(/^hambre +[1-9][\d.]+ ±/m);
  });

  it('ends each game after the stretches that it is told, and judges only what has a band', async ({ expect }) => {
    const { status, stdout } = await command(...few, '--estrategias', 'medio', '--etapas', '1');
    expect(status).toBe(0);
    expect(stdout).toMatch(/^medio .*etapa1/m);
    expect(stdout).not.toMatch(/victorias|etapa2/);
  });

  it('goes through the biomes that it is told, without the bands of the forest', async ({ expect }) => {
    const { status, stdout } = await command(...few, '--estrategias', 'medio', '--bioma', 'volcan');
    expect(status).toBe(0);
    expect(stdout).toMatch(/^Volcán, días +[1-9]/m);
    expect(stdout).toMatch(/^Bosque, días +0 /m);
    expect(stdout).not.toContain('bandas:');
  });

  it('plays every set of numbers, says which one changes nothing and who plays the same, and leaves nothing behind', async ({
    expect,
  }) => {
    // These two lose before the first dawn, and a game of theirs takes a tenth of a whole journey. If the beast starves in
    // the first second, neither has done yet what sets it apart. With one player, there is nobody to revive.
    const starves = 'BEAST.foodPerSec=[999, 999, 999, 999]; BEAST.starvingHpPerSec=999';
    const variants = ['--variante', starves, '--variante', 'PLAYER.reviveRange=25'];
    const { status, stdout } = await command(...few, '--estrategias', 'sinGranja,temeraria', ...variants);
    expect(status).toBe(0);
    const [, header, ...rows] = stdout.split('\n');
    expect(header).toMatch(/^sinGranja +temeraria +números$/);
    expect(rows[0]).toMatch(/^\d+ +\d+ +los de ahora$/);
    expect(rows[1]).toMatch(/^\d+\*? +\d+\*? +BEAST\.foodPerSec=.+=999$/);
    expect(rows[2]).toContain('AVISO: sinGranja y temeraria juegan partidas idénticas con 1 jugador');
    expect(rows[3]).toMatch(/PLAYER\.reviveRange=25 \(ninguna partida cambia\)$/);
    expect(readdirSync('.verify').filter((name) => name.startsWith('variantes-'))).toEqual([]);
  });

  it.for<[string[], string]>([
    [['--cifras', 'otra'], '"otra" no existe; hay victorias'],
    [['--variante', 'BARN=1', '--contra', 'HEAD'], 'no valen con --contra'],
    [['--exacto'], '--exacto solo vale con --variante'],
    [['--partidas', '2'], 'usa un entero de 5 a 2000'],
    [['--procesos', '14'], 'usa un entero de 1 a 3'],
    [['--jugadores', '5'], 'usa un entero de 1 a 4'],
    [['--estrategias', 'otra'], '"otra" no existe; hay adaptativa'],
    [['--dificultad', 'otra'], '"otra" no existe; hay normal, alta'],
    [['--etapas', '4'], 'usa un entero de 1 a 3'],
    [['--etapas', '1', '--contra', 'HEAD'], '--etapas no vale con --contra'],
    [['--bioma', 'otro'], '"otro" no existe; hay bosque, volcan, tierras-heladas, sorteo'],
    [['--hash', 'x'], 'no es un hash'],
    [['--contra', 'nada'], 'no es un commit'],
  ])('rejects %j', async ([args, message], { expect }) => {
    const { status, stderr } = await command(...args);
    expect(status).toBe(1);
    expect(stderr).toContain(message);
  });
});
