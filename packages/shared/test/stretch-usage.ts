import { DT, Leg, Phase, dayOfStretch, isLastNight, type BiomeId, type World } from '../src/index.ts';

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
  /** Seconds of the day of the village after it, on the way there too, and units that the team handed over. */
  stop: number;
  given: number;
}

/** After each tick of a game that is being played. */
export function noteStretch(w: World, stretches: StretchUsage[]): void {
  if (w.stretch === stretches.length) {
    stretches.push({
      biome: w.biome,
      life: w.beastHp,
      seconds: 0,
      waited: 0,
      night: null,
      passed: false,
      stop: 0,
      given: 0,
    });
  }
  const now = stretches[w.stretch];
  if (w.leg === Leg.Descent || w.leg === Leg.Village) {
    now.passed = true;
    now.stop += DT;
    return;
  }
  now.seconds += DT;
  if (w.leg === Leg.Pass) now.waited += DT;
  if (isLastNight(w.leg)) now.night = dayOfStretch(w);
  if (w.phase === Phase.Won) now.passed = true;
}
