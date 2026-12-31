import { DAY_TICKS, TICK_RATE } from '@ce/shared';
import { EVENING, GOODBYE, RESTS } from '../entities/resting.ts';
import type { Sky } from '../entities/sky.ts';
import type { Way } from './way.ts';

const DAY = DAY_TICKS / TICK_RATE;

/** Beside the village, the beast lies down until a bit before it goes on, and the sun goes down. */
export class Rest {
  /** How much it has lain down, from 0 to 1, and the same as it is seen: it starts and ends slowly. */
  lies = 0;
  low = 0;
  /** How much lower its head is. */
  drop = 0;
  /** They say goodbye. */
  leaves = false;
  /** The one there is over them, and how dark it is, from 0 to 1. */
  sky: Sky | undefined;
  dark = 0;

  /** `time`: that of the page, in seconds. */
  step(dt: number, way: Pick<Way, 'stops' | 'comes' | 'stays'>, time: number, anew: boolean): void {
    const { stops, comes, stays } = way,
      beside = stops && comes > 0.999,
      rests = beside && stays > RESTS.up;
    this.lies = anew ? Number(rests) : Math.max(0, Math.min(1, this.lies + (rests ? dt : -dt) / RESTS.seconds));
    this.low = this.lies ** 2 * (3 - 2 * this.lies);
    this.drop = Math.round(this.low * (RESTS.head + Math.sin(time * 1.3) * RESTS.breath));
    this.leaves = stops && stays < GOODBYE;
    this.sky = beside ? EVENING.sky : undefined;
    const evening = stops ? 1 - stays / DAY : 0;
    this.dark = Math.max(0, (EVENING.most * (evening - EVENING.from)) / (1 - EVENING.from));
  }
}
