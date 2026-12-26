import { Crop, type CropKind } from '../src/index.ts';

/** What a team does with the two decisions of the game, and what it leaves undone. */
export interface Policy {
  /** What it plants, in turns, or what is `missing` in the store. Empty: it ignores the farm. */
  plants: readonly CropKind[] | 'missing';
  /** When it harvests. `adapt` waits for the restless plant only while nothing is missing and there is time. */
  harvest: 'adapt' | 'ripe' | 'restless' | 'awaken';
  /** When it shoots a crop: if the enemies in reach are worth it and the beast can spare the food, or at anything. */
  shoot: 'worth' | 'always' | 'never';
  /** Starts feeding the beast below the first number and stops at the second. */
  feed: readonly [from: number, to: number] | null;
  /** Steps back from enemies and dodges the blows it sees coming, not always in time. If not, it goes for them. */
  careful: boolean;
}

export interface Strategy extends Partial<Policy> {
  /** Played by `botInput`, the bot that does not coordinate, instead of by a policy. */
  uncoordinated?: true;
  /**
   * Who loses the connection: `all` of them for 20 s, in the second night, or the `last` one from the first night on,
   * in teams of two or more.
   */
  away?: 'all' | 'last';
}

/** Reads the situation. */
export const ADAPTIVE: Policy = {
  plants: 'missing',
  harvest: 'adapt',
  shoot: 'worth',
  feed: [82, 97],
  careful: true,
};

/**
 * What `pnpm equilibrio` plays, by the name it shows. All but `adaptativa` follow the same rule whatever happens, so none
 * should win more than it does. What they do not say, they do as it does.
 */
export const STRATEGIES = {
  adaptativa: {},
  madura: { harvest: 'ripe' },
  inquieta: { harvest: 'restless' },
  despierta: { harvest: 'awaken' },
  maiz: { plants: [Crop.Corn] },
  chile: { plants: [Crop.Chili] },
  calabaza: { plants: [Crop.Pumpkin] },
  dispara: { shoot: 'always' },
  guarda: { shoot: 'never' },
  sinComida: { feed: null },
  sinGranja: { plants: [] },
  temeraria: { harvest: 'awaken', shoot: 'never', careful: false },
  todosFuera: { away: 'all' },
  faltaUno: { away: 'last' },
  medio: { uncoordinated: true },
} as const satisfies Record<string, Strategy>;

export type StrategyName = keyof typeof STRATEGIES;

/** Whether a team of that size can play it: alone, whoever leaves stops the game. */
export const suits = (strategy: Strategy, players: number): boolean => strategy.away !== 'last' || players > 1;
