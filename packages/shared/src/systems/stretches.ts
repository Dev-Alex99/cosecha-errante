import { ARENA_RX, BEAST, DAY_TICKS, LAST_NIGHT, STOP, STRETCHES } from '../config.ts';
import { Biome, type BiomeId } from '../content/index.ts';
import { Leg } from '../entities.ts';
import { clampToArena } from '../movement.ts';
import { withRelic } from '../village.ts';
import type { World } from '../world.ts';
import { biomeOn } from './biomes.ts';

/** Whether the pass where the beast is, or the one that it walks to, is the last one: the journey ends there. */
export const isLastStretch = ({ stretch }: Pick<World, 'stretch'>): boolean => stretch >= STRETCHES - 1;

/** Which day of its stretch this one is, from 1. That of the village is of none. */
export const dayOfStretch = ({ day, since }: Pick<World, 'day' | 'since'>): number => day - since + 1;

/** Whether it is the day of the village, also while the beast is on its way there. */
export const isStop = ({ leg }: Pick<World, 'leg'>): boolean => leg === Leg.Descent || leg === Leg.Village;

/** All the passes go down to the same valley, and it is a forest. */
const VALLEY: BiomeId = Biome.Forest;

/** Where the beast goes from where it is. Null in the last stretch. */
export const biomeAhead = (w: World): BiomeId | null => {
  if (isLastStretch(w)) return null;
  return isStop(w) ? biomeOn(w.route, w.seed, w.stretch + 1) : VALLEY;
};

/** The last night is over: its boss leaves a relic, and the journey ends or goes down to the village. */
export function outlive(w: World): void {
  w.village = withRelic(w.village, w.biome);
  // Those who have just died are already told: the light finds only the rest.
  w.enemies = w.enemies.filter(({ hp }) => hp > 0);
}

export function goDown(w: World): void {
  w.leg = Leg.Descent;
  w.distance = 0;
  w.overtime = 0;
  w.biome = VALLEY;
  w.beastHp += (BEAST.hp - w.beastHp) * BEAST.rests;
}

/** Another tick of the one that is counting, or none if it is not true any more. */
const countDown = (isTrue: boolean, left: number, from: number): number => (isTrue ? (left || from + 1) - 1 : 0);

/**
 * The day of the village goes on. Whoever is away does not count, and nobody goes before the team has chosen. What the
 * clock jumps because of those who are ready it goes back if they think better of it: the day ends when it always does, or
 * sooner.
 */
export function stepStop(w: World): void {
  if (w.leg === Leg.Descent && w.clock >= STOP.arrives) w.leg = Leg.Village;
  if (w.leg !== Leg.Village || w.choice.length > 0) return;
  const here = [...w.players.values()].filter(({ absent }) => !absent),
    ready = here.filter((p) => p.ready).length;
  const { hurry } = w;
  hurry.most = countDown(ready > here.length / 2, hurry.most, STOP.most);
  hurry.all = countDown(ready > 0 && ready === here.length, hurry.all, STOP.all);
  const clock = w.clock - hurry.jumped,
    ends = [hurry.most, hurry.all].map((left) => (left > 0 ? DAY_TICKS - left : clock));
  w.clock = Math.max(clock, ...ends);
  hurry.jumped = w.clock - clock;
}

/** Tomorrow the beast walks in another land, with all that it had. */
export function setOff(w: World): void {
  w.stretch++;
  w.since = w.day + 1;
  w.leg = Leg.Road;
  w.hurry = { most: 0, all: 0, jumped: 0 };
  w.biome = biomeOn(w.route, w.seed, w.stretch);
  for (const p of w.players.values()) {
    p.ready = false;
    // Whoever was still in the village comes back on its neck.
    clampToArena(p.mover, NECK);
  }
}
/** Units from the edge of the shell. */
const NECK = ARENA_RX / 10;

/** The light of the dawn after a last night is still going over the shell, and the game goes on under it. */
export const isSunrise = (w: World): boolean =>
  w.leg === Leg.Descent && w.clock <= LAST_NIGHT.sunrise.from + LAST_NIGHT.sunrise.lasts;
