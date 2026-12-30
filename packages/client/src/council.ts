import { BOON, BOONS, DAY_TICKS, TICK_RATE, computeShell, type BoonId, type RunState, type Snapshot } from '@ce/shared';
import type { Card } from './cards.ts';
import { BOON_CARDS } from './entities/index.ts';
import { keyName } from './input.ts';
import { onlyKnownRun } from './known.ts';

/** What the team is choosing for the shell, as the interface tells it to one of them. */
export interface Council {
  /** What this player has said, which they can change while it is open. */
  mine: BoonId | null;
  cards: Card<BoonId>[];
}

/** Null if there is nothing to choose. */
export function councilOf(run: RunState, me: number): Council | null {
  const { choice, boons, players } = onlyKnownRun(run);
  if (choice.length === 0) return null;
  const before = computeShell(boons);
  return {
    mine: players.find(({ id }) => id === me)?.vote ?? null,
    cards: choice.map((id) => ({
      id,
      icon: BOON_CARDS[id].icon,
      name: BOONS[id].name,
      text: BOON_CARDS[id].text(before, computeShell([...boons, id])),
      // Alone there is nobody to agree with: what one says is what is done.
      votes: players.length > 1 ? players.filter(({ vote }) => vote === id).map((p) => p.id) : [],
    })),
  };
}

/** What waits for them, or what they have said, and the seconds until chance or the others decide. */
export function councilText({ clock, night }: Pick<Snapshot, 'clock' | 'night'>, council: Council | null): string {
  if (!council) return '';
  const left = night ? 0 : Math.max(0, Math.ceil((BOON.open - clock * DAY_TICKS) / TICK_RATE));
  const { mine } = council;
  return mine === null
    ? `${keyName('upgrade')} · Mejora el caparazón · ${left} s`
    : `Pides ${BOONS[mine].name.toLowerCase()} · ${left} s`;
}
