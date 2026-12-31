import { DT, Leg, Phase, dayOfStretch, type BiomeId, type World } from '../src/index.ts';

/** One of the parts of the journey. */
export interface StretchUsage {
  biome: BiomeId;
  /** Life of the beast when it started. */
  life: number;
  seconds: number;
  /** Seconds the beast waited at the pass, until the last night fell or the game ended. */
  waited: number;
  /** Which night of it was the last one. Null if it did not fall. */
  night: number | null;
  /** The last night was over with the beast alive. */
  passed: boolean;
}

/** After each tick of a game that is being played. */
export function noteStretch(w: World, stretches: StretchUsage[]): void {
  if (w.stretch === stretches.length) {
    if (w.stretch > 0) stretches[w.stretch - 1].passed = true;
    stretches.push({ biome: w.biome, life: w.beastHp, seconds: 0, waited: 0, night: null, passed: false });
  }
  const now = stretches[w.stretch];
  now.seconds += DT;
  if (w.leg === Leg.Pass) now.waited += DT;
  if (w.leg === Leg.LastNight) now.night = dayOfStretch(w);
  if (w.phase === Phase.Won) now.passed = true;
}
