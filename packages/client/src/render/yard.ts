import {
  Deed,
  Ev,
  Leg,
  PLOTS,
  PLOTS_OPEN,
  Phase,
  Stage,
  TICK_RATE,
  type CropKind,
  type PlayerView,
  type PlotView,
  type Snapshot,
} from '@ce/shared';
import { RAMPS, colour } from '../art/palette.ts';
import type { Act } from '../entities/card.ts';
import { cardOf } from '../entities/events.ts';
import type { Cast } from './cast.ts';
import { createFrame, playerOf, type FrameData } from './moment.ts';
import type { Scene } from './layers.ts';

// What grows on the shell while nobody plays: a garden with somebody who looks after it. It is no game, but what there is
// to draw of one. When a game starts, each thing gives way to what there is in it, one after another.

/** Who looks after it: the first one of the team, who is there when a game starts. */
export const KEEPER = 0;
/** How each plot is when the page opens: its crop, and how far it has got. Less than 0, it is thirsty; from 1, ripe. */
const GARDEN: readonly (readonly [crop: CropKind, grown: number])[] = [
  [0, 0.75],
  [0, 0.4],
  [0, 1],
  [1, 1],
  [1, 1],
  [1, 0.5],
  [2, 0.7],
  [2, 1],
  [2, 0.3],
  [0, 1],
  [2, 1],
  [1, -1],
];
/** Seconds that a plant takes to get ripe, and that it waits at least for somebody to pull it out. */
const GROWS = 50,
  WAITS = 20;
/** Units per second that whoever looks after it walks, and the seconds of each chore and of looking at it after. */
const PACE = 52,
  CHORE = 0.95,
  RESTS = [0.5, 2.6, 0.3, 1.4] as const;
/** Where they stand, from the middle of the plot: beside it, so that it can be seen. */
const BESIDE = { x: 15, y: 9 } as const;
/** Seconds from one plot to the next one when it all comes up, and when it all gives way, and what a plant takes to come up. */
const UP = 0.07,
  AWAY = 0.045,
  SPROUTS = 0.55;
/** Seconds after which it has all given way. */
const GONE = 1;
/** Seconds from one that shines to the next one, and its sparks. */
const GLINTS = 1.3,
  SPARK = { tint: colour(RAMPS.corn[4]), life: 0.6, from: 1.3, to: 0.2 } as const,
  SPARKS = [
    [-4, -9, 0],
    [3, -14, 0.25],
    [6, -4, 0.4],
  ] as const;
/** What they run to their place when a game starts. */
const RUNS = 170;
/** With more ticks than that since the room was last seen, whoever had the tab hidden finds the game already under way. */
const MISSED = TICK_RATE;

/** From the heart out. */
const ORDER = PLOTS.slice(0, PLOTS_OPEN[0])
  .map(({ x, y }, i) => ({ i, far: Math.hypot(x, y) + x * 0.2 }))
  .toSorted((a, b) => a.far - b.far)
  .reduce<number[]>((turns, { i }, turn) => ((turns[i] = turn), turns), []);

type Ground = Pick<Cast, 'show' | 'isHere' | 'sown'>;
/** What a snapshot says, but for where whoever looked after it is. The same objects in every frame. */
interface Copy {
  readonly s: Snapshot;
  readonly players: PlayerView[];
  readonly one: PlayerView;
}
const createCopy = (): Copy => ({ s: {} as Snapshot, players: [], one: {} as PlayerView });
interface Bed extends PlotView {
  /** See `GARDEN`. */
  grown: number;
  ripeFor: number;
}

export class Yard {
  private readonly beds: Bed[] = GARDEN.map(([crop, grown], i) => ({
    crop,
    grown,
    ripeFor: grown >= 1 ? WAITS * (1 - ORDER[i] / 12) : 0,
    stage: Stage.Empty,
    progress: 0,
    patient: false,
    wild: false,
    compost: false,
    frozen: false,
    waits: false,
  }));
  private readonly keeper = {
    id: KEEPER,
    x: PLOTS[11].x - BESIDE.x,
    y: PLOTS[11].y + BESIDE.y,
    aim: 0,
    hp: 100,
    crop: 0 as CropKind,
    downed: false,
    moving: false,
    invuln: false,
    absent: false,
    revive: 0,
    deed: Deed.None as Deed,
    deedCrop: 0 as CropKind,
    deedAge: 255,
    dashT: 0,
  };
  private readonly still: FrameData;
  /** The plot they go to, or where they are. */
  private goal = 11;
  private rests = 0.8;
  private turn = 0;
  /** Seconds to the next one that shines, and which was the last one. */
  private glints: number = GLINTS;
  private glinted = 0;
  /** Seconds since it came up, or since it began to give way. If a game was there before it, it has nothing to give way to. */
  private since = Infinity;
  /** Whether it is what there is on the shell, and which plots are of the game already. */
  private isThere = false;
  /** The team waits on it. */
  private isRoom = false;
  /** The tick in which that was last seen. */
  private waitedAt = 0;
  private readonly gone: boolean[] = GARDEN.map(() => false);
  /** Of the way of whoever looks after it to their place in the team, from 1 to 0. */
  private left = 0;
  /** What is drawn of a game while it takes the place of this. */
  private mixed: FrameData | null = null;
  private readonly mine = { ...createFrame({} as FrameData, [], 0).mine, moving: true };
  private readonly before = createCopy();
  private readonly after = createCopy();
  private readonly plots: PlotView[] = [];
  private readonly scene: Scene;
  private readonly cast: Ground;

