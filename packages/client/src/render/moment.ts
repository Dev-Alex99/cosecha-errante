import type { EnemyView, Flight, PlayerView, ShotKind, Snapshot } from '@ce/shared';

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

/** Everything there is to draw. The same object in every frame: whoever keeps it must copy it. */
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

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function playerOf({ players }: Snapshot, id: number): PlayerView | undefined {
  for (const p of players) if (p.id === id) return p;
  return undefined;
}

/** Ticks before its time that an event is shown: at most a frame early, instead of a frame late. */
const EARLY = 0.5;
/** Whether what happened in a tick is already seen when the screen shows the moment `now`. */
export const happened = (tick: number, now: number): boolean => tick <= now + EARLY;

/** Whether what `b` tells has already happened. Until then, whoever is not in `b` any more is still there. */
export const arrived = ({ a, b, t }: Moment): boolean => happened(b.tick, b.tick - (1 - t) * (b.tick - a.tick));

export interface Doing {
  state: string;
  age: number;
}

/**
 * Writes in `out` what an enemy of `b` is doing at that moment and for how many ticks, with decimals. The state that `b`
 * brings may not have started yet: until then it is still doing what `a` says.
 *
 * A state with `ticks` ends exactly then, so `ticks - age` is what is left for the blow to be drawn.
 */
export function stateAt({ a, b, t }: Moment, next: EnemyView, out: Doing): Doing {
  const between = b.tick - a.tick;
  const age = next.age - (1 - t) * between;
  const before = a.enemies.get(next.id);
  // Without one before, it has just been born.
  const started = age >= 0 || !before;
  out.state = started ? next.state : before.state;
  out.age = started ? Math.max(0, age) : before.age + t * between;
  return out;
}
