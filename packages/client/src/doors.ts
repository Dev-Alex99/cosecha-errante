import { BUILDINGS, CROPS, wanted, worksOf, type BuildingId, type CropKind, type Village } from '@ce/shared';
import { keyName } from './input.ts';

/**
 * At the door of a building, with that crop in the hand and that store: what the interact key does, or why it does
 * nothing. What it still needs is on its boards: see `WANTS`.
 */
export function doorText(village: Village, id: BuildingId, crop: CropKind, stock: readonly number[]): string {
  const { name, levels } = BUILDINGS[id],
    { level } = worksOf(village, id);
  if (levels.length === 0) return `${name} en ruinas: todavía nadie sabe levantarlo`;
  if (level >= levels.length) return `${name} terminado: +${levels.length} de almacén en cada viaje`;
  const wants = wanted(village, id, crop),
    what = CROPS[crop].name.toLowerCase();
  if (wants === 'relic') return `${keyName('interact')} · Entregar la reliquia`;
  if (wants === null) return `${name}: ya no le falta ${what}`;
  return stock[crop] > 0 ? `${keyName('interact')} · Entregar ${what}` : `No queda ${what}`;
}

/** That this player has seen enough of the village, or that they are not in a hurry. `ready` of those `here` are. */
export function readyText(mine: boolean, ready: number, here: number): string {
  const key = keyName('ready');
  if (here <= 1) return mine ? 'La bestia se levanta' : `${key} · Seguir el viaje`;
  return `${key} · ${mine ? 'Quedarse' : 'Seguir el viaje'} (${ready} de ${here})`;
}
