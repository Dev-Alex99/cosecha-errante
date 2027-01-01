import { BEAST, DAY_TICKS, DT, NIGHT_TICKS, STRETCHES, TICK_RATE, WAY, forTeam } from './config.ts';
import { Boss, type BossKind } from './content/ids.ts';
import { Leg, Phase } from './entities.ts';
import type { World } from './world.ts';

// Where the beast is in its journey, and where it will be, asked on the server and in the client.

/** Whether the pass where the beast is, or the one that it walks to, is the last one: the journey ends there. */
export const isLastStretch = ({ stretch }: Pick<World, 'stretch'>): boolean => stretch >= STRETCHES - 1;

/** Which day of its stretch this one is, from 1. That of the village is of none. */
export const dayOfStretch = ({ day, since }: Pick<World, 'day' | 'since'>): number => day - since + 1;

/** Whether it is the day of the village, also while the beast is on its way there. */
export const isStop = ({ leg }: Pick<World, 'leg'>): boolean => leg === Leg.Descent || leg === Leg.Village;

/** Whether there is time to look at something else: at the village, or by day on the way. */
export const isQuiet = (s: Pick<World, 'leg' | 'night'>): boolean => isStop(s) || (s.leg === Leg.Road && !s.night);

/** The first steps on the way to the village: from here on, nobody is on the shell. */
const AWAY = WAY.from.x + 6;
/**
 * Whether the beast watches over what is ripe, which then waits as it is: everyone who could tend it is at the village. It is
 * over as soon as one of them steps on the shell again.
 */
export function isVigil(leg: Leg, players: readonly { x: number; absent: boolean; downed: boolean }[]): boolean {
  if (leg !== Leg.Village) return false;
  const here = players.filter(({ absent, downed }) => !absent && !downed);
  return here.length > 0 && here.every(({ x }) => x > AWAY);
}

/** Won or lost: only another journey goes on from here. */
export const isOver = ({ phase }: Pick<World, 'phase'>): boolean => phase === Phase.Won || phase === Phase.Lost;

/** Food per second. */
export const hunger = (players: number): number => forTeam(BEAST.foodPerSec, players);

/** Ticks until the next night falls. `clock` is those since dawn or since nightfall. */
export const untilNightfall = (night: boolean, clock: number): number => (night ? NIGHT_TICKS : 0) + DAY_TICKS - clock;

/**
 * How far along the journey it will be after those ticks, if nobody gives it anything that makes it go faster but it does
 * not run out of food: its haste ends, and so does being well fed. The interface marks it on the bar of the journey.
 */
export function atNightfall(
  distance: number,
  { food, haste, tearful }: Pick<World, 'food' | 'haste' | 'tearful'>,
  players: number,
  ticks: number,
): number {
  if (food <= 0) return distance;
  const hurries = Math.min(ticks, haste),
    // Its tears only keep it well fed for longer if it already is.
    rich = Math.max(0, food - BEAST.wellFed),
    eats = (rich / hunger(players)) * TICK_RATE,
    trots = Math.min(ticks, eats / BEAST.tearfulHunger, eats + tearful * (1 - BEAST.tearfulHunger));
  const hasty = BEAST.hasteSpeed - 1,
    fed = BEAST.wellFedSpeed - 1;
  // While both last, one multiplies the other.
  return distance + (ticks + hasty * hurries + fed * trots + hasty * fed * Math.min(hurries, trots)) * DT;
}

/**
 * Who waits at the end of a stretch, in the order in which they come. `boss`: that of its biome. She who fled comes back
 * where the journey ends, and there she does not come twice.
 */
export function waiting(boss: BossKind | null, isLast: boolean): readonly BossKind[] {
  const own = boss === null || (isLast && boss === Boss.NestQueen) ? [] : [boss];
  return isLast ? [...own, Boss.LastQueen] : own;
}
