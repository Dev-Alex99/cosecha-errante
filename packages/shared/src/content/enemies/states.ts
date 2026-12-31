import type { EnemyState } from '../defs.ts';

// The states that several enemies share. What they do in them is in minds/moves.ts.

/** The states `bite`, `attackHeart` and `shootFrom` go through: whoever uses them declares these. */
export const COMMON = {
  walk: {},
  /** People see the blow coming. It lands on the last tick. */
  warn: { ticks: 12 },
  /** Right after the blow, whether it hit or not. It already walks: only its looks are different. */
  strike: { ticks: 9 },
} as const satisfies Record<string, EnemyState>;
export type Common = keyof typeof COMMON;

/** The states `goLoose` goes through: every awakened plant declares them. */
export const LOOSE = {
  /** On its way to the heart. */
  loose: {},
  /** It warns, and bites on the last tick. */
  gnaw: { ticks: COMMON.warn.ticks },
} as const satisfies Record<string, EnemyState>;
export type Loose = keyof typeof LOOSE;
