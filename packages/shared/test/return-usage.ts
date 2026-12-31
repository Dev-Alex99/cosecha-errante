import { DT, Leg, Phase, Stage, type World } from '../src/index.ts';

/** With what the team gets to the Queen that ends the journey, and whether the farm keeps up while they fight. */
export interface Return {
  /** Units in the store when the false dawn comes, and plants that can be harvested. */
  units: number;
  ripe: number;
  /** Seconds from then until the end, and those of them with nothing in the store. */
  seconds: number;
  dry: number;
}

/** What is to be called after each tick. */
export function watchReturn(w: World, usage: { back: Return | null }): () => void {
  return () => {
    if (w.leg !== Leg.Return || w.phase !== Phase.Playing) return;
    const units = w.stock.reduce((sum, n) => sum + n, 0);
    const back = (usage.back ??= {
      units,
      ripe: w.plots.filter(({ stage }) => stage === Stage.Ripe || stage === Stage.Restless).length,
      seconds: 0,
      dry: 0,
    });
    back.seconds += DT;
    if (units === 0) back.dry += DT;
  };
}
