import { asleepFor } from './asleep.ts';
import {
  Biome,
  Difficulty,
  LANTERNS,
  Leg,
  RUINS,
  isLastNight,
  isStop,
  type BiomeId,
  type BoonId,
  type RunState,
  type Snapshot,
} from '@ce/shared';
import { SETS_OFF, biomeNews } from './alerts.ts';
import type { Act } from './entities/card.ts';
import { lanternLit, lanternOut } from './entities/ice.ts';
import { NEXT, RESTS_NEWS, type News } from './entities/pass.ts';
import { onlyKnownRun } from './known.ts';
import type { Cast } from './render/cast.ts';
import { happened, type FrameData } from './render/moment.ts';

/** Seconds that it takes to read the difficulty. */
const READ_HARD = 2.4;

/** Until which part of the first day the journey is starting. */
const OPENS = 0.1;

/** Nothing is said of the stretch then: the village is of none, and whoever comes in at the pass has a boss to look at. */
export const isBusy = (a: Pick<Snapshot, 'leg'>, b: Pick<Snapshot, 'leg'>): boolean =>
  isStop(a) || isStop(b) || isLastNight(b.leg);

/** What the server says of the run, until the screen gets to the moment of the snapshot that it came with. */
export class RunNews {
  /** With the tick of that snapshot, which arrives right after. */
  private waiting: { tick: number; run: RunState }[] = [];
  /** How many upgrades each player had. */
  private taken = new Map<number, number>();
  /** How many things the shell had. Null before the first news: what was there already is no news. */
  private built: number | null = null;
  private dimmed: readonly number[] | null = null;
  /** Whether there is something to choose for the shell, as of the last news and not of what is seen. */
  offered = false;
  /** The tick of the first snapshot of this game. Until it arrives, what is on the screen is another one. */
  private begunAt = Infinity;
  /** Where the beast walks and will walk, as of what is seen, and where this player knows that it does. */
  here: BiomeId = Biome.Forest;
  comes: readonly BiomeId[] = [];
  stretch = 0;
  village = RUINS;
  /** Null when not even that the journey starts. */
  private told: { biome: BiomeId; stretch: number } | null = { biome: Biome.Forest, stretch: 0 };
  /** Whoever comes in with the game already started has not seen the difficulty chosen. */
  private hard = false;
  private warned = false;
  /** They come in at the village, where nobody has told them that the beast has arrived. */
  private rests = false;
  /** Seconds left to read what was said last. */
  private reading = 0;

  clear(): void {
    this.waiting = [];
    this.taken.clear();
    this.built = null;
    this.dimmed = null;
    this.begunAt = Infinity;
    this.told = { biome: Biome.Forest, stretch: 0 };
  }

  /** A game starts or ends with that tick. Nobody has to be told of the forest later, which is as always. */
  begin({ tick, day, night, clock, leg }: Pick<Snapshot, 'tick' | 'day' | 'night' | 'clock' | 'leg'>): void {
    this.begunAt = tick;
    this.told = day === 1 && !night && clock < OPENS ? null : { biome: Biome.Forest, stretch: 0 };
    this.warned = false;
    this.rests = leg === Leg.Village;
    this.reading = 0;
  }

  add(run: RunState): void {
    this.waiting.push({ tick: Infinity, run });
    this.offered = onlyKnownRun(run).choice.length > 0;
  }

  /** That snapshot is here. What came with an earlier one keeps its own tick. */
  date(tick: number): void {
    this.begunAt = Math.min(this.begunAt, tick);
    for (const one of this.waiting) if (one.tick === Infinity) one.tick = tick;
  }

  /** The next one whose moment has come. */
  next(now: number): RunState | undefined {
    if (this.waiting.length === 0 || !happened(this.waiting[0].tick, now)) return undefined;
    const { run } = this.waiting.shift()!;
    const { biome, ahead, roads, stretch, village } = onlyKnownRun(run);
    this.here = biome;
    this.comes = [...(ahead === null ? [] : [ahead]), ...roads.filter((road) => road !== ahead)];
    this.village = village;
    // It is said once they have opened their eyes there, and read which day it is.
    if (stretch > this.stretch && now !== Infinity) this.reading = NEXT + asleepFor() / 1000;
    this.stretch = stretch;
    this.hard = run.difficulty === Difficulty.Hard;
    return run;
  }

  /** Where all that is drawn is, by what is known when it is seen. */
  paint(f: FrameData): void {
    f.biome = this.here;
    f.comes = this.comes;
    f.stretch = this.stretch;
    f.village = this.village;
  }

  /**
   * What whoever plays has to know of this game and has not been told, one thing after another, and for how many seconds.
   * Ask while they look: nobody plays with a rule they have not been told of, neither who comes in halfway nor who had the
   * tab hidden at dawn. `busy`: see `isBusy`.
   */
  headline(dt: number, busy: boolean): News | null {
    this.reading -= dt;
    // What is known is still of the game before, though both have come at once.
    const old = this.begunAt === Infinity || (this.waiting.length > 0 && this.waiting[0].tick <= this.begunAt);
    if (this.reading > 0 || old) return null;
    if (this.rests) {
      this.rests = false;
      return RESTS_NEWS;
    }
    if (busy) return null;
    if (this.hard && !this.warned) {
      this.warned = true;
      this.reading = READ_HARD;
      return ['Dificultad alta', READ_HARD];
    }
    const { here: biome, stretch, told } = this;
    if (biome === told?.biome && stretch === told.stretch) return null;
    this.told = { biome, stretch };
    return biome === Biome.Forest && stretch === 0 ? SETS_OFF : biomeNews(biome, stretch);
  }

  /** What the shell has and what is rebuilt, and what the team has just got for it, if this player has not seen it yet. */
  shell(run: RunState): Pick<RunState, 'boons' | 'village'> & { gained: BoonId | null } {
    const { boons, village } = onlyKnownRun(run),
      before = this.built ?? boons.length;
    this.built = boons.length;
    return { boons, village, gained: boons.length > before ? boons.at(-1)! : null };
  }

  /** Puts the lanterns out. Returns those that have just gone out or been lit, for whoever was already looking. */
  lanterns(run: RunState, cast: Pick<Cast, 'dim'>): { act: Act; x: number; y: number }[] {
    const { dimmed } = onlyKnownRun(run),
      before = this.dimmed ?? dimmed;
    this.dimmed = dimmed;
    cast.dim(dimmed);
    return [
      ...dimmed.filter((i) => !before.includes(i)).map((i) => ({ act: lanternOut, ...LANTERNS[i] })),
      ...before.filter((i) => !dimmed.includes(i)).map((i) => ({ act: lanternLit, ...LANTERNS[i] })),
    ];
  }

  /** Who has taken an upgrade since the last one that was seen. Whoever has just come in brings those of before. */
  takers(run: RunState): number[] {
    const before = this.taken;
    this.taken = new Map(onlyKnownRun(run).players.map(({ id, upgrades }) => [id, upgrades.length]));
    return [...this.taken].filter(([id, count]) => count > (before.get(id) ?? count)).map(([id]) => id);
  }
}
