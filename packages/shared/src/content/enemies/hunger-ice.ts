import { LANTERNS, PLOTS, sec } from '../../config.ts';
import { Leg, Phase } from '../../entities.ts';
import { isWithin } from '../../hypot.ts';
import { angleDiff } from '../../movement.ts';
import type { World } from '../../world.ts';
import type { ShotDef } from '../defs.ts';

// The ice that the White Hunger leaves on the beds, and what a flame melts of it. Where she calls it, and that of the store,
// are in minds/hunger-ice.ts.

export const FROST = {
  /** From its middle to its sides: a whole bed, and a step more around it. */
  rx: 46,
  ry: 23,
  /** Ticks that the ground whitens before it freezes: what there is to harvest a bed, or to cut her breath short. */
  warns: sec(1.9),
  damage: 14,
} as const;

export const isInFrost = (at: { x: number; y: number }, x: number, y: number): boolean =>
  ((at.x - x) / FROST.rx) ** 2 + ((at.y - y) / FROST.ry) ** 2 < 1;

const isAlive = ({ leg, phase }: World): boolean => leg === Leg.LastNight && phase === Phase.Playing;

/** The ground that her breath is about to reach. */
export const frost: ShotDef = {
  predicted: false,
  land(w, { x, y, damage }) {
    if (!isAlive(w)) return;
    for (let i = 0; i < w.plots.length; i++) if (isInFrost(PLOTS[i], x, y)) w.plots[i].frozen = true;
    for (const p of w.players.values()) if (isInFrost(p.mover, x, y)) w.hurtPlayer(p, damage);
  },
};
/** A flame from there melts the ice of what is ahead, and lights the lanterns that she has put out. */
export function warm(w: World, x: number, y: number, aim: number, reach: number, halfAngle: number): void {
  const isWarm = (at: { x: number; y: number }): boolean =>
    isWithin(at.x - x, at.y - y, reach) &&
    (isWithin(at.x - x, at.y - y, 14) || Math.abs(angleDiff(Math.atan2(at.y - y, at.x - x), aim)) < halfAngle);
  for (let i = 0; i < w.plots.length; i++) if (w.plots[i].frozen && isWarm(PLOTS[i])) w.plots[i].frozen = false;
  if (w.dimmed.some((i) => isWarm(LANTERNS[i]))) w.dimmed = w.dimmed.filter((i) => !isWarm(LANTERNS[i]));
}
