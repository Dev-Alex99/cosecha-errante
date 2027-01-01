import { SAP } from '../config.ts';
import { OFFERED, UPGRADES, type UpgradeId } from '../content/index.ts';
import type { Player } from '../entities.ts';
import type { Seeds } from '../seeds.ts';
import type { World } from '../world.ts';

export function gainSap(w: World): void {
  w.sap++;
  for (const p of w.players.values()) offerUpgrade(w, p);
}

const isCrafted = (id: UpgradeId): boolean => UPGRADES[id].crafted !== undefined;
const areAgainst = (a: UpgradeId, b: UpgradeId): boolean => UPGRADES[a].against === b || UPGRADES[b].against === a;

/** Whether whoever has those can have it too, in a team that carries those crops and whose village makes so many. */
export function canHave(id: UpgradeId, has: readonly UpgradeId[], seeds: Seeds, crafts: number): boolean {
  const { crop, crafted = 0 } = UPGRADES[id];
  return (
    (crop === undefined || seeds.includes(crop)) &&
    crafted <= crafts &&
    !has.some((other) => other === id || areAgainst(other, id))
  );
}
/**
 * Whether it can be offered to them. Of those that the workshop makes, only one: it is a mark of whoever has it, and a team
 * shares them out.
 */
export const canOffer = (id: UpgradeId, has: readonly UpgradeId[], seeds: Seeds, crafts: number): boolean =>
  canHave(id, has, seeds, crafts) && !(isCrafted(id) && has.some(isCrafted));

/**
 * If the team has opened more choices than this player has made, they have one. It is called whenever either can change,
 * and an offer already made stays as it is.
 */
export function offerUpgrade(w: World, p: Player): void {
  const opened = SAP.opens.filter((amount) => w.sap >= amount).length;
  if (p.offer.length > 0 || p.upgrades.length >= opened) return;
  const { crafts } = w.shell();
  const left = OFFERED.filter((id) => canOffer(id, p.upgrades, w.seeds, crafts));
  const drawn = new Set<UpgradeId>();
  const draw = (from: readonly UpgradeId[]): void => {
    // Nobody has to take one that takes something from them.
    const enough = [...drawn].some(isCrafted);
    const rest = from.filter((id) => !drawn.has(id) && !(enough && isCrafted(id)));
    if (rest.length > 0) drawn.add(rest[Math.floor(w.random() * rest.length)]);
  };
  // One to fight and one to farm while there are, and then whichever.
  for (const family of ['weapon', 'farm'] as const) draw(left.filter((id) => UPGRADES[id].family === family));
  for (let i = drawn.size; i < SAP.choices; i++) draw(left);
  // Always in the same order, so that nothing is said by the place of each one.
  p.offer = left.filter((id) => drawn.has(id));
}
