import type { World } from '../../world.ts';
import { LAVA, isInLava, lie } from '../enemies/ember-lava.ts';
import { Shot } from '../ids.ts';
import { isGrown } from '../../farm.ts';
import { richest } from './moves.ts';

// Where the Rescoldo calls the lava. What it does once it is called is in enemies/ember-lava.ts.

export const callLava = (w: World, { x, y }: { x: number; y: number }): void => lie(w, Shot.Swell, x, y, LAVA.warns);

/** Where the plants have the most to lose, and there is no lava nor there will be. */
export const besideLava = (w: World, from: { x: number; y: number }): ReturnType<typeof richest> =>
  richest(w, from, isGrown, (at) =>
    w.projectiles.some(({ kind, x, y }) => (kind === Shot.Swell || kind === Shot.Lava) && isInLava(at, x, y)),
  );
