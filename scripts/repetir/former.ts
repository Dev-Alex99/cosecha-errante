import type { GameEvent } from '../../packages/shared/src/index.ts';

/** `Flame`, `Dash` and `Shoot`: issue #53 took them out, because the `Deed` of the player already says the same. */
const GONE: ReadonlySet<number> = new Set([4, 19, 20]);

interface State {
  events: Record<string, GameEvent | number>;
}
interface Snapshot {
  events: GameEvent[];
}

const stays = ({ type }: GameEvent): boolean => !GONE.has(type);

/**
 * Makes up for what only the other version has, so that the rest is still compared: here, it takes those events out of
 * it and closes the gaps. Only for the last change of that kind: replace it with the next one.
 */
export function matchState(base: unknown): void {
  const state = base as State;
  const left = Object.values(state.events).filter((e) => typeof e === 'object' && stays(e));
  state.events = { ...Object.fromEntries(left.entries()), length: left.length };
}

export function matchView(base: unknown): void {
  if (!base) return;
  const snapshot = base as Snapshot;
  snapshot.events = snapshot.events.filter(stays);
}
