import {
  BEAST,
  CROPS,
  Ev,
  Guest,
  Leg,
  Stage,
  TICK_RATE,
  computeStats,
  foodOf,
  type CropKind,
  type GameEvent,
  type PlayerStats,
  type Snapshot,
} from '@ce/shared';
import type { Act } from './entities/card.ts';
import { SPICE_THROWN, cardOf } from './entities/events.ts';
import { CROP_CARDS } from './entities/index.ts';
import { inShort } from './input.ts';

/** With one decimal at most, and none if it is not needed. */
export const decimal = (n: number): string => String(Math.round(n * 10) / 10).replace('.', ',');

/** Ticks, in seconds. The number and its unit are never in different lines. */
export const seconds = (ticks: number): string => `${decimal(ticks / TICK_RATE)}\u00a0s`;

/** What is known of the beast when it is given something. */
type Fed = Pick<Snapshot, 'beastHp' | 'haste' | 'leg' | 'tearful' | 'plots'>;
/** And of whoever gives it. */
type Gives = Pick<PlayerStats, 'ration' | 'spice' | 'spicyFood'>;
/** Seconds more that it would hurry. */
const hurries = (crop: CropKind, { haste, leg }: Fed, { spice }: Gives): number =>
  leg === Leg.Road
    ? Math.round(Math.min((CROPS[crop].effect?.haste ?? 0) * spice, BEAST.hasteMax - haste) / TICK_RATE)
    : 0;
/** Life that it would get back. */
const heals = (crop: CropKind, { beastHp }: Fed, { spice }: Gives): number =>
  Math.min((CROPS[crop].effect?.heal ?? 0) * spice, BEAST.hp - beastHp);

/** Seconds more that it would cry. */
const cries = (crop: CropKind, { tearful }: Fed): number =>
  Math.round(Math.min(CROPS[crop].effect?.weeps?.lasts ?? 0, BEAST.tearfulMax - tearful) / TICK_RATE);
/** What its tears would do to the plants: nothing to those under the ice. */
function rains(crop: CropKind, { plots }: Fed): 'riega' | 'hace crecer' | null {
  if (!CROPS[crop].effect?.weeps) return null;
  const has = (stage: number): boolean => plots.some((plot) => plot.stage === stage && !plot.frozen);
  return has(Stage.Dry) ? 'riega' : has(Stage.Growing) ? 'hace crecer' : null;
}

/** Whether most of what it is given is lost, because it does not fit, and it does nothing else to it. */
export function isLost(crop: CropKind, food: number, s: Fed, stats: Gives): boolean {
  if (BEAST.foodMax - food >= foodOf(crop, stats) / 2) return false;
  return hurries(crop, s, stats) <= 0 && heals(crop, s, stats) <= 0 && cries(crop, s) <= 0 && !rains(crop, s);
}

/** Rations that nobody has made bigger, nor seasoned. */
const PLAIN: Gives = { ration: 1, spice: 1, spicyFood: 1 };
/** And those of who throws them. */
const THROWS = computeStats([], Guest.Muleteer);
/**
 * What is seen of an event, when the beast had that food. What it does not want falls off its mouth, once, however big
 * it is: of the rest of it nothing is seen. Without `stats`, somebody else gives it, and nobody knows here how big their
 * rations are.
 */
export function cardSeen(e: GameEvent, food: number, s: Fed | null, stats: Gives | null): Act | null {
  const crop = e.a as CropKind;
  const isMore = e.type === Ev.Feast || e.type === Ev.Spice;
  if (!s || (e.type !== Ev.Feed && !isMore) || !isLost(crop, food, s, stats ?? PLAIN)) return cardOf(e);
  return isMore ? null : CROP_CARDS[crop].refused;
}

/** What is thrown, when it gets to its mouth. Judged by the `food` before the throw: it counts from then on, whatever fills it on the way. */
export function biteOf(e: GameEvent, food: number, s: Fed | null, stats: Parameters<typeof cardSeen>[3]): Act | null {
  const isSpice = e.type === Ev.Spice,
    act = cardSeen(isSpice ? e : { ...e, type: Ev.Feed }, food, s, stats ?? THROWS);
  return act && { ...act, ...(isSpice ? SPICE_THROWN : { show: null }) };
}

/**
 * What a crop would do to the beast now, for whoever can feed it from there with those statistics. Nothing it would not do: it is never
 * healthier than whole, nor in a hurry for longer than it can be.
 */
export function mealText(
  crop: CropKind,
  food: number,
  s: Fed & Pick<Snapshot, 'content'>,
  stats: PlayerStats,
  verb = 'Dar',
): string {
  const { name, effect } = CROPS[crop],
    feeds = foodOf(crop, stats);
  const parts = [`+${decimal(Math.min(feeds, Math.round(BEAST.foodMax - food)))} de comida`];
  if (effect?.haste !== undefined && s.leg !== Leg.Road) parts.push('ya no hace falta que corra');
  else if (effect?.haste !== undefined) {
    const longer = hurries(crop, s, stats);
    parts.push(longer > 0 ? `corre ${longer} s más` : 'ya no puede correr más tiempo');
  }
  if (effect?.heal !== undefined) {
    const life = heals(crop, s, stats);
    parts.push(life > 0 ? `+${life} de vida` : 'no está herida');
  }
  if (effect?.weeps !== undefined) {
    const longer = cries(crop, s),
      calm = Math.round((1 - BEAST.tearfulHunger) * 100),
      rain = rains(crop, s);
    if (rain) parts.push(rain);
    parts.push(
      longer > 0
        ? `${longer}\u00a0s con ${inShort('menos hambre', `un ${calm}% menos de hambre`)}`
        : 'ya no puede llorar más tiempo',
    );
  }
  if (!s.content && food + feeds > BEAST.content) parts.push('la pone contenta');
  return `${verb} ${name.toLowerCase()}: ${parts.join(', ')}`;
}
