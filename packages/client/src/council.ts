import {
  BIOMES,
  BOON,
  BOONS,
  DAY_TICKS,
  TICK_RATE,
  type BiomeId,
  type BoonId,
  type RunState,
  type Snapshot,
} from '@ce/shared';
import { withKey } from './alerts.ts';
import { onlyKnownRun } from './known.ts';

/** What the team is choosing for the shell, as the interface tells it to one of them. */
export interface Council {
  /** What this player has said, which they can change while it is open. */
  mine: BoonId | null;
  /** What there is to choose from. Their cards arrive apart: see hands.ts. */
  choice: BoonId[];
}

/** What the team says of where to go from the village, once there is a lookout. */
export interface Crossroads {
  /** Where this player wants to go, which they can change until the beast stands up. */
  mine: BiomeId | null;
  /** Where it can go. */
  roads: readonly BiomeId[];
  /** Where it would go if it left now. */
  goes: BiomeId | null;
}

/** Null if there is nothing to choose. */
export function councilOf(run: RunState, me: number): Council | null {
  const { choice, players } = onlyKnownRun(run);
  return choice.length === 0 ? null : { mine: players.find(({ id }) => id === me)?.vote ?? null, choice };
}

/** The same. */
export function crossroadsOf(run: RunState, me: number): Crossroads | null {
  const { roads, players, ahead } = onlyKnownRun(run);
  return roads.length === 0 ? null : { mine: players.find(({ id }) => id === me)?.road ?? null, roads, goes: ahead };
}

/** What the corner says: of the crossroads, if that is what it is about now. */
export const agreeText = (
  s: Pick<Snapshot, 'clock' | 'night'>,
  council: Council | null,
  crossroads: Crossroads | null,
  next: boolean,
): string => (crossroads ? crossroadsText(crossroads, next) : councilText(s, council, next));

/** What they can still say, or where the team goes with what everybody has said: it may be somewhere else. */
function crossroadsText({ mine, goes }: Crossroads, next: boolean): string {
  if (mine === null || goes === null) return withKey(next, 'Elige adónde va la bestia');
  const says = `Próxima tierra: ${BIOMES[goes].name}`;
  return withKey(next, mine === goes ? says : `Pides ${BIOMES[mine].name} · ${says}`);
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
