import { BEAST, LAST_NIGHT, STRETCHES } from '../config.ts';
import { Leg } from '../entities.ts';
import type { World } from '../world.ts';
import { biomeOn } from './biomes.ts';

/** Whether the pass where the beast is, or the one that it walks to, is the last one: the journey ends there. */
export const isLastStretch = ({ stretch }: Pick<World, 'stretch'>): boolean => stretch >= STRETCHES - 1;

/** Which day of its stretch this one is, from 1. */
export const dayOfStretch = ({ day, since }: Pick<World, 'day' | 'since'>): number => day - since + 1;

/** The last night is over and the journey goes on: tomorrow the beast walks in another land, with all that it had. */
export function crossPass(w: World): void {
  w.stretch++;
  w.since = w.day + 1;
  w.leg = Leg.Road;
  w.distance = 0;
  w.overtime = 0;
  w.biome = biomeOn(w.route, w.seed, w.stretch);
  w.beastHp = Math.min(BEAST.hp, w.beastHp + BEAST.rests);
  // Those who have just died are already told: the light finds only the rest.
  w.enemies = w.enemies.filter(({ hp }) => hp > 0);
}

/** The light of the dawn after a last night is still going over the shell, and the game goes on under it. */
export const isSunrise = (w: World): boolean =>
  w.stretch > 0 && w.day === w.since && !w.night && w.clock <= LAST_NIGHT.sunrise.from + LAST_NIGHT.sunrise.lasts;
