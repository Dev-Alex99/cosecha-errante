import { BOON, BOONS, DAY_TICKS, TICK_RATE, type BoonId, type RunState, type Snapshot } from '@ce/shared';
import { withKey } from './alerts.ts';
import { onlyKnownRun } from './known.ts';

/** What the team is choosing for the shell, as the interface tells it to one of them. */
export interface Council {
  /** What this player has said, which they can change while it is open. */
  mine: BoonId | null;
  /** What there is to choose from. Their cards arrive apart: see hands.ts. */
  choice: BoonId[];
}

/** Null if there is nothing to choose. */
export function councilOf(run: RunState, me: number): Council | null {
  const { choice, players } = onlyKnownRun(run);
  return choice.length === 0 ? null : { mine: players.find(({ id }) => id === me)?.vote ?? null, choice };
}

/**
 * What waits for them, or what they have said, and the seconds until chance or the others decide. `next`: whether the key
 * is for this, and not for what waits only for them.
 */
export function councilText(
  { clock, night }: Pick<Snapshot, 'clock' | 'night'>,
  council: Council | null,
  next: boolean,
): string {
  if (!council) return '';
  const left = night ? 0 : Math.max(0, Math.ceil((BOON.open - clock * DAY_TICKS) / TICK_RATE));
  const { mine } = council;
  return withKey(
    next,
    `${mine === null ? 'Mejora el caparazón' : `Pides ${BOONS[mine].name.toLowerCase()}`} · ${left} s`,
  );
}
