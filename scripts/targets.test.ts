import { describe, expect, it } from 'vitest';
import { Biome, Difficulty, ROUTE, biomeOn } from '../packages/shared/src/index.ts';
import type { RunResult } from '../packages/shared/test/run.ts';
import type { StrategyName } from '../packages/shared/test/strategies.ts';
import { playInTurns, split, together } from './equilibrio/batches.ts';
import { teamsWinning } from './equilibrio/invented.ts';
import { gapsTable, placesTable } from './equilibrio/report.ts';
import { playAll, seedOf, type Team } from './equilibrio/run.ts';
import { byOrder, check, type ByBiome } from './equilibrio/targets.ts';

describe('the targets of the journey', () => {
  const four = (won: number): number[] => [won, won, won, won];
  const good = {
    normal: { adaptativa: four(97), medio: [33, 55, 55, 55], aLoMismo: four(30) },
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
    expect(problems({ normal: { medio: [80, 10, 55, 55] } })).toEqual([
      'normal: medio con 1 jugador, victorias 80, y el objetivo es 25-40',
      'normal: medio con 2 jugadores, victorias 10, y el objetivo es 45-75',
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

  it('do not let one order of the biomes be much harder than the other, unless chance explains it', () => {
    /** Won only when the volcano comes before the ice. */
    const lucky = passing({ medio: [100] }).map((team) => ({
      ...team,
      games: team.games.map((game, i) => ({ ...game, won: biomeOn(ROUTE, seedOf(i), 1) === Biome.Volcano })),
    }));
    const { orders, problems: found } = check(new Map([[Difficulty.Hard, lucky]]), new Map([[Biome.Forest, []]]));
    expect(found).toEqual([
      'alta: medio con 1 jugador, victorias, 100 puntos entre un orden de los biomas y el otro, y el tope es 15',
    ]);
    expect(gapsTable(['volcán antes', 'hielo antes'], orders.get(Difficulty.Hard)!, 15)).toMatch(
      /medio +1 jugador +victorias +100 ±\d+ +0 ±\d+ +✗ 100/,
    );
    // Other games have other orders.
    expect(
      byOrder(lucky, 1)
        .get(Biome.Volcano)![0]
        .games.some(({ won }) => !won),
    ).toBe(true);
  });

  it('nor the last stretch depend on which of them it is', () => {
    const last = (biome: number) =>
      passing({ medio: [50] }).map((team) => ({
        ...team,
        games: team.games.map((game, i) => {
          const third = biomeOn(ROUTE, seedOf(i), 2);
          // Only a fifth of them get there.
          const far = i % 5 === 0 ? [{ biome: third, passed: third === biome }] : [];
          return { ...game, stretches: [game.stretches[0], game.stretches[0], ...far] as RunResult['stretches'] };
        }),
      }));
    for (const biome of [Biome.Volcano, Biome.Ice])
      expect(check(new Map([[Difficulty.Normal, last(biome)]]), new Map([[Biome.Forest, []]])).problems).toContain(
        'normal: medio con 1 jugador, etapa3, 100 puntos entre un orden de los biomas y el otro, y el tope es 15',
      );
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
