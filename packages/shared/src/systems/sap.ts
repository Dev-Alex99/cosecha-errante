import { SAP } from '../config.ts';
import { OFFERED } from '../content/index.ts';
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
export function offerUpgrade({ sap }: World, p: Player): void {
  const opened = SAP.opens.filter((amount) => sap >= amount).length;
  if (p.offer.length > 0 || p.upgrades.length >= opened) return;
  // There are as many as places in an offer. With more, this is where to draw them.
  p.offer = OFFERED.filter((id) => !p.upgrades.includes(id));
}
