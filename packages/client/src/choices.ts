import type { BoonId, RunState } from '@ce/shared';
import type { Card, Hand } from './cards.ts';
import { councilOf, type Council } from './council.ts';
import type { OfferedId } from './entities/index.ts';
import { standingOf, type Standing } from './upgrades.ts';

/** For this player, with the sap of all, or for the shell of all. */
export type Choice = { upgrade: OfferedId } | { boon: BoonId };

/**
 * What waits for this player and for the team, as the corner tells it. Once the game is over nothing is chosen, though
 * the server had not closed it.
 */
export function waitingFor(
  run: RunState,
  me: number,
  asked: OfferedId | null,
  playing: boolean,
): { standing: Standing; council: Council | null } {
  const standing = standingOf(run, me, asked);
  return playing
    ? { standing, council: councilOf(run, me) }
    : { standing: { ...standing, waiting: 0, cards: [] }, council: null };
}

/**
 * All that this player can choose now, in the order in which the key opens it. The shell goes first, because it does not
 * wait. Once they have said what they want for it, last: they can still change their mind.
 */
export function handsOf(standing: Pick<Standing, 'cards'>, council: Council | null): Hand<Choice>[] {
  const own: Hand<Choice> = {
    key: 'own',
    title: 'Para ti',
    cards: standing.cards.map((card): Card<Choice> => ({ ...card, id: { upgrade: card.id } })),
  };
  const shell: Hand<Choice> = {
    key: 'shell',
    title: 'Para el caparazón',
    cards: (council?.cards ?? []).map((card): Card<Choice> => ({ ...card, id: { boon: card.id } })),
  };
  const all = council?.mine === null ? [shell, own] : [own, shell];
  return all.filter(({ cards }) => cards.length > 0);
}
