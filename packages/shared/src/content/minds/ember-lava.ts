import { PLOTS, Stage } from '../../config.ts';
import { Leg, Phase, type Projectile } from '../../entities.ts';
import type { World } from '../../world.ts';
import { LAVA, isInLava } from '../enemies/ember-lava.ts';
import { Shot } from '../ids.ts';
import { isGrown } from '../../farm.ts';
import { lie } from './lie.ts';
import { richest } from './moves.ts';

// Where the Rescoldo calls the lava, and what it does once it is called.

/** What a boss called goes away with it, and the next stretch starts on firm ground. */
export const isItsNight = ({ leg, phase }: World): boolean => leg === Leg.LastNight && phase === Phase.Playing;

export function openGround(w: World, s: Projectile): void {
  if (!isItsNight(w)) return;
  for (let i = 0; i < w.plots.length; i++)
    if (w.plots[i].stage !== Stage.Empty && isInLava(PLOTS[i], s.x, s.y)) w.scald(i);
  lie(w, Shot.Lava, s, LAVA.lasts, LAVA.damage);
}

export function burn(w: World, { x, y, damage }: Projectile): void {
  if (!isItsNight(w)) return;
  for (const p of w.players.values()) if (isInLava(p.mover, x, y)) w.hurtPlayer(p, damage);
}

export const callLava = (w: World, at: { x: number; y: number }): void =>
  lie(w, Shot.Swell, at, LAVA.warns, LAVA.damage);

/** Where the plants have the most to lose, and there is no lava nor there will be. */
export const besideLava = (w: World, from: { x: number; y: number }): ReturnType<typeof richest> =>
  richest(w, from, isGrown, (at) =>
    w.projectiles.some(({ kind, x, y }) => (kind === Shot.Swell || kind === Shot.Lava) && isInLava(at, x, y)),
  );
