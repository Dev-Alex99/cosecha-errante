import {
  Btn,
  CROPS,
  DT,
  EnemyKind,
  MOUTH,
  PLOTS,
  Phase,
  Stage,
  sec,
  type GameHost,
  type PlayerInput,
  type World,
} from '@ce/shared';
import type { Game } from '../game.ts';
import type { Hud } from '../hud.ts';
import type { Controls } from '../input.ts';
import type { Link } from '../net.ts';
import type { Cast } from '../render/cast.ts';
import type { FrameData } from '../render/moment.ts';
import type { View } from '../render/view.ts';
import { clamp } from '../hill/curves.ts';
import { CUTS } from './script.ts';

// What happens on the shell while the scene goes on. There is no film: it is a game like any other, whose world is
// touched before each tick, so that everything in it looks, moves and sounds as when somebody plays.

const noop = (): void => {};

/** The page that only looks: it has no server, no store and nobody at the keys. */
class Stagehand implements Link {
  readonly waits = false;
  onMessage: Link['onMessage'] = noop;
  onSnapshot: Link['onSnapshot'] = noop;
  onStatus: Link['onStatus'] = noop;
  before: () => void = noop;
  private acc = 0;
  readonly host: GameHost;
  constructor(host: GameHost) {
    this.host = host;
  }
  open(): void {
    for (let i = 0; i < PEOPLE; i++) this.host.join();
    this.host.command(0, { t: 'start' });
    this.onMessage({ t: 'welcome', id: 0, code: '', token: '', snapshotEvery: 1 });
  }
  sendInput(i: PlayerInput): void {
    this.host.input(0, i);
  }
  send(): void {}
  update(dt: number): void {
    this.acc = Math.min(this.acc + dt, DT * 5);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.before();
      const out = this.host.step()?.get(0);
      if (!out) continue;
      if (out.run) this.onMessage({ t: 'run', run: out.run });
      this.onSnapshot(out.snapshot);
    }
  }
  leave(): Promise<void> {
    return Promise.resolve();
  }
}

/** What it takes from the parts of the code that everybody who plays needs. */
export interface Tools {
  Game: typeof Game;
  GameHost: typeof GameHost;
  cast: Cast;
}

const PEOPLE = 3;
/** Where each one is while the hill sleeps, and in which seconds they do something: harvest, plant and water. */
const FARMING = [
  { x: -78, y: 90 },
  { x: -146, y: 90 },
  { x: 60, y: -52 },
] as const;
const CHORES: readonly (readonly number[])[] = [[0.75, 1.5, 2.25], [0.3, 1.05, 1.8, 3.6], []];
/** What they start with. */
const RIPE = [6, 8] as const;

/** In the evening, and whoever goes to feed the beast. */
const EVENING = [
  { x: 60, y: 48 },
  { x: 168, y: 26 },
  { x: 40, y: -30 },
] as const;
const FEEDER = 1;
/** Seconds of the evening after which it is night. */
const FALLS = CUTS.night - CUTS.feed;
/** Seconds of the night: when each plant wakes up, and when whoever feeds the beast goes back to the garden. */
const WAKES = [
  [9, 1.4],
  [10, 1.9],
  [11, 2.4],
] as const;
const GOES_BACK = 0.5,
  FIGHTS = 1.5;
/** Where they go back to. */
const POST = { x: 132, y: 46 };

export class Night {
  /** Since the evening came. Less than 0 while it is still day. */
  private evening = -1;
  private isNight = false;
  /** Seconds since it all started. */
  private day = 0;
  private readonly link: Stagehand;
  private readonly game: Game;
  private readonly view: View;
  private readonly cast: Cast;
  private last: FrameData | null = null;
  /** Nothing is painted while the scene goes on to a later moment. */
  private blind = false;
  /** The sun has got up to there from the right, and what it finds is not there any more. */
  sun = Infinity;

  constructor(view: View, { Game: OneGame, GameHost: Host, cast }: Tools) {
    this.view = view;
    this.cast = cast;
    this.link = new Stagehand(new Host(1, () => 7));
    const screen = {
      render: (dt: number, f: FrameData | null) => {
        this.last = f;
        if (!this.blind) view.render(dt, f && this.sun < Infinity ? this.untilSun(f) : f);
      },
      keep: noop,
      sight: view.sight,
    } as unknown as View;
    // It is a game without its interface.
    const mute = new Proxy({}, { get: () => noop }) as Hud;
    const hands = { crop: 0, carry: noop, sample: () => this.handsOf(0) } as unknown as Controls;
    this.game = new OneGame(this.link, screen, cast, mute, hands);
    this.link.onMessage = (m) => {
      if (m.t === 'welcome') this.game.welcome(m.id, m.snapshotEvery);
      else if (m.t === 'run') this.game.updateRun(m.run);
    };
    this.link.open();
    this.farm();
    this.link.before = () => this.direct();
  }

  private get world(): World {
    return this.link.host.world;
  }

  frame(dt: number): void {
    this.day += dt;
    if (this.evening >= 0) this.evening += dt;
    if (!this.isNight && this.evening >= FALLS) this.fall();
    this.game.frame(dt);
  }

  /** So many seconds more, at once. */
  run(seconds: number): void {
    this.blind = true;
    for (let left = seconds; left > 0; left -= DT) this.frame(DT);
    this.blind = false;
  }
  get seconds(): number {
    return Math.max(0, this.evening);
  }