  constructor(scene: Scene, cast: Ground) {
    this.scene = scene;
    this.cast = cast;
    const s = {
      tick: 0,
      ack: 0,
      phase: Phase.Playing,
      leg: Leg.Road,
      night: false,
      clock: 0,
      day: 1,
      beastHp: 300,
      food: 50,
      content: false,
      walk: 1,
      haste: 0,
      progress: 0,
      stock: [],
      players: [this.keeper],
      plots: [],
      enemies: new Map(),
      shots: new Map(),
      pickups: new Map(),
      events: [],
    } as unknown as FrameData['b'];
    this.still = createFrame({ a: s, b: s, t: 1 }, this.beds, 0);
  }

  /**
   * What is drawn on the shell: this, a game or something of both. While the team waits in the room it is still the garden,
   * but whoever looked after it has gone to their place. `unseen`: nobody can see it yet.
   */
  step(dt: number, f: FrameData | null, unseen: boolean): FrameData {
    const { calm } = this.scene,
      isThere = f === null || f.b.phase === Phase.Lobby;
    if (isThere && !this.isThere) this.since = unseen || calm ? Infinity : 0;
    if (!isThere && this.isThere) {
      // Only whoever was in the room sees it being gathered. Of a game that had already begun, there is nothing else to see.
      const sees = this.isRoom && f.b.tick - this.waitedAt <= MISSED;
      this.since = sees ? 0 : Infinity;
      if (!sees) this.left = 0;
      this.gone.fill(false);
    }
    this.isThere = isThere;
    this.isRoom = isThere && f !== null;
    if (isThere && f) this.waitedAt = f.b.tick;
    this.since += dt;
    if (isThere) {
      if (!calm) this.grow(dt);
      this.show();
    }
    if (!f) {
      if (!calm) {
        this.tend(dt);
        this.shine(dt);
      }
      this.left = calm ? 0 : 1;
      this.cast.isHere(KEEPER);
      return this.still;
    }
    return !isThere && this.since > GONE && this.left === 0 ? f : this.giveWay(f, dt);
  }

  /** What each plot looks like. */
  private show(): void {
    for (let i = 0; i < this.beds.length; i++) {
      const bed = this.beds[i],
        up = Math.min(1, Math.max(0, (this.since - ORDER[i] * UP) / SPROUTS));
      const grown = bed.grown < 0 ? bed.grown : bed.grown * up;
      bed.progress = Math.min(1, grown);
      bed.stage =
        up === 0 || bed.grown === 0 ? Stage.Empty : bed.grown < 0 ? Stage.Dry : grown >= 1 ? Stage.Ripe : Stage.Growing;
    }
  }

  private grow(dt: number): void {
    for (const bed of this.beds) {
      if (bed.grown > 0 && bed.grown < 1) bed.grown = Math.min(1, bed.grown + dt / GROWS);
      if (bed.grown >= 1) bed.ripeFor += dt;
    }
  }

  private tend(dt: number): void {
    const { keeper } = this;
    keeper.deedAge = Math.min(255, keeper.deedAge + dt * TICK_RATE);
    if (this.rests > 0) {
      this.rests -= dt;
      keeper.moving = false;
      return;
    }
    const plot = PLOTS[this.goal],
      dx = plot.x - BESIDE.x - keeper.x,
      dy = plot.y + BESIDE.y - keeper.y,
      far = Math.hypot(dx, dy),
      goes = Math.min(far, PACE * dt);
    if (far > 0.5) {
      keeper.moving = true;
      keeper.aim = Math.atan2(dy, dx);
      keeper.x += (dx / far) * goes;
      keeper.y += (dy / far) * goes;
      return;
    }
    keeper.moving = false;
    keeper.aim = -0.1;
    this.work(this.goal);
  }

  /** One of those that are ripe catches the light, now and then. */
  private shine(dt: number): void {
    this.glints -= dt;
    if (this.glints > 0) return;
    this.glints = GLINTS;
    const { beds } = this;
    for (let k = 1; k <= beds.length; k++) {
      const i = (this.glinted + k * 5) % beds.length;
      if (beds[i].stage !== Stage.Ripe) continue;
      this.glinted = i;
      for (const [x, y, late] of SPARKS)
        this.scene.fx.add('px', PLOTS[i].x + x, PLOTS[i].y + y, {
          ...SPARK,
          life: SPARK.life + late,
          vy: -7 - late * 10,
        });
      return;
    }
  }

