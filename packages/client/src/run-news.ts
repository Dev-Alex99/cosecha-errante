import { Biome, type BiomeId, type RunState } from '@ce/shared';
import { onlyKnownRun } from './known.ts';
import { happened } from './render/moment.ts';

/** What the server says of the run, until the screen gets to the moment of the snapshot that it came with. */
export class RunNews {
  /** With the tick of that snapshot, which arrives right after. */
  private waiting: { tick: number; run: RunState }[] = [];
  /** How many upgrades each player had. */
  private taken = new Map<number, number>();
  /** Where the beast walks, and where this player has been told that it does. Every game starts in the forest. */
  private biome: BiomeId = Biome.Forest;
  private told: BiomeId = Biome.Forest;

  clear(): void {
    this.waiting = [];
    this.taken.clear();
    this.begin();
  }

  /** A game starts or ends: what the server says of where the beast walks now is still to be seen. */
  begin(): void {
    this.biome = this.told = Biome.Forest;
  }

  add(run: RunState): void {
    this.waiting.push({ tick: Infinity, run });
  }

  /** That snapshot is here. What came with an earlier one keeps its own tick. */
  date(tick: number): void {
    for (const one of this.waiting) if (one.tick === Infinity) one.tick = tick;
  }

  /** The next one whose moment has come. */
  next(now: number): RunState | undefined {
    if (this.waiting.length === 0 || !happened(this.waiting[0].tick, now)) return undefined;
    const { run } = this.waiting.shift()!;
    this.biome = onlyKnownRun(run).biome;
    return run;
  }

  /**
   * Where the beast walks, once, if this player does not know it yet. Ask while they look: nobody plays with a rule they
   * have not been told of, neither who comes in halfway nor who had the tab hidden at dawn.
   */
  arrival(): BiomeId | null {
    if (this.biome === this.told) return null;
    return (this.told = this.biome);
  }

  /** Who has taken an upgrade since the last one that was seen. Whoever has just come in brings those of before. */
  takers(run: RunState): number[] {
    const before = this.taken;
    this.taken = new Map(onlyKnownRun(run).players.map(({ id, upgrades }) => [id, upgrades.length]));
    return [...this.taken].filter(([id, count]) => count > (before.get(id) ?? count)).map(([id]) => id);
  }
}
