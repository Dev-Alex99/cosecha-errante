import { EnemyKind, SLAM_RADIUS, Shot, type ShotKind, type StateOf } from '@ce/shared';
import type { DrawnSprite } from './art.ts';

export type SpriteName = DrawnSprite | 'soilWet' | 'px' | 'glow' | 'shadow' | 'ring' | `player${number}` | `d${number}`;

// How each piece of content is drawn. A new one does not compile until it is here, and a crop until art.ts has its
// `ripe` sprite.

export interface StateLook {
  /** Its body in this state, if it is not the usual one. */
  sprite?: SpriteName;
  /** How it moves: it hops, shakes before a blow or leans forward. */
  pose: 'walk' | 'warn' | 'lunge';
  /** Radius of the circle that shows where the blow will land. */
  ring?: number;
}

const WALK = { pose: 'walk' } as const;
const WARN = { pose: 'warn' } as const;
const COMMON = { walk: WALK, warn: WARN, strike: WALK };

const ENEMY_LOOK: { readonly [K in EnemyKind]: { sprite: SpriteName; states: Record<StateOf<K>, StateLook> } } = {
  [EnemyKind.Tick]: { sprite: 'tick', states: COMMON },
  [EnemyKind.Wasp]: { sprite: 'wasp', states: COMMON },
  [EnemyKind.Locust]: { sprite: 'locust', states: { ...COMMON, eat: WARN } },
  [EnemyKind.Corn]: { sprite: 'corn', states: COMMON },
  [EnemyKind.Chili]: { sprite: 'chili', states: { walk: WALK, brace: WARN, charge: { pose: 'lunge' } } },
  [EnemyKind.Pumpkin]: {
    sprite: 'pumpkin',
    states: { walk: WALK, raise: { pose: 'warn', ring: SLAM_RADIUS }, slam: WALK },
  },
};

export function enemyLook(kind: EnemyKind, state: string): Required<Pick<StateLook, 'sprite'>> & StateLook {
  const { sprite, states } = ENEMY_LOOK[kind];
  // `onlyKnown` (known.ts) leaves only states of that enemy.
  return { sprite, ...(states as Record<string, StateLook>)[state] };
}

export const SHOT_LOOK: Readonly<Record<ShotKind, { sprite: SpriteName; tint?: number; light?: number }>> = {
  [Shot.Pebble]: { sprite: 'pebble' },
  [Shot.Kernel]: { sprite: 'kernel' },
  [Shot.Bomb]: { sprite: 'bomb' },
  [Shot.Spit]: { sprite: 'spit', light: 0x9dff60 },
  [Shot.EnemyKernel]: { sprite: 'kernel', tint: 0xff9070, light: 0xff7050 },
};