  private work(i: number): void {
    const bed = this.beds[i],
      { x, y } = PLOTS[i],
      { keeper } = this;
    const does = (deed: Deed, type: number): void => {
      Object.assign(keeper, { deed, deedCrop: bed.crop, deedAge: 0 });
      this.cast.show(this.cardFor(type, bed.crop), x, y, bed.crop);
      this.rests = CHORE;
    };
    if (bed.grown >= 1 && bed.ripeFor >= WAITS) {
      does(Deed.Harvest, Ev.Harvest);
      bed.grown = bed.ripeFor = 0;
    } else if (bed.grown === 0) {
      does(Deed.Plant, Ev.Plant);
      bed.grown = -1;
    } else if (bed.grown < 0) {
      does(Deed.Water, Ev.Water);
      bed.grown = 0.02;
    } else {
      this.goal = this.next();
      this.rests = RESTS[this.turn++ % RESTS.length];
    }
  }
  private cardFor(type: number, crop: CropKind): Act {
    return cardOf({ type, a: crop, target: 0, x: 0, y: 0 } as Parameters<typeof cardOf>[0]);
  }

  /** The nearest one that needs them. With nothing to do, the one that is going to be ripe. */
  private next(): number {
    const { keeper, beds } = this;
    let best = this.goal,
      least = Infinity;
    for (let i = 0; i < beds.length; i++) {
      const { grown, ripeFor } = beds[i],
        needs = grown <= 0 || ripeFor >= WAITS;
      if (i === this.goal) continue;
      const far = Math.hypot(PLOTS[i].x - keeper.x, PLOTS[i].y - keeper.y) + (needs ? 0 : 400 - grown * 100);
      if (far < least) {
        least = far;
        best = i;
      }
    }
    return best;
  }

  /** One plot after another is what the game says, and whoever looked after them goes to their place. */
  private giveWay(f: FrameData, dt: number): FrameData {
    const mixed = Object.assign((this.mixed ??= { ...f }), f),
      { plots, beds } = this;
    plots.length = 0;
    for (let i = 0; i < Math.max(beds.length, f.plots.length); i++) {
      // What somebody has in a plot of the game goes before.
      const isFree = f.plots[i] === undefined || f.plots[i].stage === Stage.Empty,
        isLeft = i < beds.length && isFree && (this.isThere || this.since < ORDER[i] * AWAY);
      if (!isLeft && i < beds.length && !this.gone[i]) {
        this.gone[i] = true;
        const { stage, crop } = beds[i],
          { x, y } = PLOTS[i];
        if (isFree && (stage === Stage.Ripe || stage === Stage.Growing))
          this.cast.show(this.cardFor(Ev.Harvest, crop), x, y, crop);
        beds[i].stage = Stage.Empty;
      }
      plots.push(isLeft ? beds[i] : (f.plots[i] ?? beds[i]));
    }
    mixed.plots = plots;
    if (this.isRoom) this.sow(this.cast.sown?.in(plots) ?? plots);
    this.bringHome(mixed, f, dt);
    return mixed;
  }

  /** The crops that the team chooses to carry are seen in its beds: they are the ones that will be gathered. */
  private sow(chosen: readonly PlotView[]): void {
    if (chosen === this.plots) return;
    for (let i = 0; i < this.beds.length; i++) {
      this.beds[i].crop = chosen[i].crop;
      this.beds[i].grown = 1;
    }
  }

  private bringHome(mixed: FrameData, f: FrameData, dt: number): void {
    const isMe = f.me === KEEPER,
      there = playerOf(f.b, KEEPER);
    // Whoever plays is seen where they are from the first moment, however soon they set off.
    if (!there || (isMe && !this.isThere)) this.left = 0;
    if (!there || this.left === 0) return;
    const to = isMe ? f : there,
      dx = this.keeper.x - to.x,
      dy = this.keeper.y - to.y;
    this.left = Math.max(0, this.left - (RUNS * dt) / (Math.hypot(dx, dy) || 1));
    const x = dx * this.left,
      y = dy * this.left,
      aim = Math.atan2(-dy, -dx);
    if (isMe) {
      mixed.x = f.x + x;
      mixed.y = f.y + y;
      mixed.aim = aim;
      mixed.mine = this.mine;
      return;
    }
    mixed.a = this.moved(this.before, f.a, x, y, aim);
    mixed.b = this.moved(this.after, f.b, x, y, aim);
  }
  private moved({ s, players, one }: Copy, now: Snapshot, x: number, y: number, aim: number): Snapshot {
    Object.assign(s, now);
    players.length = 0;
    for (const p of now.players) players.push(p.id === KEEPER ? Object.assign(one, p) : p);
    s.players = players;
    one.x += x;
    one.y += y;
    one.aim = aim;
    one.moving = true;
    return s;
  }

  /** How much of the light of each lantern is left from the night, from 0 to 1. */
  get lit(): number {
    return this.isThere ? 1 : Math.max(0, 1 - this.since / 0.9);
  }
}
