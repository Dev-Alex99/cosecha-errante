import { ENEMIES, type EnemyView, type World } from '../../packages/shared/src/index.ts';

/** What enemies had before issue #32: ticks until the blow and, for the awakened chili, ticks left of its charge. */
const WARNINGS: ReadonlySet<string> = new Set(['warn', 'brace', 'raise', 'eat']);

type Fields = Record<string, unknown>;
interface State {
  enemies: Record<number, Fields>;
}
interface Snapshot {
  enemies: Map<number, Fields>;
}

/**
 * Adds to this version the fields that only the other one has and that are now said in another way, so that they are
 * compared as well. Only for the last change of that kind: replace it with the next one.
 */
export function addFormerState(w: World, base: unknown, here: unknown): void {
  const [before, now] = [base as State, here as State];
  w.enemies.forEach(({ kind, state, age }, i) => {
    if (!('windup' in (before.enemies[i] ?? {}))) return;
    const left = (ENEMIES[kind].states[state].ticks ?? 0) - age;
    Object.assign(now.enemies[i], {
      windup: WARNINGS.has(state) ? left : 0,
      charge: state === 'charge' ? left : 0,
    });
  });
}

export function addFormerView(base: unknown, here: unknown): void {
  if (!base || !here) return;
  for (const [id, view] of (here as Snapshot).enemies) {
    if (!('windup' in ((base as Snapshot).enemies.get(id) ?? {}))) continue;
    const { state } = view as unknown as EnemyView;
    Object.assign(view, { windup: WARNINGS.has(state), charging: state === 'charge' });
  }
}
