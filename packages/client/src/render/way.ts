import { BEAST, Leg, Phase, TICK_RATE, type Snapshot } from '@ce/shared';
import { ONWARD } from '../entities/pass.ts';
import { arrived, lerp, type FrameData, type Moment } from './moment.ts';

/** Ticks from one step of the beast to the next, at its usual pace. */
const BEAST_STRIDE = (Math.PI / 1.7) * TICK_RATE;

/** Those from one pass to the next, if it did not slow down. */
const JOURNEY = (BEAST.journey * TICK_RATE) / BEAST_STRIDE;
/** The last ones, in which it slows down until it stops. */
const BRAKES = 2;
/** What it does not walk because of it. */
const SHORT = BRAKES / 2;
/** Steps to a pass. */
export const ARRIVED = JOURNEY - SHORT;

/**
 * Steps the beast has taken by then since the last pass, with decimals. Two of its feet touch the ground at each whole
 * one.
 */
export function stepsAt(m: Moment): number {
  const { a, b, t } = m;
  // It never walks back: it starts again from the beginning, and until then it is where it was.
  const progress = b.progress < a.progress ? (arrived(m) ? b : a).progress : lerp(a.progress, b.progress, t);
  const left = (1 - progress) * JOURNEY;
  return JOURNEY - (left < BRAKES ? left ** 2 / (2 * BRAKES) + SHORT : left);
}

/** So long that nothing is left to see of what happened then. */
const LONG_AGO = 1e3;

/**
 * How far the beast is on its way, for whoever looks. When a last night ends it stops to see the sun come up, and then it
 * goes on through the pass. If there is another stretch, the game has not waited for it: it walks a little faster until it
 * is where the game says.
 */
export class Way {
  /** Steps it has taken since this player came in. */
  steps = 0;
  /** Seconds since the sun started to come up at the pass where it was. 0 if it has not. */
  light = 0;
  /** What it has walked since the last pass. After the last one of all, since the one before. */
  private walked = 0;
  /** Those of the stretches before this one. */
  private before = 0;
  /** What it still has to walk faster. */
  private owed = 0;
  /** What it has gone past the last pass. Nobody counts it but whoever looks. */
  private beyond = 0;
  private through = false;
  private won = false;
  private leg: Leg = Leg.Road;

  /** It stands there and looks at the sun. */
  get rests(): boolean {
    return this.light > 0 && this.light <= ONWARD.from;
  }
  /** It has just gone over a pass, and what there is beyond it is coming. */
  get opens(): boolean {
    return this.through && this.light > 0 && this.light < ONWARD.lasts;
  }
  /** Steps to the next pass. Less than 0 once it has left it behind. */
  get left(): number {
    return ARRIVED - this.walked - this.beyond;
  }
  /** Steps to the pass that is nearer, which may be the one before: less than 0. */
  get near(): number {
    return this.isPast ? -this.walked : this.left;
  }
  /** Seconds that the light has been at the pass that is nearer. */
  get lit(): number {
    return this.isPast || this.won ? this.light : 0;
  }
  private get isPast(): boolean {
    return this.through && this.walked < ARRIVED / 2;
  }

  step(f: Moment & Partial<Pick<FrameData, 'anew' | 'stretch'>>, { phase, leg }: Snapshot, seconds: number): void {
    const all = stepsAt(f);
    if (f.anew) this.start(f.stretch ?? 0);
    else if (this.leg === Leg.LastNight && leg === Leg.Road && phase === Phase.Playing && !this.won) this.cross(all);
    this.leg = leg;
    const won = phase === Phase.Won;
    if (won !== this.won) this.light = 0;
    this.won = won;
    if (won) {
      this.light += seconds;
      this.beyond += (this.pace * seconds * TICK_RATE) / BEAST_STRIDE;
    } else {
      this.beyond = 0;
      if (this.through) this.light += seconds;
      else this.light = 0;
    }
    this.walked = this.follow(all);
    this.steps = this.before + this.walked + this.beyond;
  }

  /** Part of its usual pace, while it sets off. */
  private get pace(): number {
    return Math.max(0, Math.min(1, (this.light - ONWARD.from) / ONWARD.eases));
  }

  private start(stretch: number): void {
    this.before = this.owed = this.walked = 0;
    this.through = stretch > 0;
    this.light = this.through ? LONG_AGO : 0;
  }

  /** `all`: what it has already walked beyond it. */
  private cross(all: number): void {
    this.before += ARRIVED;
    this.walked = this.owed = 0;
    this.through = true;
    // Nobody was looking when it did.
    this.light = all > 1 ? LONG_AGO : 0;
  }

  /** Where it is seen when it has walked as much as that. */
  private follow(all: number): number {
    if (this.light >= LONG_AGO || !this.through) return all;
    const gone = Math.max(0, all - this.owed - this.walked);
    const goes = Math.min(gone + this.owed, gone * this.pace * ONWARD.hurries);
    this.owed += gone - goes;
    // The last of it, so that nothing is left to add for ever.
    if (this.owed < 1e-3) this.owed = 0;
    return all - this.owed;
  }
}
