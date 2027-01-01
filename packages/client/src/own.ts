import {
  BUILDINGS,
  Deed,
  Ev,
  Grip,
  CROPS,
  Leg,
  MOUTH,
  PLAYER,
  PLOTS,
  RUINS,
  Stage,
  canUseCrop,
  choreAt,
  computeShell,
  computeStats,
  doChore,
  isIced,
  eventsOf,
  gripped,
  handOver,
  reachOf,
  weptFrom,
  reap,
  stepMover,
  type Chore,
  type CropKind,
  type Eater,
  type Farm,
  type GameEvent,
  type Mover,
  type PlayerInput,
  type PlayerView,
  type PlotView,
  type Snapshot,
  type Village,
} from '@ce/shared';
import { Rescues } from './rescues.ts';
import { createDeed, happened, type DeedNow } from './render/moment.ts';

/** Something this player did that the server has not answered yet. */
interface Waiting {
  /** Of the input it came in. */
  seq: number;
  deed: Deed;
  crop: CropKind;
  chore: Chore | null;
  /** Where they stood. */
  x: number;
  y: number;
  /** What everybody would see of that chore. The first one is always there; the rest, if it was better than usual. */
  events: readonly GameEvent[];
  /** The plots it changes. */
  plots: readonly number[];
}

interface FarmView extends Farm {
  plots: PlotView[];
}

/** Where to stand so that the key does that and nothing else. */
const placeOf = ({ plot, building }: Chore): { x: number; y: number } => {
  if (building !== undefined) return BUILDINGS[building].at;
  return plot < 0 ? MOUTH : PLOTS[plot];
};

/**
 * What this player does, shown without waiting for the server, and what the farm looks like once it is done. When the
 * answer comes, what the server did is not shown again, and what it did not do is undone.
 */
export class OwnDeeds {
  /** The last one, as whoever draws the body needs it. */
  readonly now: DeedNow = createDeed();
  /** The last news with everything that waits for an answer already done. */
  farm: FarmView | null = null;
  /** The same with what the group rebuilds. */
  village = RUINS;
  /** As the server knows it. */
  private known = RUINS;
  /** Of this player, with the last upgrade that the server has given them. */
  stats = computeStats([]);
  /** The same with the shell, which is that of all. */
  shell = computeShell([]);
  readonly rescues = new Rescues();
  private last = 0;
  private waiting: Waiting[] = [];
  /** Ticks until the interact key does something again. The server counts the same. */
  private rest = 0;
  /** What that key has done since it went down. The server counts the same. */
  private grip: Grip = Grip.Open;
  /** When the server started the last thing it is known to have done, and whether that one was shown before. */
  private answered = -Infinity;
  private shown = false;
  /** For each plot, the tick until which what is known of it is shown, and not what the rest of the screen shows. */
  private readonly ahead = new Map<number, number>();

  /** Another connection, or nobody was looking. */
  forget(): void {
    this.waiting = [];
    this.now.deed = Deed.None;
    this.farm = null;
    this.rest = 0;
    this.ahead.clear();
    this.rescues.forget();
  }

  /** What has been rebuilt, as of the news that come next. */
  learn(village: Village): void {
    this.known = village;
    if (this.waiting.length === 0) this.village = village;
  }

  /** Before what each input does. */
  tick(buttons = 0): void {
    this.now.age++;
    this.grip = gripped(this.grip, buttons);
    if (this.rest > 0) this.rest--;
  }

  begin(s: Snapshot, seq: number, deed: Deed, crop: CropKind, chore: Chore | null = null, x = 0, y = 0): void {
    const events = chore ? eventsOf(this.farm ?? s, chore, this.stats, this.shell) : [];
    const plots = chore ? reachOf(this.farm ?? s, chore, this.stats, this.shell) : [];
    Object.assign(this.now, { deed, crop, age: 0 });
    this.last = seq;
    this.waiting.push({ seq, deed, crop, chore, x, y, events, plots });
    this.guess(s);
  }

  /** What the interact key does there, already done, as everybody will see it. Nothing if it does nothing. `me`: as the server knows them. */
  interact(
    seq: number,
    m: Mover,
    crop: CropKind,
    s: Snapshot,
    me: Pick<Eater, 'hp' | 'guarded'> | null = null,
  ): readonly GameEvent[] {
    if (this.rest > 0) return [];
    const { x, y, run } = m,
      fresh = this.grip === Grip.Fresh ? this.stats : null,
      eater = me && fresh && fresh.appetite > 0 ? this.fed({ hp: me.hp, guarded: me.guarded, run }) : null;
    const chore = choreAt(this.farm ?? s, this.village, x, y, crop, fresh, eater);
    this.grip = Grip.Used;
    if (!chore) return [];
    this.goOn(m, chore);
    this.rest = PLAYER.interactCooldown;
    this.begin(s, seq, chore.deed, chore.crop, chore, x, y);
    const { events, plots } = this.waiting.at(-1)!;
    for (const plot of plots) this.ahead.set(plot, Infinity);
    return events;
  }

  /** With what they have already eaten. */
  private fed({ hp, run, guarded }: Eater): Eater {
    for (const { deed, crop } of this.waiting) {
      if (deed !== Deed.Eat) continue;
      const { heals = 0, guards } = CROPS[crop].eaten;
      hp += heals;
      guarded ||= guards === true;
    }
    return { hp, run, guarded };
  }

