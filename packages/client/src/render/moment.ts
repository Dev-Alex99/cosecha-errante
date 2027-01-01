import {
  BEAST,
  Deed,
  Leg,
  Phase,
  RUINS,
  helps,
  isLastNight,
  type BiomeId,
  type CropKind,
  type EnemyView,
  type Flight,
  type PlayerView,
  type PlotView,
  type ShotKind,
  type Snapshot,
  type Village,
} from '@ce/shared';
import { SWALLOWS, type Mood } from '../entities/beast.ts';
import type { Leads } from '../entities/victim.ts';

/** The moment that is drawn: between two snapshots, from 0 (`a`) to 1 (`b`). */
export interface Moment {
  a: Snapshot;
  b: Snapshot;
  t: number;
}

/** A shot of this player, shown without waiting for the server. */
export interface Ghost extends Flight {
  kind: ShotKind;
  damage: number;
  /** As those of the server: see `Projectile`. */
  hits: number;
  struck: number;
  /** Of the input that fired it. */
  seq: number;
  /** Ticks of its flight that go by in each tick. Less than 1 if it must land when the rest of the screen gets there. */
  pace: number;
}

/** What someone started to do, and how many ticks ago, with decimals. `start` is the tick of the game when it began. */
export interface DeedNow {
  deed: Deed;
  crop: CropKind;
  age: number;
  start: number;
}

/** This player, as the client predicts them. */
export interface Mine {
  moving: boolean;
  dashT: number;
  /** What they push in a barrow: see `loadOf`. */
  load?: CropKind | null;
  /** `None` if the last thing they did is not a prediction: then it is in the snapshots, as those of the others. */
  deed: DeedNow;
}

/** Everything there is to draw. The same object in every frame: whoever keeps it must copy it. */
export interface FrameData extends Moment {
  /** This player, and where the client predicts they are. */
  me: number;
  x: number;
  y: number;
  aim: number;
  ghosts: readonly Ghost[];
  mine: Mine;
  /** What each plot looks like at this moment. */
  plots: readonly PlotView[];
  /** The plot they can reach, or -1. */
  hintPlot: number;
  /** Where the beast walks. */
  biome: BiomeId;
  /** Where it may walk after the next pass, the most likely first: while the team votes, all that they can choose. */
  comes: readonly BiomeId[];
  /** Which part of the journey this is, from 0. */
  stretch: number;
  /** What the group has rebuilt. */
  village: Village;
  /** Null while nobody can: it comes with what the inn has. */
  leads: Leads | null;
  /**
   * The first frame of another game, or of another connection: it does not follow from the one before. Whoever draws has
   * no other way to know. That the beast is further back on its way does not say so.
   */
  anew: boolean;
}

/** The one that is filled in before each frame. */
export const createFrame = (moment: Moment, plots: readonly PlotView[], biome: BiomeId): FrameData => ({
  ...moment,
  me: -1,
  x: 0,
  y: 0,
  aim: 0,
  ghosts: [],
  mine: { moving: false, dashT: 0, deed: createDeed() },
  plots,
  hintPlot: -1,
  biome,
  comes: [],
  stretch: 0,
  village: RUINS,
  leads: null,
  anew: true,
});

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function playerOf({ players }: Snapshot, id: number): PlayerView | undefined {
  for (let i = 0; i < players.length; i++) if (players[i].id === id) return players[i];
  return undefined;
}

/** Ticks before its time that an event is shown: at most a frame early, instead of a frame late. */
const EARLY = 0.5;
/** Whether what happened in a tick is already seen when the screen shows the moment `now`. */
export const happened = (tick: number, now: number): boolean => tick <= now + EARLY;

/** Whether what `b` tells has already happened. Until then, whoever is not in `b` any more is still there. */
export const arrived = ({ a, b, t }: Moment): boolean => happened(b.tick, b.tick - (1 - t) * (b.tick - a.tick));

/** Whether something that `b` brings is already there. `before` is what `a` says of it, if it had it. */
export const present = (m: Moment, before: object | undefined): boolean => before !== undefined || arrived(m);

