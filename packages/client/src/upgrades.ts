import { OFFERED, SAP, UPGRADES, computeStats, type RunState, type UpgradeId } from '@ce/shared';
import type { Card } from './cards.ts';
import { onlyKnownRun } from './known.ts';
import { UPGRADE_CARDS, type OfferedId } from './entities/index.ts';

/** What a player has of the sap, as the interface tells it. */
export interface Standing {
  sap: number;
  /** Choices they have not made. */
  waiting: number;
  taken: OfferedId[];
  /** What they can choose now. */
  cards: Card<OfferedId>[];
}

const isOffered = (id: UpgradeId): id is OfferedId => OFFERED.includes(id);

/** What they still wait for: nothing once it is no longer on offer, because they have it or because it is another game. */
export function stillAsked<Id extends UpgradeId>({ players }: RunState, me: number, asked: Id | null): Id | null {
  return asked !== null && players.find(({ id }) => id === me)?.offer.includes(asked) ? asked : null;
}

/** `asked`: what they have already asked for, while the server does not answer. */
export function standingOf(run: RunState, me: number, asked: UpgradeId | null): Standing {
  const { sap, players } = onlyKnownRun(run);
  const { upgrades = [], offer = [] } = players.find(({ id }) => id === me) ?? {};
  const opened = SAP.opens.filter((amount) => sap >= amount).length;
  const pending = asked !== null && offer.includes(asked);
  const before = computeStats(upgrades);
  return {
    sap,
    waiting: offer.length === 0 ? 0 : opened - upgrades.length - Number(pending),
    taken: upgrades.filter(isOffered),
    cards: pending
      ? []
      : offer.filter(isOffered).map((id) => {
          const card = UPGRADE_CARDS[id],
            after = computeStats([...upgrades, id]);
          return { id, icon: card.icon, name: UPGRADES[id].name, text: card.text(before, after) };
        }),
  };
}
