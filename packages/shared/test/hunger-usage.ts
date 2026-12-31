import { DT, type Enemy, type World } from '../src/index.ts';
import { isHunger } from './hunger.ts';

/** The fight with the White Hunger. */
export interface HungerFight {
  /** Seconds from when it comes until it falls. Null if it does not. */
  seconds: number | null;
  /** Of them, those that the frost and the blizzard lasted. */
  frost: number;
  blizzard: number;
  /** Times that its breath was cut short, and that something found it in the snow. */
  cut: number;
  found: number;
  /** Plots that it froze, and units of the store that it ate. */
  frozen: number;
  eaten: number;
  /** Seconds that each plot under the ice waited, added up. */
  waited: number;
  /** Of all its life, from 0 to 1: what the awakened plants took from it. */
  plants: number;
}

/** What is to be called after each tick. `usage` keeps the fight, once there is one. */
export function watchHunger(w: World, usage: { hunger: HungerFight | null }): () => void {
  let last: Pick<Enemy, 'state'> | null = null,
    ticks = 0,
    ice = 0,
    iced = 0;
  return () => {
    const now = w.enemies.find(isHunger);
    if (now) {
      // With more than one in a journey, the last one.
      if (!last) [usage.hunger, ticks, ice, iced] = [null, 0, 0, 0];
      const fight = (usage.hunger ??= {
        seconds: null,
        frost: 0,
        blizzard: 0,
        cut: 0,
        found: 0,
        frozen: 0,
        eaten: 0,
        waited: 0,
        plants: 0,
      });
      ticks++;
      if (now.brood < 3) fight.frost += DT;
      else if (now.brood < 6) fight.blizzard += DT;
      const starts = (state: string): boolean => now.state === state && last?.state !== state;
      if (starts('choke') || starts('retch')) fight.cut++;
      if (starts('bared')) fight.found++;
      if (starts('gorge')) fight.eaten += iced;
      let frozen = 0;
      for (const plot of w.plots) if (plot.frozen) frozen++;
      fight.frozen += Math.max(0, frozen - ice);
      fight.waited += frozen * DT;
      ice = frozen;
      iced = w.iced.reduce((a, b) => a + b);
    } else if (last && usage.hunger) usage.hunger.seconds = ticks * DT;
    last = now ? { state: now.state } : null;
  };
}