/** Writes in `out` the last thing a player of `b` had started to do at that moment. */
export function deedAt({ a, b, t }: Moment, next: PlayerView, out: DeedNow): DeedNow {
  const between = b.tick - a.tick;
  const age = next.deedAge - (1 - t) * between;
  const before = playerOf(a, next.id);
  const started = age >= 0 || !before;
  const { deed, deedCrop, deedAge } = started ? next : before;
  out.deed = deed;
  out.crop = deedCrop;
  out.age = started ? Math.max(0, age) : deedAge + t * between;
  out.start = (started ? b : a).tick - deedAge;
  return out;
}

/** What a player is doing at the moment that is drawn. */
export interface BodyNow {
  downed: boolean;
  absent: boolean;
  dashT: number;
  load: CropKind | null;
  moving: boolean;
  deed: DeedNow;
}
/** The crop on top of the barrow that they push, or null. */
export const loadOf = ({ loadT, load }: Pick<PlayerView, 'loadT' | 'load'>): CropKind | null =>
  loadT > 0 ? load : null;
/** What this player's own body does before the server tells. */
export function moveOwn(mine: Mine, mover: Pick<PlayerView, 'dashT' | 'loadT' | 'load'>, moving: boolean): void {
  mine.moving = moving;
  mine.dashT = mover.dashT;
  mine.load = loadOf(mover);
}
export const createDeed = (): DeedNow => ({ deed: Deed.None, crop: 0, age: 0, start: 0 });
export const createBody = (): BodyNow => ({
  downed: false,
  absent: false,
  dashT: 0,
  load: null,
  moving: false,
  deed: createDeed(),
});

/** Writes it in `out`. One's own body does what is predicted, and what only the server decides when it is seen. */
export function bodyAt(f: Moment & Partial<Pick<FrameData, 'me' | 'mine'>>, p: PlayerView, out: BodyNow): BodyNow {
  const mine = p.id === f.me ? f.mine : undefined;
  // Until the news arrives on the screen, they are still standing or still there.
  const then = arrived(f) ? p : (playerOf(f.a, p.id) ?? p);
  out.downed = then.downed;
  out.absent = then.absent;
  out.dashT = mine ? mine.dashT : p.dashT;
  out.load = mine ? (mine.load ?? null) : loadOf(p);
  out.moving = mine ? mine.moving && !out.downed : p.moving;
  if (mine && mine.deed.deed !== Deed.None) Object.assign(out.deed, mine.deed);
  else deedAt(f, p, out.deed);
  return out;
}

const at = { x: 0, y: 0 };
/** The teammate that a player standing at (x, y) is raising. */
export function helpedBy({ b }: Moment, helper: PlayerView, x: number, y: number): PlayerView | undefined {
  at.x = x;
  at.y = y;
  for (let i = 0; i < b.players.length; i++) {
    const p = b.players[i];
    if (p.downed && !p.absent && helps(helper, at, p)) return p;
  }
  return undefined;
}

/** Food under which it looks for something to eat. */
const HUNGRY = 20;

/** What food does to it, for whoever looks, who has to see it swallow first. `tick` is the one that is drawn. */
export class Swallowed {
  private since: number | null = null;

  seen(does: boolean, tick: number): boolean {
    if (!does) this.since = null;
    else this.since ??= tick;
    return this.since !== null && tick - this.since >= SWALLOWS;
  }
}

export function moodOf({ phase, food, walk, content, leg }: Snapshot, hurries: boolean): Mood {
  if (phase === Phase.Lobby) return 'rest';
  if (phase === Phase.Won) return 'arrive';
  if (phase === Phase.Lost) return 'die';
  if (leg === Leg.Descent) return content ? 'content' : 'walk';
  if (leg !== Leg.Road && food > 0) {
    if (food < HUNGRY) return 'hungry';
    return isLastNight(leg) ? 'brace' : leg === Leg.Village ? 'doze' : 'wait';
  }
  if (walk === 0) return 'stop';
  if (hurries) return 'run';
  if (food < HUNGRY) return 'hungry';
  // By its food: its pace already goes up with what it is still swallowing.
  if (food > BEAST.wellFed) return 'trot';
  return content ? 'content' : 'walk';
}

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
