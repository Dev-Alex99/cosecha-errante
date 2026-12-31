import { BED_PLOTS, PLOTS, Stage, sec } from '../../config.ts';
import { Leg, NO_OWNER, Phase } from '../../entities.ts';
import type { World } from '../../world.ts';
import type { ShotDef } from '../defs.ts';
import { Shot } from '../ids.ts';

// The lava that the Rescoldo calls. It comes up from under the shell, always in the same place where the ground opened.

export const LAVA = {
  /** From its middle to its sides: a whole bed, and a step more around it. */
  rx: 44,
  ry: 21,
  /** Ticks that the ground swells before it opens: what there is to harvest a bed and get out. */
  warns: sec(3),
  /** Ticks that the lava stays, and what it does to whoever stands in it, which is not more often than any other blow. */
  lasts: sec(4),
  damage: 9,
} as const;

/** Whether somebody there would burn in the one that has come up, or will, around (x, y). */
export const isInLava = (at: { x: number; y: number }, x: number, y: number, margin = 0): boolean =>
  ((at.x - x) / (LAVA.rx + margin)) ** 2 + ((at.y - y) / (LAVA.ry + margin)) ** 2 < 1;

/** What it called goes away with it, and the next stretch starts on firm ground. */
const isAlive = ({ leg, phase }: World): boolean => leg === Leg.LastNight && phase === Phase.Playing;

function lie(w: World, kind: typeof Shot.Swell | typeof Shot.Lava, x: number, y: number, life: number): void {
  w.launch({ kind, owner: NO_OWNER, x, y, vx: 0, vy: 0, life, damage: LAVA.damage, hits: 1 });
}
export const callLava = (w: World, { x, y }: { x: number; y: number }): void => lie(w, Shot.Swell, x, y, LAVA.warns);

/** The ground that is about to open. */
export const swell: ShotDef = {
  predicted: false,
  land(w, { x, y }) {
    if (!isAlive(w)) return;
    for (let i = 0; i < w.plots.length; i++)
      if (w.plots[i].stage !== Stage.Empty && isInLava(PLOTS[i], x, y)) w.scald(i);
    lie(w, Shot.Lava, x, y, LAVA.lasts);
  },
};

export const lava: ShotDef = {
  predicted: false,
  stays(w, { x, y, damage }) {
    if (!isAlive(w)) return;
    for (const p of w.players.values()) if (isInLava(p.mover, x, y)) w.hurtPlayer(p, damage);
  },
};

/** There is or there will be lava there. */
const isTaken = (w: World, bed: number): boolean =>
  w.projectiles.some(({ kind, x, y }) => (kind === Shot.Swell || kind === Shot.Lava) && isInLava(middleOf(bed), x, y));
export const middleOf = (bed: number): { x: number; y: number } => PLOTS[bed * BED_PLOTS + 1];

/** The bed that has the most to lose, or -1: what has grown counts for twice as much. The nearest one of those alike. */
export function richest(w: World, x: number, y: number): number {
  let best = -1,
    most = 0;
  for (let bed = 0; bed < w.plots.length / BED_PLOTS; bed++) {
    let worth = 0;
    for (let i = bed * BED_PLOTS; i < (bed + 1) * BED_PLOTS; i++)
      if (w.plots[i].stage !== Stage.Empty) worth += w.isGrown(i) ? 2 : 1;
    if (worth === 0 || isTaken(w, bed)) continue;
    const at = middleOf(bed),
      // Less than what one plant is worth: distance only decides between those alike.
      far = Math.abs(at.x - x) + Math.abs(at.y - y);
    worth += 1 - far / 1200;
    if (worth > most) [most, best] = [worth, bed];
  }
  return best;
}
