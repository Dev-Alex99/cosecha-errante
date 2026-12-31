import { BOONS, RUINS, UPGRADES, computeShell, computeStats, type BoonId, type RunState } from '@ce/shared';
import type { ClipName } from './art/atlas.ts';
import type { Hand } from './cards.ts';
import type { Choice, Waiting } from './choices.ts';
import type { Act } from './entities/card.ts';
import { BOON_CARDS, UPGRADE_CARDS, type OfferedId } from './entities/gifts.ts';
import { onlyKnownRun } from './known.ts';

/**
 * All that this player can choose now, in the order in which the key opens it. The shell goes first, because it does not
 * wait. Once they have said what they want for it, last: they can still change their mind.
 */
export function handsOf(run: RunState, me: number, { standing, council }: Waiting): Hand<Choice>[] {
  const { boons, players, village } = onlyKnownRun(run);
  const stats = players.find(({ id }) => id === me)?.upgrades ?? [],
    before = computeStats(stats),
    shell = computeShell(boons, village);
  const own: Hand<Choice> = {
    key: 'own',
    title: 'Para ti',
    cards: standing.offer.map((id) => ({
      id: { upgrade: id },
      icon: UPGRADE_CARDS[id].icon,
      name: UPGRADES[id].name,
      text: UPGRADE_CARDS[id].text(before, computeStats([...stats, id])),
    })),
  };
  const all: Hand<Choice> = {
    key: 'shell',
    title: 'Para el caparazón',
    cards: (council?.choice ?? []).map((id) => ({
      id: { boon: id },
      icon: BOON_CARDS[id].icon,
      name: BOONS[id].name,
      text: BOON_CARDS[id].text(shell, computeShell([...boons, id], village)),
      // Alone there is nobody to agree with: what one says is what is done.
      votes: players.length > 1 ? players.filter(({ vote }) => vote === id).map((p) => p.id) : [],
    })),
  };
  return (council?.mine === null ? [all, own] : [own, all]).filter(({ cards }) => cards.length > 0);
}

/** What the team has just got: what is seen and where, and what it changes. */
export function gainOf(
  boons: readonly BoonId[],
  village = RUINS,
): { gained: Act; at: { readonly x: number; readonly y: number }; text: string } {
  const card = BOON_CARDS[boons.at(-1)!],
    text = card.text(computeShell(boons.slice(0, -1), village), computeShell(boons, village));
  return { gained: card.gained, at: card.at, text };
}

export const iconOf = (id: OfferedId): ClipName => UPGRADE_CARDS[id].icon;
