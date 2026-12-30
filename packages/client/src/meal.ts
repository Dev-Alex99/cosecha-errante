import { BEAST, CROPS, TICK_RATE, type CropKind, type Snapshot } from '@ce/shared';

/**
 * What a crop would do to the beast now, for whoever is next to its mouth. Nothing it would not do: it is never
 * healthier than whole, nor in a hurry for longer than it can be.
 */
export function mealText(
  crop: CropKind,
  food: number,
  { beastHp, haste, content }: Pick<Snapshot, 'beastHp' | 'haste' | 'content'>,
): string {
  const { name, food: feeds, effect } = CROPS[crop];
  const parts = [`+${Math.min(feeds, Math.round(BEAST.foodMax - food))} de comida`];
  if (effect?.haste !== undefined) {
    const seconds = Math.round(Math.min(effect.haste, BEAST.hasteMax - haste) / TICK_RATE);
    parts.push(seconds > 0 ? `corre ${seconds} s más` : 'ya no puede correr más tiempo');
  }
  if (effect?.heal !== undefined) {
    const life = Math.min(effect.heal, BEAST.hp - beastHp);
    parts.push(life > 0 ? `+${life} de vida` : 'no está herida');
  }
  if (!content && food + feeds > BEAST.content) parts.push('la pone contenta');
  return `Dar ${name.toLowerCase()}: ${parts.join(', ')}`;
}
