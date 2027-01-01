import { describe, expect, it } from 'vitest';
import { Biome, Difficulty } from '../packages/shared/src/index.ts';
import type { RunResult } from '../packages/shared/test/run.ts';
import type { StrategyName } from '../packages/shared/test/strategies.ts';
import { playInTurns, split, together } from './equilibrio/batches.ts';
import { teamsWinning } from './equilibrio/invented.ts';
import { gapsTable, placesTable } from './equilibrio/report.ts';
import { playAll, type Team } from './equilibrio/run.ts';
import { difference, estimate } from './equilibrio/stats.ts';
import { APART, LEAST, byOrder, check, playTargets, type ByBiome } from './equilibrio/targets.ts';

describe('the targets of the journey', () => {
  const ALIKE: ReadonlySet<StrategyName> = new Set(['adaptativa', 'medio', 'aLoMismo', 'sinLlevarMaiz', 'madura']);
  const four = (won: number): number[] => [won, won, won, won];
  const good = {
    normal: { adaptativa: four(97), medio: four(92), aLoMismo: [65, 30, 30, 30] },
    hard: { adaptativa: four(60), madura: four(40), faltaUno: four(50) },
    biome: { adaptativa: four(60), medio: four(30) },
  };
  type Wins = Partial<Record<StrategyName, number[]>>;
  /** Teams of which that many out of a hundred pass the first stretch. */
  const passing = (wins: Wins, first = 68): Team[] =>
    teamsWinning(wins).map((team) => ({
      ...team,
      games: team.games.map((game, i) => ({
        ...game,
        stretches: [{ biome: Biome.Forest, passed: i < first } as RunResult['stretches'][number]],
      })),
    }));
  const problems = ({ normal, hard }: { normal?: Wins; hard?: Wins } = {}): string[] => {
    const journeys = new Map([
      [Difficulty.Normal, passing({ ...good.normal, ...normal })],
      [Difficulty.Hard, passing({ ...good.hard, ...hard })],
    ]);
    const biomes: ByBiome = new Map([
      [Biome.Forest, passing(good.biome)],
      [Biome.Volcano, passing(good.biome)],
      [Biome.Ice, passing(good.biome)],
    ]);
    return check(journeys, biomes).problems;
  };

  it('are met when each one is where it should be', () => {
    expect(problems()).toEqual([]);
  });

  it('say which one is not, on both sides and in each difficulty', () => {
    expect(problems({ normal: { medio: [92, 70, 92, 92], aLoMismo: [90, 10, 30, 30] } })).toEqual([
      'normal: medio con 2 jugadores, victorias 70, y el objetivo es 80-100',
      'normal: aLoMismo con 1 jugador, victorias 90, y el objetivo es 50-80',
      'normal: aLoMismo con 2 jugadores, victorias 10, y el objetivo es 20-45',
    ]);
    expect(problems({ hard: { adaptativa: [60, 60, 60, 95] } })).toEqual([
      'alta: adaptativa con 4 jugadores, victorias 95, y el objetivo es 45-75',
    ]);
  });

  it('do not let a fixed rule win more, nor to leave the game', () => {
    expect(problems({ hard: { madura: [98, 40, 40, 40] } })).toEqual([
      'alta: madura gana 38 puntos más que adaptativa con 1 jugador',
    ]);
    expect(problems({ hard: { faltaUno: [50, 98, 50, 50] } })).toEqual([
      'alta: faltaUno, irse de la partida gana 38 puntos más que quedarse, con 2 jugadores',
    ]);
  });

  it('do not let whoever only holds out get past the Queen of the forest', () => {
    const holding = passing({ aguantaReina: [0, 0] }, 58);
    const { problems: found } = check(new Map([[Difficulty.Normal, holding]]), new Map([[Biome.Forest, []]]));
    expect(found).toEqual([
      'normal: aguantaReina con 1 jugador, etapa1 58, y el objetivo es 0-20',
      'normal: aguantaReina con 2 jugadores, etapa1 58, y el objetivo es 0-20',
    ]);
  });

  /** Only that part of the games leaves the first village, half of them to each land, and those that go to the volcano win. */
  const lucky = (leaving: number, staying = 0): Team[] =>
    passing({ medio: [0] }).map((team) => ({
      ...team,
      games: Array.from({ length: leaving + staying }, (_, i) => {
        const game = team.games[i % team.games.length];
        const second = i % 2 === 0 ? Biome.Volcano : Biome.Ice;
        const stretches = [game.stretches[0], { ...game.stretches[0], biome: second }];
        return i < leaving ? { ...game, won: second === Biome.Volcano, stretches } : game;
      }),
    }));

  it('do not let one order of the biomes be much harder than the other, unless chance explains it', () => {
    const { orders, problems: found } = check(new Map([[Difficulty.Hard, lucky(100)]]), new Map([[Biome.Forest, []]]));
    expect(found).toEqual([
      'alta: medio con 1 jugador, desdePueblo, 100 puntos entre un orden de los biomas y el otro, y el tope es 10',
    ]);
    expect(gapsTable(['volcán antes', 'hielo antes'], orders.get(Difficulty.Hard)!, 10)).toMatch(
      /medio +1 jugador +desdePueblo +100 ±\d+ +0 ±\d+ +✗ 100/,
    );
  });

  it('nor hide it behind those that never leave the first village, which have no order', () => {
    const { orders } = check(new Map([[Difficulty.Normal, lucky(100, 300)]]), new Map([[Biome.Forest, []]]));
    expect(orders.get(Difficulty.Normal)).toMatchObject([{ metric: 'desdePueblo', apart: { mean: 100 } }]);
    expect(byOrder(lucky(20, 80)).get(Biome.Ice)![0].games).toHaveLength(10);
  });

  it('nor judge it with a few games: that is neither good nor bad, and the table says so', () => {
    const judged = (leaving: number) =>
      check(new Map([[Difficulty.Hard, lucky(leaving, 100)]]), new Map([[Biome.Forest, []]]));
    const enough = 2 * LEAST;
    expect(judged(enough).problems).toHaveLength(1);
    expect(judged(enough).untold).toEqual([]);
    for (const [leaving, seen] of [
      [enough - 1, `${LEAST} y ${LEAST - 1}`],
      [1, '1 y 0'],
      [0, '0 y 0'],
    ] as const) {
      const { problems: found, untold, orders } = judged(leaving);
      expect(found).toEqual([]);
      expect(untold).toEqual([
        `alta: medio con 1 jugador, desdePueblo, un orden de los biomas contra el otro: ${seen}`,
      ]);
      expect(gapsTable(['volcán antes', 'hielo antes'], orders.get(Difficulty.Hard)!, 10)).toContain(
        `sin datos suficientes (${seen})`,
      );
    }
  });

  it('ask for as many games as it takes for chance to explain no more than twice the limit', () => {
    const halves = (games: number) =>
      estimate(
        Array.from({ length: games }, (_, i) => (i % 2) * 100),
        true,
      );
    const margin = (games: number): number => difference(halves(games), halves(games)).high;
    expect(margin(LEAST)).toBeLessThan(2 * APART);
    expect(margin(LEAST - 6)).toBeGreaterThan(2 * APART);
  });

  it('take more games from whoever tells them apart in each difficulty, and from the crops that are carried', async () => {
    const asked: string[] = [];
    await playTargets(
      { games: 8, workers: 1 },
      async ({ strategies, difficulty = Difficulty.Normal, games, route }) => {
        if (route === undefined)
          for (const name of strategies!) if (ALIKE.has(name)) asked.push(`${name} ${difficulty} ${games}`);
        return [];
      },
    );
    expect(asked.toSorted()).toEqual([
      'aLoMismo 0 40',
      'aLoMismo 1 8',
      'adaptativa 0 8',
      'adaptativa 1 40',
      'madura 1 2',
      'medio 0 8',
      'medio 1 8',
      'sinLlevarMaiz 1 8',
    ]);
  });

  it('only tell how a whole journey through one biome is, also in its first stretch', () => {
    const teams = (won: number, first: number) => passing({ medio: [won] }, first);
    const biomes: ByBiome = new Map([
      [Biome.Forest, teams(50, 90)],
      [Biome.Volcano, teams(90, 90)],
      [Biome.Ice, teams(10, 20)],
    ]);
    const { alone, problems: found } = check(new Map(), biomes);
    expect(found).toEqual([]);
    expect(alone).toMatchObject([
      { strategy: 'medio', players: 1, metric: 'victorias', apart: { mean: 80 } },
      { metric: 'etapa1', apart: { mean: 70 } },
    ]);
  });

  it('come with what is passed in each place and biome', () => {
    const [team] = passing({ medio: [100] });
    const stretch = (biome: number, passed: boolean) => ({ biome, passed }) as RunResult['stretches'][number];
    const games = team.games.map((game, i) => ({
      ...game,
      stretches: [stretch(Biome.Forest, true), stretch(i < 50 ? Biome.Volcano : Biome.Ice, i < 50)],
    }));
    expect(placesTable([{ ...team, games }])).toMatch(
      /medio +1 jugador +100 ±\d+ \(100\) +100 ±\d+ \(50\) +0 ±\d+ \(50\) +- +-/,
    );
  });
});

describe('the goes in which they are measured', () => {
  it('cover every game once, and none has too many', () => {
    expect(split(200, 12, 1000)).toEqual([
      { from: 0, games: 83 },
      { from: 83, games: 83 },
      { from: 166, games: 34 },
    ]);
    expect(split(3, 5000, 1000)).toHaveLength(3);
  });

  it('put together the games of each team', () => {
    const [one, two] = [teamsWinning({ medio: [100, 0] }), teamsWinning({ medio: [0, 100] })];
    expect(together([one, two]).map(({ games }) => games.filter(({ won }) => won).length)).toEqual([100, 100]);
  });

  it('play the same games as all of them at once', { timeout: 30_000 }, async () => {
    const settings = { games: 3, workers: 1, strategies: ['sinGranja'], players: [1] } as const;
    const all = await playAll(settings);
    const goes = [await playAll({ ...settings, games: 2 }), await playAll({ ...settings, games: 1, from: 2 })];
    expect(together(goes)).toEqual(all);
    expect(await playInTurns(settings)).toEqual(all);
  });
});
