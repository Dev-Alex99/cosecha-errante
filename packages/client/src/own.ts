import {
  Deed,
  MOUTH,
  PLAYER,
  PLOTS,
  choreAt,
  doChore,
  eventOf,
  type Chore,
  type CropKind,
  type Farm,
  type PlayerView,
  type PlotView,
  type Snapshot,
} from '@ce/shared';
import { createDeed, happened, type DeedNow } from './render/moment.ts';

/** Something this player did that the server has not answered yet. */
interface Waiting {
  /** Of the input it came in. */
  seq: number;
  deed: Deed;
  crop: CropKind;
  chore: Chore | null;
}

interface FarmView extends Farm {
  plots: PlotView[];
}

/** Where to stand so that the key does that and nothing else. */
const placeOf = ({ plot }: Chore): { x: number; y: number } => (plot < 0 ? MOUTH : PLOTS[plot]);

/**
 * What this player does, shown without waiting for the server, and what the farm looks like once it is done. When the
 * answer comes, what the server did is not shown again, and what it did not do is undone.
 */
export class OwnDeeds {
  /** The last one, as whoever draws the body needs it. */
  readonly now: DeedNow = createDeed();
  /** The last news with everything that waits for an answer already done. */
  farm: FarmView | null = null;
  private last = 0;
  private waiting: Waiting[] = [];
  /** Ticks until the interact key does something again. The server counts the same. */
  private rest = 0;
  /** When the server started the last thing it is known to have done, and whether that one was shown before. */
  private answered = -Infinity;
  private shown = false;
  /** For each plot, the tick until which what is known of it is shown, and not what the rest of the screen shows. */
  private readonly ahead: number[] = PLOTS.map(() => -Infinity);

  /** Another connection, or nobody was looking. */
  forget(): void {
    this.waiting = [];
    this.now.deed = Deed.None;
    this.farm = null;
    this.rest = 0;
    this.answered = -Infinity;
    this.ahead.fill(-Infinity);
  }

  /** Before each input. */
  tick(): void {
    this.now.age++;
    if (this.rest > 0) this.rest--;
  }

  begin(seq: number, deed: Deed, crop: CropKind, chore: Chore | null = null): void {
    Object.assign(this.now, { deed, crop, age: 0 });
    this.last = seq;
    this.waiting.push({ seq, deed, crop, chore });
  }

  /** What the interact key does there, already done, or null. */
  interact(seq: number, x: number, y: number, crop: CropKind, s: Snapshot): Chore | null {
    const chore = this.rest > 0 ? null : choreAt(this.farm ?? s, x, y, crop);
    if (!chore) return null;
    this.rest = PLAYER.interactCooldown;
    this.begin(seq, chore.deed, chore.crop, chore);
    if (chore.plot >= 0) this.ahead[chore.plot] = Infinity;
    this.guess(s);
    return chore;
  }

  /**
   * The news say up to which input the server has read. Takes out of them what this player has already seen, and returns
   * the inputs whose deeds never happened.
   */
  settle(s: Snapshot, me: PlayerView): number[] {
    const read = this.waiting.filter(({ seq }) => seq <= s.ack);
    this.waiting = this.waiting.filter(({ seq }) => seq > s.ack);

    // The server only says the last one. Those before it in the same news are taken for done.
    const start = s.tick - me.deedAge;
    let done = -1;
    if (me.deed !== Deed.None && start > this.answered) {
      done = read.findLastIndex(({ deed, crop }) => deed === me.deed && crop === me.deedCrop);
      this.answered = start;
      this.shown = done >= 0;
    }
    // Something that only the server decides, such as falling: it is shown as that of the others.
    if (start === this.answered && !this.shown && this.waiting.length === 0) this.now.deed = Deed.None;
    if (this.shown && start === this.answered) me.deed = Deed.None;

    const undone = read.filter(({ chore }, i) => i > done || (chore !== null && !takeEvent(s, chore)));
    for (const { chore } of read)
      if (chore && chore.plot >= 0 && !this.waiting.some((w) => w.chore?.plot === chore.plot))
        this.ahead[chore.plot] = s.tick;
    if (undone.some(({ seq }) => seq === this.last)) this.now.deed = Deed.None;
    this.guess(s);
    return undone.map(({ seq }) => seq);
  }

  /** What is known of a plot when the screen shows the moment `now`, or null if this player has nothing to do with it. */
  plot(i: number, now: number): PlotView | null {
    return this.farm && !happened(this.ahead[i], now) ? this.farm.plots[i] : null;
  }

  private guess(s: Snapshot): void {
    if (this.waiting.length === 0) {
      this.farm = s;
      return;
    }
    const { phase, food, stock, plots } = s;
    const farm: FarmView = { phase, food, stock: [...stock], plots: plots.map((plot) => ({ ...plot })) };
    for (const { deed, crop, chore } of this.waiting) {
      if (deed === Deed.Use) farm.stock[crop]--;
      if (!chore) continue;
      // Somebody else may have got there first.
      const { x, y } = placeOf(chore);
      if (choreAt(farm, x, y, crop)?.deed !== chore.deed) continue;
      doChore(farm, chore);
      if (chore.plot >= 0) farm.plots[chore.plot].progress = 0;
    }
    this.farm = farm;
  }
}

/** Takes the event of that chore out of the news. False if it is not there: it was not done. */
function takeEvent({ events }: Snapshot, chore: Chore): boolean {
  const { type, x, y, a } = eventOf(chore);
  const i = events.findIndex((e) => e.type === type && e.x === x && e.y === y && e.a === a);
  if (i >= 0) events.splice(i, 1);
  return i >= 0;
}
