import { Leg, type World } from '../src/index.ts';

/** What the bosses left on the ground, in units, and how much of it ended in the store. */
export interface SpoilsUsage {
  left: number;
  taken: number;
}

const NOTHING = (): void => {};

/** To be called before each tick. What it returns, after it. */
export function watchSpoils(w: World, usage: { spoils: SpoilsUsage | null }): () => () => void {
  /** The heaps that they fell in. Others of their crop may have joined them, but the first ones to go are theirs. */
  const heaps = new Map<number, number>();
  return () => {
    if (heaps.size === 0 && !w.spoils.some(({ left }) => left === 1)) return NOTHING;
    const falls = w.spoils
        .filter(({ left }) => left === 1)
        .reduce((sum, { yields }) => sum + yields * w.seeds.length, 0),
      before = new Set(falls > 0 ? w.pickups.map(({ id }) => id) : []),
      { leg } = w;
    const goes = new Set(w.pickups.filter(({ id, lives }) => heaps.has(id) && lives[0] <= 1).map(({ id }) => id));
    return () => {
      const now = new Map(w.pickups.map(({ id, lives }) => [id, lives.length]));
      for (const [id, units] of heaps) {
        if (now.get(id) === units) continue;
        heaps.delete(id);
        if (usage.spoils && !goes.has(id) && !(leg === Leg.Village && w.leg === Leg.Road)) usage.spoils.taken++;
      }
      if (falls === 0) return;
      const there = [...now].filter(([id]) => !before.has(id));
      for (const [id, units] of there) heaps.set(id, units);
      usage.spoils ??= { left: 0, taken: 0 };
      usage.spoils.left += falls;
      // Whoever was standing where it fell already has it.
      usage.spoils.taken += Math.max(0, falls - there.length);
    };
  };
}
