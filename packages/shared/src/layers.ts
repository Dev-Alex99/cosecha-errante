import type { EnemyDef } from './content/defs.ts';

// Of an enemy whose life comes in layers, such as the awakened onion.

export const layersOf = (def: EnemyDef): number => ('layers' in def && def.layers) || 1;

/** How many of them it still has. `part`: that of its life that is left, from 0 to 1. The last one ends with its life. */
export const layersLeft = (def: EnemyDef, part: number): number => Math.ceil(part * layersOf(def) - 1e-6);

/** What a blow takes from it: a layer at most, and the rest of the blow is lost. */
export function withinLayer(def: EnemyDef, { hp, maxHp }: { hp: number; maxHp: number }, damage: number): number {
  if (layersOf(def) === 1) return damage;
  return Math.min(damage, hp - ((layersLeft(def, hp / maxHp) - 1) / layersOf(def)) * maxHp);
}
