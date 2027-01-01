import { Biome, Difficulty, type BiomeId } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Bands } from './bands.ts';
import { TRIOS, alarms, contest, judge, measureTeam, type Row } from './compare.ts';
import { metricDef, type Metric } from './metrics.ts';
import { loadStrategies, playAll, type Play, type Settings, type Team } from './run.ts';
import { difference, type Estimate } from './stats.ts';

/** Whoever only holds out in front of the Queen of the forest, or never aims at her, must not get past her. */
const OUTLASTS: Bands = {
  aguantaReina: Array.from({ length: 4 }, () => ({ etapa1: [0, 20] as const })),
  ignoraReina: Array.from({ length: 4 }, () => ({ etapa1: [0, 10] as const })),
};
/**
 * What the whole journey should be like, agreed in the issues #159 and #141. The bands say that the game has moved; these,
 * where it should be. `pnpm objetivos` measures all of them at once, and no other command looks at them.
 *
 * Those of `medio` and `aLoMismo` in the normal difficulty changed in the issue #287, and the game did not: their bots were
 * wrong and lost far more than somebody who plays like them, so the former figures (25-40 and 45-75 for `medio`, 10 or more
 * for a team of beginners) asked for a game that was never the one being played. Whoever owns it had just found the normal
 * one right, and almost easy. Whoever already plays well has the hard one.
 */
export const TARGETS: Readonly<Record<Difficulty, Bands>> = {
  [Difficulty.Normal]: {
    adaptativa: Array.from({ length: 4 }, () => ({ victorias: [90, 100] as const })),
    medio: Array.from({ length: 4 }, () => ({ victorias: [80, 100] as const })),
    // Nobody tells them what to do, and the more they are, the more of them go to the same place.
    aLoMismo: [{ victorias: [50, 80] }, ...Array.from({ length: 3 }, () => ({ victorias: [20, 45] as const }))],
    ...OUTLASTS,
  },
  [Difficulty.Hard]: { adaptativa: Array.from({ length: 4 }, () => ({ victorias: [45, 75] as const })), ...OUTLASTS },
};

/**
 * How far apart a team may be from one order of the biomes to the other, in points. Only the games that leave the first
 * village count, because nobody has an order before it: the difference would hide behind all those that never get there.
 */
export const APART = 10;
/**
 * Games that each order needs to be judged. With these, chance alone explains up to 19 points between two of them, not even
 * twice the limit; with five against three, which is what was being judged, more than 50.
 */
export const LEAST = 50;
/** Times as many games as the rest for those whose orders are looked at. With 200, chance alone explains 17 points. */
const MORE = 5;
/** Who tells whether an order is easier in each difficulty: in the other one, almost all of theirs end the same. */
const TELLS = { [Difficulty.Normal]: 'aLoMismo', [Difficulty.Hard]: 'adaptativa' } as const satisfies Record<
  Difficulty,
  StrategyName
>;
/** Those that are compared, and those that leave the game, which must never be better than to stay. */
const ALIKE = ['adaptativa', 'medio', 'aLoMismo'] as const satisfies StrategyName[];
const LEAVE = ['todosFuera', 'faltaUno'] as const satisfies StrategyName[];

/** Teams that only differ in where they walk: in a whole journey through that biome, or in one that has it second. */
export type ByBiome = ReadonlyMap<BiomeId, readonly Team[]>;

export interface Gap {
  strategy: StrategyName;
  players: number;
  metric: Metric;
  /** How many games tell it, and what they say, for each biome of the map. Null: there are none. */
  games: number[];
  shares: (Estimate | null)[];
  /** Points from the lowest to the highest. Null if any of them has less than `LEAST` games: nothing can be said. */
  apart: Estimate | null;
}

/**
 * The same teams with only the games of each order: the forest is always first, so the second biome tells it. Those that
 * never get to it are in none.
 */
export function byOrder(teams: readonly Team[]): ByBiome {
  const seconds = Object.values(Biome).filter((biome) => biome !== Biome.Forest);
  return new Map(
    seconds.map((biome) => [
      biome,
      teams.map((team) => ({
        ...team,
        games: team.games.filter(({ stretches }) => stretches[1]?.biome === biome),
      })),
    ]),
  );
}

export function gaps(biomes: ByBiome, metrics: readonly Metric[]): Gap[] {
  const [first] = biomes.values();
  return first
    .filter(({ strategy }) => (ALIKE as readonly StrategyName[]).includes(strategy))
    .flatMap(({ strategy, players }) => {
      const same = [...biomes.values()].map((teams) =>
        teams.find((t) => t.strategy === strategy && t.players === players)!,
      );
      return metrics.map((metric) => {
        const { read } = metricDef(metric);
        const games = same.map((team) => team.games.filter((game) => read(game) !== null).length);
        const shares = same.map((team, i) => (games[i] === 0 ? null : measureTeam(team, metric)));
        const sorted = shares.filter((share) => share !== null).toSorted((a, b) => a.mean - b.mean);
        const apart = Math.min(...games) < LEAST ? null : difference(sorted[0], sorted.at(-1)!);
        return { strategy, players, metric, games, shares, apart };
      });
    });
}