  /** The garden, by day. */
  private farm(): void {
    const w = this.world;
    Object.assign(w, { enemies: [], food: 60, clock: 0 });
    w.plots.forEach((plot, i) => {
      const crop = (i % 3) as 0 | 1 | 2,
        ripe = Math.floor(i / 3) % 2 === 1;
      Object.assign(plot, {
        stage: ripe ? Stage.Ripe : Stage.Growing,
        crop,
        t: ripe ? 10 : Math.round(CROPS[crop].grow * (0.3 + (i % 3) * 0.25)),
      });
    });
    for (const plot of RIPE) Object.assign(w.plots[plot], { stage: Stage.Ripe, crop: plot === 6 ? 0 : 2, t: 10 });
    w.stock = w.stock.map(() => 4);
    this.place(FARMING);
  }
  private place(where: readonly { x: number; y: number }[]): void {
    where.forEach((at, id) => Object.assign(this.world.players.get(id)!.mover, at));
  }

  /** The last light of the day. Some of what is ripe has been waiting for too long. */
  comeEvening(): void {
    const w = this.world;
    this.evening = 0;
    w.stock = w.stock.map(() => 6);
    for (const [plot] of WAKES) Object.assign(w.plots[plot], { stage: Stage.Ripe, crop: plot % 3, t: 10 });
    this.place(EVENING);
  }

  private fall(): void {
    const w = this.world;
    this.isNight = true;
    Object.assign(w, { enemies: [], night: true, clock: 30 });
    for (const [plot] of WAKES)
      Object.assign(w.plots[plot], {
        stage: Stage.Restless,
        crop: plot % 3,
        t: CROPS[(plot % 3) as 0].restless - sec(6),
        patience: 1,
      });
    for (const [kind, x, y] of [
      [EnemyKind.Tick, 210, 110],
      [EnemyKind.Tick, 236, 36],
      [EnemyKind.Tick, 160, 140],
      [EnemyKind.Wasp, 230, -60],
      [EnemyKind.Tick, -220, 60],
    ] as const)
      w.spawnEnemy(kind, x, y, true);
  }

  /** Before each tick. It is a scene: nobody falls in it, nothing starves and the day is always the same. */
  private direct(): void {
    const { world: w, evening } = this,
      night = evening - FALLS;
    w.phase = Phase.Playing;
    w.beastHp = Math.max(w.beastHp, 220);
    w.food = Math.min(w.food, 80);
    w.clock = Math.min(w.clock, 200);
    if (!this.isNight) w.distance = 0;
    for (const p of w.players.values()) {
      p.hp = 100;
      if (p.id > 0) this.link.host.input(p.id, { seq: w.tick + 1, ...this.handsOf(p.id) });
    }
    for (const [plot, at] of WAKES) {
      const one = w.plots[plot];
      if (night >= at && one.stage === Stage.Restless) one.t = Math.max(one.t, CROPS[one.crop as 0].restless - 1);
    }
  }

  /** What each one does at that moment. */
  private handsOf(id: number): Omit<PlayerInput, 'seq'> {
    const { world: w, evening } = this,
      night = evening - FALLS,
      { x, y } = w.players.get(id)!.mover;
    const still = { mx: 0, my: 0, ax: x + 20, ay: y + 6, buttons: 0, crop: 0 };
    if (evening < 0) {
      const now = this.day;
      const busy = CHORES[id].some((at) => now >= at && now < at + 0.1);
      return { ...still, ay: y + (id === 0 ? 16 : -18), ax: x + 4, buttons: busy ? Btn.Interact : 0, crop: id };
    }
    if (id === FEEDER && night < FIGHTS) {
      const feeds = night < GOES_BACK,
        [dx, dy] = feeds ? [MOUTH.x - 14 - x, MOUTH.y + 6 - y] : [POST.x - x, POST.y - y],
        far = Math.hypot(dx, dy),
        walks = far > 6;
      return {
        mx: walks ? Math.round(clamp(dx / 12, -1) * 100) : 0,
        my: walks ? Math.round(clamp(dy / 12, -1) * 100) : 0,
        ax: feeds ? MOUTH.x + 60 : x + dx,
        ay: feeds ? MOUTH.y : y + dy,
        buttons: feeds && far < 24 && w.tick % 24 < 2 ? Btn.Interact : 0,
        crop: w.tick % 48 < 24 ? 2 : 0,
      };
    }
    let best = null,
      near = 130;
    for (const e of w.targets()) {
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < near) {
        near = d;
        best = e;
      }
    }
    if (!best || night < 1.6) return { ...still, ax: x * 2, ay: y * 2 };
    return { ...still, ax: best.x, ay: best.y, buttons: Btn.Fire };
  }

  /** What there is of them where the sun has not got to. In the second that it takes, and not in each frame of a game. */
  private untilSun(f: FrameData): FrameData {
    const { sun } = this,
      left = ({ x }: { x: number }): boolean => x < sun;
    const only = <T extends { x: number }>(all: ReadonlyMap<number, T>): Map<number, T> =>
      new Map([...all].filter(([, one]) => left(one)));
    const { b } = f;
    return {
      ...f,
      b: {
        ...b,
        players: b.players.filter(left),
        enemies: only(b.enemies),
        shots: only(b.shots),
        pickups: only(b.pickups),
      },
      ghosts: f.ghosts.filter(left),
      plots: f.plots.map((plot, i) => (PLOTS[i].x < sun ? plot : { ...plot, stage: Stage.Empty })),
    };
  }

  /** They all leave: what is drawn after this is the shell as nobody has touched it yet. */
  strike(): void {
    const { last, view, cast } = this;
    cast.undo();
    if (!last) return;
    const b = {
      ...last.b,
      night: false,
      players: [],
      enemies: new Map(),
      shots: new Map(),
      pickups: new Map(),
    } as unknown as FrameData['b'];
    const plots = last.plots.map((plot) => ({ ...plot, stage: Stage.Empty }));
    view.render(0, { ...last, a: b, b, me: -1, ghosts: [], plots, hintPlot: -1 });
    cast.undo();
  }
}
