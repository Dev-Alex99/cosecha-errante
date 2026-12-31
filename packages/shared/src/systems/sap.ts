import { SAP } from '../config.ts';
import { OFFERED, UPGRADES, type UpgradeDef, type UpgradeId } from '../content/index.ts';
import type { Player } from '../entities.ts';
import type { World } from '../world.ts';

export function gainSap(w: World): void {
  w.sap++;
  for (const p of w.players.values()) offerUpgrade(w, p);
}

/**
 * If the team has opened more choices than this player has made, they have one. It is called whenever either can change,
 * and an offer already made stays as it is.
 */
export function offerUpgrade(w: World, p: Player): void {
  const opened = SAP.opens.filter((amount) => w.sap >= amount).length;
  if (p.offer.length > 0 || p.upgrades.length >= opened) return;
  const goes = ({ crop }: UpgradeDef): boolean => crop === undefined || w.seeds.includes(crop);
  const left = OFFERED.filter((id) => !p.upgrades.includes(id) && goes(UPGRADES[id]));
  const drawn = new Set<UpgradeId>();
  const draw = (from: readonly UpgradeId[]): void => {
    const rest = from.filter((id) => !drawn.has(id));
    if (rest.length > 0) drawn.add(rest[Math.floor(w.random() * rest.length)]);
  };
  // One to fight and one to farm while there are, and then whichever.
  for (const family of ['weapon', 'farm'] as const) draw(left.filter((id) => UPGRADES[id].family === family));
  while (drawn.size < Math.min(SAP.choices, left.length)) draw(left);
  // Always in the same order, so that nothing is said by the place of each one.
  p.offer = left.filter((id) => drawn.has(id));
}