  /** Whether they ate something in that input. */
  ate(seq: number): boolean {
    return this.waiting.some((one) => one.seq === seq && one.deed === Deed.Eat);
  }

  /** Where these take whoever is where the news say. What they did with each one also changes how they walk after it. */
  replay(m: Mover, inputs: readonly PlayerInput[], s: Snapshot): void {
    for (const input of inputs) {
      stepMover(m, input, this.stats, canUseCrop(s, input.crop), s.leg === Leg.Village);
      const chore = this.waiting.find(({ seq, chore }) => seq === input.seq && chore)?.chore;
      if (chore) this.goOn(m, chore);
    }
  }

  /** How what they have just done changes the way they walk, in the same order as on the server. */
  private goOn(m: Mover, chore: Chore): void {
    reap(m, chore, this.stats);
    if (chore.deed === Deed.Eat) m.run = Math.max(m.run, CROPS[chore.crop].eaten.runs ?? 0);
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
    if (start > this.answered) {
      done = read.findLastIndex(({ deed, crop }) => deed === me.deed && crop === me.deedCrop);
      this.answered = start;
      this.shown = done >= 0;
    }
    // Something that only the server decides, such as falling: it is shown as that of the others.
    if (!this.shown && this.waiting.length === 0) this.now.deed = Deed.None;
    if (this.shown) me.deed = Deed.None;

    const missing: GameEvent[] = [];
    const undone = read.filter(({ events }, i) => i > done || !takeEvents(s, events, me.id, missing));
    for (const { plots } of read)
      for (const plot of plots) if (!this.waiting.some((w) => w.plots.includes(plot))) this.ahead.set(plot, s.tick);
    if (undone.some(({ seq }) => seq === this.last)) this.now.deed = Deed.None;
    this.guess(s);
    const never = undone.map(({ seq }) => seq);
    this.rescues.settle(s.ack, never, missing);
    return never;
  }

  /** What is known of a plot when the screen shows the moment `now`, or null if this player has nothing to do with it. */
  plot(i: number, now: number): PlotView | null {
    return this.farm && !happened(this.ahead.get(i) ?? -Infinity, now) ? this.farm.plots[i] : null;
  }

  /** What their body does, `k` of a tick later. */
  draw(to: DeedNow, k: number): void {
    const { deed, crop, age } = this.now;
    to.deed = deed;
    to.crop = crop;
    to.age = age + k;
  }

  /** The plots of the screen, with what this player has done to them. */
  drawPlots(to: PlotView[], seen: readonly PlotView[], now: number): void {
    to.length = seen.length;
    for (let i = 0; i < seen.length; i++) to[i] = this.plot(i, now) ?? seen[i];
  }

  private guess(s: Snapshot): void {
    this.village = this.known;
    if (this.waiting.length === 0) {
      this.farm = s;
      return;
    }
    const { phase, leg, food, stock, plots } = s;
    const farm: FarmView = { phase, leg, food, stock: [...stock], plots: plots.map((plot) => ({ ...plot })) };
    for (const { deed, crop, chore, x: fromX, y: fromY } of this.waiting) {
      if (deed === Deed.Use || deed === Deed.Eat) farm.stock[crop]--;
      // What they cry waters, and then it is not dry for the next one.
      if (deed === Deed.Eat)
        for (const i of weptFrom(farm, fromX, fromY, crop))
          Object.assign(farm.plots[i], { stage: Stage.Growing, progress: 0 });
      if (!chore || deed === Deed.Eat) continue;
      // Somebody else may have got there first.
      const { x, y } = placeOf(chore);
      const now = choreAt(farm, this.village, x, y, crop);
      if (now?.deed !== chore.deed || now.relic !== chore.relic) continue;
      // What comes out from under the ice goes on as it was.
      const touched = isIced(farm, chore) ? [] : reachOf(farm, chore, this.stats, this.shell);
      doChore(farm, chore, this.stats, this.shell);
      if (chore.building !== undefined)
        this.village = handOver(this.village, chore.building, chore.relic === undefined ? crop : null);
      const waters = chore.deed === Deed.Water,
        patient = waters && this.stats.patience > 1,
        wild = waters && this.stats.wild > 1;
      for (const i of touched) Object.assign(farm.plots[i], { progress: 0, patient, wild });
    }
    this.farm = farm;
  }
}

/**
 * Takes what everybody sees of a chore of `me` out of the news. False if it is not there: it was not done. What is thrown
 * all goes to the same mouth, and says who did it: that of somebody else has still to be seen. How many plants came out
 * may not be as many as were seen. Those that are not there go to `missing`.
 */
function takeEvents({ events }: Snapshot, own: readonly GameEvent[], me: number, missing: GameEvent[]): boolean {
  const found = own.map((event) => {
    const { type, x, y, a } = event;
    const i = events.findIndex(
      (e) =>
        e.type === type &&
        e.x === x &&
        e.y === y &&
        (e.a === a || type === Ev.Haul) &&
        (type !== Ev.Toss || e.target === me),
    );
    if (i >= 0) events.splice(i, 1);
    else missing.push(event);
    return i >= 0;
  });
  return found[0] ?? true;
}