const who = (players: number): string => `con ${players} ${players === 1 ? 'jugador' : 'jugadores'}`;

export interface Findings {
  /** What each difficulty gives, against its targets. */
  rows: ReadonlyMap<Difficulty, Row[]>;
  /** Between the two orders of the biomes, in each difficulty. */
  orders: ReadonlyMap<Difficulty, Gap[]>;
  /**
   * Between whole journeys through a single biome. Nobody plays one, so it has no target: it tells which biome to look
   * at. Who never ends the journey is the same in all of them, and only the first stretch tells anything.
   */
  alone: Gap[];
  /** In words. None: the game is where it should be. */
  problems: string[];
  /** What could not be judged, in words. It is neither good nor bad. */
  untold: string[];
}

export function check(journeys: ReadonlyMap<Difficulty, readonly Team[]>, biomes: ByBiome): Findings {
  const rows = new Map([...journeys].map(([difficulty, teams]) => [difficulty, judge(teams, TARGETS[difficulty])]));
  const orders = new Map(
    [...journeys].map(([difficulty, teams]) => [difficulty, gaps(byOrder(teams), ['desdePueblo'])]),
  );
  const names = { [Difficulty.Normal]: 'normal', [Difficulty.Hard]: 'alta' };
  const problems = [
    ...[...rows].flatMap(([difficulty, all]) =>
      all
        .filter(({ ok }) => !ok)
        .map(
          ({ strategy, players, metric, mean, band }) =>
            `${names[difficulty]}: ${strategy} ${who(players)}, ${metric} ${Math.round(mean)}, y el objetivo es ${band!.join('-')}`,
        ),
    ),
    ...[...journeys].flatMap(([difficulty, teams]) => alarms(teams).map((text) => `${names[difficulty]}: ${text}`)),
    ...[...orders].flatMap(([difficulty, all]) =>
      all
        .filter(({ apart }) => apart && apart.low > APART)
        .map(
          ({ strategy, players, metric, apart }) =>
            `${names[difficulty]}: ${strategy} ${who(players)}, ${metric}, ${Math.round(apart!.mean)} puntos entre un orden de los biomas y el otro, y el tope es ${APART}`,
        ),
    ),
    ...[...journeys].flatMap(([difficulty, teams]) =>
      contest(teams)
        .filter(({ strategy, verdict }) => (LEAVE as readonly StrategyName[]).includes(strategy) && verdict === 'more')
        .map(
          ({ strategy, players, lead }) =>
            `${names[difficulty]}: ${strategy}, irse de la partida gana ${Math.round(lead.mean)} puntos más que quedarse, ${who(players)}`,
        ),
    ),
  ];
  const untold = [...orders].flatMap(([difficulty, all]) =>
    all
      .filter(({ apart }) => !apart)
      .map(
        ({ strategy, players, metric, games }) =>
          `${names[difficulty]}: ${strategy} ${who(players)}, ${metric}, un orden de los biomas contra el otro: ${games.join(' y ')}`,
      ),
  );
  return { rows, orders, alone: gaps(biomes, ['victorias', 'etapa1']), problems, untold };
}

/**
 * All that `check` needs. Whoever tells the orders apart plays more games than anybody. The rules only play in the hard
 * difficulty, which is where they show. They are most of the teams, so they play a quarter of the games, and half of them
 * those that walk through a single biome: all of them would keep the machine busy for half an hour. The crops that are
 * carried play all of them: with a quarter, chance alone explains 13 points in one size.
 */
export async function playTargets(
  settings: Pick<Settings, 'games' | 'workers' | 'seed' | 'shared'>,
  play: Play = playAll,
): Promise<{ journeys: Map<Difficulty, Team[]>; biomes: Map<BiomeId, Team[]> }> {
  const difficulty = Difficulty.Hard;
  const part = (share: number): number => Math.ceil(settings.games * share);
  const { STRATEGIES, ASKED } = await loadStrategies(settings.shared);
  const everybody = (Object.keys(STRATEGIES) as StrategyName[]).filter((name) => !ASKED.includes(name));
  const rules = everybody.filter((name) => !(ALIKE as readonly StrategyName[]).includes(name) && !TRIOS.includes(name));
  const normal = Object.keys(TARGETS[Difficulty.Normal]) as StrategyName[];
  const compared = async (of: Difficulty, strategies: readonly StrategyName[]): Promise<Team[]> => [
    ...(await play({ ...settings, difficulty: of, strategies: [TELLS[of]], games: part(MORE) })),
    ...(await play({ ...settings, difficulty: of, strategies: strategies.filter((name) => name !== TELLS[of]) })),
  ];
  const journeys = new Map([
    [Difficulty.Normal, await compared(Difficulty.Normal, normal)],
    [
      difficulty,
      [
        ...(await compared(difficulty, [...ALIKE, ...TRIOS])),
        ...(await play({ ...settings, difficulty, strategies: rules, games: part(1 / 4) })),
      ],
    ],
  ]);
  const biomes = new Map<BiomeId, Team[]>();
  for (const route of Object.values(Biome))
    biomes.set(route, await play({ ...settings, route, difficulty, strategies: ALIKE, games: part(1 / 2) }));
  return { journeys, biomes };
}
