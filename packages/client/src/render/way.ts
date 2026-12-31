import { BEAST, DAY_TICKS, Leg, Phase, STOP, TICK_RATE, isLastNight, isStop, type Snapshot } from '@ce/shared';
import { DOWNHILL, FALSE_DAWN, ONWARD } from '../entities/pass.ts';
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

/** Seconds of the day of the village that have gone by at that moment, which the snapshots only tell by quarters. */
const sinceDawn = ({ a, b, t }: Moment): number =>
  ((a.clock <= b.clock ? lerp(a.clock, b.clock, t) : b.clock) * DAY_TICKS) / TICK_RATE;

/** Seconds that it walks at full pace on its way down, once what it takes to set off and to stop is taken out. */
const GOES = STOP.arrives / TICK_RATE - ONWARD.from - DOWNHILL.eases;
/** Steps from a pass down to the village by that second of its day: it sets off little by little, and so it stops. */
export function downhill(seconds: number): number {
  const { eases, steps } = DOWNHILL;
  const left = (at: number): number => Math.max(0, Math.min(eases, at)) ** 2 / (2 * eases) + Math.max(0, at - eases);
  const at = seconds - ONWARD.from;
  return (steps * Math.min(GOES, left(at) - left(at - GOES))) / GOES;
}

/** With more seconds than this between the clock of the screen and that of the game, that of the game is right. */
const DRIFT = 0.5;
/** So long that nothing is left to see of what happened then. */
const LONG_AGO = 1e3;

/**
 * How far the beast is on its way, for whoever looks. When a last night ends it stops to see the sun come up, and then it
 * goes on through the pass: down to the village, where it lies until the next day, or beyond, if it was the last one.
 */
export class Way {
  /** Steps it has taken since this player came in. */
  steps = 0;
  /** Seconds since the sun started to come up at the pass where it was. 0 if it has not. */
  light = 0;
  /** What it has walked since the village, or since the game started. */
  private walked = 0;
  /** From the last pass down to it, so far. */
  private down = 0;
  /** What it had walked when it got to the last pass. */
  private before = 0;
  /** What it has gone past the last pass of all. Nobody counts it but whoever looks. */
  private beyond = 0;
  private through = false;
  private won = false;
  /** Seconds since the sun of the last pass started to come up for nothing. 0 if it has not. */
  private deceit = 0;
  /** Seconds of the day of the village, at the pace of the screen. */
  private today = 0;
  leg: Leg = Leg.Road;

  /** It is the day of the village. */
  get stops(): boolean {
    return isStop(this);
  }
  /** That day, the part of its way down that it has walked. */
  get comes(): number {
    return this.stops ? this.down / DOWNHILL.steps : 0;
  }

  /** Seconds until that day ends. */
  get stays(): number {
    return this.stops ? DAY_TICKS / TICK_RATE - this.today : 0;
  }

  /** It stands there and looks at the sun. */
  get rests(): boolean {
    return this.light > 0 && this.light <= ONWARD.from;
  }
  /** It has just gone over a pass, and what there is beyond it is coming. */
  get opens(): boolean {
    return this.through && this.light < ONWARD.lasts;
  }
  /** Steps to the village. Less than 0 once it has left it behind. */
  get toVillage(): number {
    return DOWNHILL.steps - this.down - this.walked;
  }
  /** Steps to the next pass. Less than 0 once it has left it behind. */
  get left(): number {
    return ARRIVED - this.walked - this.beyond + (this.through ? DOWNHILL.steps - this.down : 0);
  }
  /** Steps to the pass that is nearer, which may be the one before: less than 0. */
  get near(): number {
    return this.isPast ? -this.walked - this.down : this.left;
  }
  /** Seconds that the light has been at the pass that is nearer. */
  get lit(): number {
    if (this.deceit > 0) return this.shut < 1 ? Math.min(this.deceit, FALSE_DAWN.until) : 0;
    return this.isPast || this.won ? this.light : 0;
  }
  /** How much of that light is gone again, from 0 to 1: somebody stands in front of the sun. */
  get shut(): number {
    return Math.max(0, Math.min(1, (this.deceit - FALSE_DAWN.until) / FALSE_DAWN.goes));
  }
  private get isPast(): boolean {
    return this.through && this.walked < ARRIVED / 2;
  }

  step(f: Moment & Partial<Pick<FrameData, 'anew' | 'stretch'>>, now: Snapshot, seconds: number): void {
    const { phase, leg } = now,
      stops = isStop(now),
      returns = leg === Leg.Return && phase === Phase.Playing && !f.anew;
    if (f.anew) this.start((f.stretch ?? 0) > 0 || stops);
    else if (this.leg === Leg.LastNight && !isLastNight(leg) && phase === Phase.Playing && !this.won)
      this.cross(!stops || sinceDawn(f) > 1);
    if (!returns) this.deceit = 0;
    else if (this.leg === Leg.LastNight || this.deceit > 0) this.deceit += seconds;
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
    }
    const today = stops ? sinceDawn(f) : 0;
    this.today += seconds;
    if (Math.abs(this.today - today) > DRIFT) this.today = today;
    if (stops) this.down = Math.max(this.down, downhill(this.today));
    else if (this.through) this.down = DOWNHILL.steps;
    // At the village its next way has not started, and what the snapshots tell of the last one is over.
    this.walked = stops ? 0 : stepsAt(f);
    this.steps = this.before + this.down + this.walked + this.beyond;
  }

  /** Part of its usual pace, while it sets off. */
  private get pace(): number {
    return Math.max(0, Math.min(1, (this.light - ONWARD.from) / ONWARD.eases));
  }

  private start(through: boolean): void {
    this.before = this.down = this.beyond = 0;
    this.through = through;
    this.light = through ? LONG_AGO : 0;
  }

  /** `unseen`: nobody was looking when it did. */
  private cross(unseen: boolean): void {
    this.before += this.down + ARRIVED;
    this.down = 0;
    this.through = true;
    this.light = unseen ? LONG_AGO : 0;
  }
}
