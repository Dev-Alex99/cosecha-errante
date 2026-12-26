import type { EnemyView, Flight, ShotKind, Snapshot } from '@ce/shared';

/** The moment that is drawn: between two snapshots, from 0 (`a`) to 1 (`b`). */
export interface Moment {
  a: Snapshot;
  b: Snapshot;
  t: number;
}

/** A shot of this player, shown without waiting for the server. */
export interface Ghost extends Flight {
  kind: ShotKind;
}

/** Everything there is to draw. */
export interface FrameData extends Moment {
  /** This player, and where the client predicts they are. */
  me: number;
  x: number;
  y: number;
  aim: number;
  ghosts: readonly Ghost[];
  /** The plot they can reach, or -1. */
  hintPlot: number;
}

/**
 * What an enemy of `b` is doing at that moment and for how many ticks, with decimals. The state that `b` brings may not
 * have started yet: until then it is still doing what `a` says.
 *
 * A state with `ticks` ends exactly then, so `ticks - age` is what is left for the blow to be drawn.
 */
export function stateAt({ a, b, t }: Moment, next: EnemyView): { state: string; age: number } {
  const between = b.tick - a.tick;
  const age = next.age - (1 - t) * between;
  const before = a.enemies.get(next.id);
  // Without one before, it has just been born.
  if (age >= 0 || !before) return { state: next.state, age: Math.max(0, age) };
  return { state: before.state, age: before.age + t * between };
}
