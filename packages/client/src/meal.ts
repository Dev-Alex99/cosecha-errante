import { BEAST, CROPS, Leg, TICK_RATE, foodOf, type CropKind, type PlayerStats, type Snapshot } from '@ce/shared';

/** With one decimal at most, and none if it is not needed. */
export const decimal = (n: number): string => String(Math.round(n * 10) / 10).replace('.', ',');

/** Ticks, in seconds. The number and its unit are never in different lines. */
export const seconds = (ticks: number): string => `${decimal(ticks / TICK_RATE)}\u00a0s`;

/**
 * What a crop would do to the beast now, for whoever is next to its mouth with those statistics. Nothing it would not do: it is never
 * healthier than whole, nor in a hurry for longer than it can be.
 */
export function mealText(
  crop: CropKind,
  food: number,
  {
    beastHp,
    haste,
    tearful,
    bristling,
    content,
    leg,
  }: Pick<Snapshot, 'beastHp' | 'haste' | 'tearful' | 'bristling' | 'content' | 'leg'>,
  stats: PlayerStats,
): string {
  const { name, effect } = CROPS[crop],
    feeds = foodOf(crop, stats);
  const parts = [`+${decimal(Math.min(feeds, Math.round(BEAST.foodMax - food)))} de comida`];
  if (effect?.haste !== undefined && leg !== Leg.Road) parts.push('ya no hace falta que corra');
  else if (effect?.haste !== undefined) {
    const longer = Math.round(Math.min(effect.haste, BEAST.hasteMax - haste) / TICK_RATE);
    parts.push(longer > 0 ? `corre ${longer} s más` : 'ya no puede correr más tiempo');
  }
  if (effect?.heal !== undefined) {
    const life = Math.min(effect.heal, BEAST.hp - beastHp);
    parts.push(life > 0 ? `+${life} de vida` : 'no está herida');
  }
  if (effect?.weeps !== undefined) {
    const longer = Math.min(effect.weeps.lasts, BEAST.tearfulMax - tearful);
    parts.push('riega', longer > 0 ? `${seconds(longer)} con la mitad de hambre` : 'ya no puede llorar más tiempo');
  }
  if (effect?.bristles !== undefined) {
    const seconds = Math.round(Math.min(effect.bristles, BEAST.bristlingMax - bristling) / TICK_RATE);
    parts.push(seconds > 0 ? `${seconds} s más con espinas en el corazón` : 'ya no puede tener espinas más tiempo');
  }
  if (!content && food + feeds > BEAST.content) parts.push('la pone contenta');
  return `Dar ${name.toLowerCase()}: ${parts.join(', ')}`;
}
