import { EnemyKind, Shot, type ShotKind } from '@ce/shared';
import type { DrawnSprite } from './art.ts';

export type SpriteName = DrawnSprite | 'soilWet' | 'px' | 'glow' | 'shadow' | 'ring' | `player${number}` | `d${number}`;

// How each piece of content is drawn. A new one does not compile until it is here, and a crop until art.ts has its
// `ripe` sprite.

export const ENEMY_SPRITE: Readonly<Record<EnemyKind, SpriteName>> = {
  [EnemyKind.Tick]: 'tick',
  [EnemyKind.Wasp]: 'wasp',
  [EnemyKind.Locust]: 'locust',
  [EnemyKind.Corn]: 'corn',
  [EnemyKind.Chili]: 'chili',
  [EnemyKind.Pumpkin]: 'pumpkin',
};

export const SHOT_LOOK: Readonly<Record<ShotKind, { sprite: SpriteName; tint?: number; light?: number }>> = {
  [Shot.Pebble]: { sprite: 'pebble' },
  [Shot.Kernel]: { sprite: 'kernel' },
  [Shot.Bomb]: { sprite: 'bomb' },
  [Shot.Spit]: { sprite: 'spit', light: 0x9dff60 },
  [Shot.EnemyKernel]: { sprite: 'kernel', tint: 0xff9070, light: 0xff7050 },
};
