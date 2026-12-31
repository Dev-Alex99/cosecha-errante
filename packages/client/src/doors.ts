import {
  BUILDINGS,
  CROPS,
  asked,
  isCrop,
  wanted,
  worksOf,
  type BuildingId,
  type CropKind,
  type Village,
} from '@ce/shared';
import { keyName } from './input.ts';

const LIST = new Intl.ListFormat('es');

/** What the next level still needs, as somebody would say it. */
function missing(village: Village, id: BuildingId): string {
  const { level, relic } = worksOf(village, id);
  const parts = Object.keys(BUILDINGS[id].levels[level].needs)
    .map(Number)
    .filter(isCrop)
    .flatMap((crop) => {
      const { needs, has } = asked(village, id, crop);
      return has < needs ? `${needs - has} de ${CROPS[crop].name.toLowerCase()}` : [];
    });
  if (!relic) parts.push('la reliquia de un jefe');
  return LIST.format(parts);
}

/** At the door of a building, with that crop in the hand and that store: what the interact key does and what it is for. */
export function doorText(village: Village, id: BuildingId, crop: CropKind, stock: readonly number[]): string {
  const { name, levels } = BUILDINGS[id],
    { level } = worksOf(village, id);
  if (levels.length === 0) return `${name} en ruinas: todavía nadie sabe levantarlo`;
  if (level >= levels.length) return `${name} terminado: +${levels.length} de almacén en cada viaje`;
  const wants = wanted(village, id, crop);
  const does =
    wants === 'relic'
      ? 'Entregar la reliquia'
      : wants === 'crop' && stock[crop] > 0
        ? `Entregar ${CROPS[crop].name.toLowerCase()}`
        : null;
  const needs = `${name} ${level + 1} de ${levels.length}: falta ${missing(village, id)}`;
  return does ? `${keyName('interact')} · ${does} · ${needs}` : needs;
}

/** That this player has seen enough of the village, or that they are not in a hurry. `ready` of those `here` are. */
export function readyText(mine: boolean, ready: number, here: number): string {
  const key = keyName('ready');
  if (here <= 1) return mine ? 'La bestia se levanta' : `${key} · Seguir el viaje`;
  return `${key} · ${mine ? 'Quedarse' : 'Seguir el viaje'} (${ready} de ${here})`;
}
