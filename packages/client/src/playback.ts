import { TICK_RATE, type Snapshot } from '@ce/shared';
import { happened, type Moment } from './render/moment.ts';

/** Snapshots that are kept. */
const KEPT = 24;
/** Ticks. Further than this from where it should be, it does not get there little by little. */
const FAR = 15;
/** Part of what it is off that each snapshot takes away. */
const EASES = 0.08;

/** The moment on the screen: a little behind the last snapshot, and at an even pace however they arrive. */
export class Playback implements Moment {
  a!: Snapshot;
  b!: Snapshot;
  t = 1;
  /** Its tick. It only goes back when it jumps: what has been seen does not happen again, however many frames there are. */
  now = 0;
  /** Where it should be, which a correction can take back. */
  due = 0;
  /** The tick from which the screen shows something else: see `anew`. */
  private begunAt = Infinity;
  private buffer: Snapshot[] = [];

  /** Another connection: nobody has seen what came before, and what is left of the one before is not for this one. */
  open(): void {
    this.buffer = [];
    this.begin(-Infinity);
  }

  /** With that tick another game starts. */
  begin(tick: number): void {
    this.begunAt = Math.min(this.begunAt, tick);
  }

  /** The screen should be `behind` ticks behind it. What nobody sees can jump. */
  add(s: Snapshot, behind: number, unseen: boolean): void {
    const { buffer } = this;
    // While nobody plays, the server repeats the same moment: two of them leave no time between to interpolate.
    if (buffer.at(-1)?.tick === s.tick) buffer.pop();
    buffer.push(s);
    if (buffer.length > KEPT) buffer.shift();
    const target = s.tick - behind,
      drift = target - this.due;
    if (unseen || Math.abs(drift) > FAR) this.now = this.due = target;
    else this.due += drift * EASES;
  }

  /** A frame. There must be some snapshot. */
  step(dt: number): void {
    const { buffer } = this;
    this.due = Math.min(this.due + dt * TICK_RATE, buffer.at(-1)!.tick);
    this.now = Math.max(this.now, this.due);
    let i = buffer.length - 1;
    while (i > 0 && buffer[i - 1].tick > this.now) i--;
    const b = (this.b = buffer[i]),
      a = (this.a = buffer[Math.max(0, i - 1)]);
    this.t = b === a ? 1 : Math.max(0, Math.min(1, (this.now - a.tick) / (b.tick - a.tick)));
  }

  /** Whether what is seen now does not follow from what was seen until now. It is said once. */
  anew(): boolean {
    const does = happened(this.begunAt, this.now);
    if (does) this.begunAt = Infinity;
    return does;
  }
}
