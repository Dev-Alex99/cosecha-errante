import { BED_PLOTS, PLOTS, Stage } from '../../config.ts';
import type { World } from '../../world.ts';
import { LAVA, isInLava, lie } from '../enemies/ember-lava.ts';
import { Shot } from '../ids.ts';

// Where the Rescoldo calls the lava. What it does once it is called is in enemies/ember-lava.ts.

export const callLava = (w: World, { x, y }: { x: number; y: number }): void => lie(w, Shot.Swell, x, y, LAVA.warns);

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
