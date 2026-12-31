import { BUILDINGS, Building, CROPS, wanted, worksOf, type BuildingId, type CropKind, type Village } from '@ce/shared';
import { keyName } from './input.ts';

/** What each one gives in every journey, once it is finished. */
const GIVES: Readonly<Partial<Record<BuildingId, string>>> = {
  [Building.Granary]: `+${BUILDINGS[Building.Granary].levels.length} de almacén en cada viaje`,
  [Building.Workshop]: 'cada quien lleva una sola de sus mejoras',
  [Building.Seedhouse]: 'antes de zarpar se elige qué semillas llevar',
  [Building.Lookout]: 'desde el primer pueblo se elige adónde ir',
  [Building.Inn]: 'en la sala, cada quien elige con quién va',
};

/**
 * At the door of a building, with that crop in the hand and that store: what the interact key does, or why it does
 * nothing. What it still needs is on its boards: see `WANTS`.
 */
export function doorText(village: Village, id: BuildingId, crop: CropKind, stock: readonly number[]): string {
  const { name, levels } = BUILDINGS[id],
    { level } = worksOf(village, id);
  if (levels.length === 0) return `${name} en ruinas: todavía nadie sabe levantarlo`;
  if (level >= levels.length)
    return `${name} ${id === Building.Inn ? 'terminada' : 'terminado'}: ${GIVES[id] ?? 'no le falta nada'}`;
  const wants = wanted(village, id, crop),
    what = CROPS[crop].name.toLowerCase();
  if (wants === 'relic') return `${keyName('interact')} · Entregar la reliquia`;
  if (wants === null) return `${name}: ya no le falta ${what}`;
  return stock[crop] > 0 ? `${keyName('interact')} · Entregar ${what}` : `No queda ${what}`;
}

/**
 * That this player has seen enough of the village, or that they are not in a hurry. `ready` of those `here` are. `votes`:
 * the team has not chosen yet what to build, and until then the beast does not get up.
 */
export function readyText(mine: boolean, ready: number, here: number, votes: boolean): string {
  const does = `${keyName('ready')} · ${mine ? 'Quedarse' : 'Seguir el viaje'}`,
    text = here > 1 ? `${does} (${ready} de ${here})` : does;
  return mine && votes ? `${text}: falta votar` : text;
}
