import {
  Btn,
  CROPS,
  DT,
  Deed,
  EnemyKind,
  GameHost,
  PLOTS,
  Phase,
  Stage,
  decodeInput,
  encodeInput,
  sec,
  type PlayerInput,
  type World,
} from '@ce/shared';
import type { Controls } from '../input.ts';
import type { Hud } from '../hud.ts';
import { Game } from '../game.ts';
import type { Link } from '../net.ts';
import { menuCenter, menuScale } from '../render/framing.ts';
import type { View } from '../render/view.ts';
import { play, setScene } from '../sound/audio.ts';
import { clamp, smooth, type Skin } from './common.ts';

// Prototype of the interface (#149): the scene that opens the game. There is no film: it is a game like any other, with
// its world and its drawings, in which a script says where the camera looks and what each one does.

const noop = (): void => {};

/** A game of this page whose world the script can touch. */
class Stagehand implements Link {
  readonly waits = false;
  onMessage: Link['onMessage'] = noop;
  onSnapshot: Link['onSnapshot'] = noop;
  onStatus: Link['onStatus'] = noop;
  readonly host = new GameHost(1, () => 7);
  before: () => void = noop;
  private acc = 0;
  open(): void {
    for (let i = 0; i < 4; i++) this.host.join();
    this.host.command(0, { t: 'start' });
    this.onMessage({ t: 'welcome', id: 0, code: '', token: '', snapshotEvery: 1 });
  }
  sendInput(i: PlayerInput): void {
    this.host.input(0, decodeInput(encodeInput(i))!);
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
  async leave(): Promise<void> {}
}

interface Look {
  x: number;
  y: number;
  /** Times the size of the menu. */
  close: number;
}
/** From one place to another, softly. */
interface Shot {
  from: number;
  to: number;
  a: Look;
  b: Look;
  /** Of the way of the beast, in steps: where it is when the shot starts, and how many it takes per second. */
  land?: readonly [start: number, pace: number];
}
/** Seconds until the first border: `&primero=40`. */
const FIRST = 40;
const STRIDE = (Math.PI / 1.7) * 34;
/** Units of land until the first border, and between that one and the next, with what `?bioma` asks for. */
const at = (border: number, x: number): number => (760 * 0.55 + FIRST * 34 + border * 1900 - x) / STRIDE;

const SHOTS: readonly Shot[] = [
  { from: 0, to: 4.8, a: { x: -86, y: 60, close: 3.1 }, b: { x: -66, y: 48, close: 2.75 }, land: [0, 0] },
  { from: 4.8, to: 8.2, a: { x: -66, y: 48, close: 2.75 }, b: { x: 34, y: 6, close: 1 }, land: [0, 0] },
  { from: 13, to: 16.4, a: { x: 150, y: 14, close: 1.25 }, b: { x: 96, y: 0, close: 1.12 }, land: [at(0, 330), 1.9] },
  {
    from: 16.4,
    to: 19.8,
    a: { x: -70, y: -20, close: 1.12 },
    b: { x: -10, y: -6, close: 1.2 },
    land: [at(1, 320), 1.9],
  },
  { from: 19.8, to: 26.6, a: { x: 100, y: 62, close: 2.9 }, b: { x: 44, y: 28, close: 1.9 }, land: [1, 0.4] },
  { from: 26.6, to: 32, a: { x: 8, y: 6, close: 1.9 }, b: { x: 0, y: -2, close: 2.5 }, land: [3.8, 0.4] },
];
const WALKS = 13,
  NIGHT = 19.8,
  DAWN = 32,
  LAND = 35;

/** What is read, and for how long. */
const WORDS: readonly (readonly [from: number, to: number, text: string])[] = [
  [1, 4.7, 'Las colinas no nacen. Llegan.'],
  [10.1, 12.6, 'Esta todavía anda.'],
  [13.7, 19.2, 'Cruza las que se quedaron por el camino.'],
  [20.8, 25.9, 'Lo que no coseches a tiempo se levanta.'],
  [27.2, 31.4, 'Dale de comer. Que llegue.'],
];
/** The screen goes dark and comes back. */
const BLINKS = [WALKS, 16.4, NIGHT] as const;
const RISES = 8.6,
  STANDS = 10.2;

export class Story {
  done = false;
  time = 0;
  private readonly view: View;
  private readonly skin: Skin;
  private readonly link = new Stagehand();
  private readonly game: Game;
  private readonly cover = document.createElement('div');
  private said = '';
  private readonly cues: [at: number, run: () => void][];
  private readonly onEnd: () => void;

  /** `rest`: only what is left when it ends, which is the menu with its people. */
  constructor(view: View, skin: Skin, onEnd: () => void, rest = false) {
    this.view = view;
    this.skin = skin;
    this.onEnd = onEnd;
    this.cover.id = 'cover';
    document.body.append(this.cover);
    // Nothing of the interface of a game: only what it needs to know of the ripe plants is kept.
    const mute = new Proxy({ journal: { days: [], sap: 0, by: new Map() } } as unknown as Hud, {
      get: (own, key) => (key === 'journal' ? own.journal : noop),
    });
    const hands = {
      crop: 0,
      sample: () => {
        const { x, y, fire } = this.aimOf(0);
        const [mx, my] = this.step;
        return { mx, my, ax: x, ay: y, buttons: fire ? Btn.Fire : 0, crop: 0 };
      },
    } as unknown as Controls;
    this.game = new Game(this.link, view, mute, hands);
    this.link.onMessage = (m) => {
      if (m.t === 'welcome') this.game.welcome(m.id, m.snapshotEvery);
      else if (m.t === 'run') this.game.updateRun(m.run);
    };
    this.link.open();
    this.setGarden();
    this.link.before = () => this.direct();
    const world = this.world;
    this.cues = [
      [2, () => world.begin(world.players.get(1)!, Deed.Plant)],
      [3.1, () => world.begin(world.players.get(1)!, Deed.Water)],
      [4.4, () => world.begin(world.players.get(1)!, Deed.Water)],
      [7.9, () => this.shake(3, 'beastRumble')],
      [RISES, () => this.shake(6, 'slam')],
      [9.4, () => this.shake(5, 'boom')],
      [STANDS, () => this.shake(7, 'slam')],
      [10.6, () => play('beastSnort')],
      [10.8, () => view.show({ beast: 'pleased' } as never, 0, 0, 0)],
      [13.1, () => play('beastStep')],
      [16.5, () => play('beastStep')],
      [NIGHT, () => this.fallNight()],
      [21.9, () => this.wake(6)],
      [23.4, () => this.wake(7)],
      [24.2, () => this.wake(8)],
      [26.6, () => this.gather()],
      [DAWN - 0.15, () => this.flash()],
      [DAWN, () => this.dawn()],
    ];
    if (rest) {
      this.dawn();
      this.cover.remove();
      this.done = true;
      return;
    }
    document.body.dataset.scene = 'on';
    view.stage = { rise: 0, land: 0 };
    play('heart');
  }

  private get world(): World {
    return this.link.host.world;
  }

  private setGarden(): void {
    const w = this.world;
    w.enemies = [];
    w.food = 60;
    w.clock = 0;
    w.plots.forEach((plot, i) => {
      const crop = (i % 3) as 0 | 1 | 2;
      const stage = [Stage.Growing, Stage.Ripe, Stage.Growing, Stage.Ripe][Math.floor(i / 3) % 4];
      Object.assign(plot, {
        stage,
        crop,
        t: stage === Stage.Ripe ? 10 : Math.round(CROPS[crop].grow * (0.3 + (i % 3) * 0.25)),
      });
    });
    Object.assign(w.plots[8], { stage: Stage.Dry, t: 0 });
    Object.assign(w.plots[7], { stage: Stage.Dry, t: 0 });
    for (const [id, x, y] of [
      [0, -44, 62],
      [1, PLOTS[7].x, PLOTS[7].y + 15],
      [2, 96, -46],
      [3, 40, -60],
    ] as const)
      Object.assign(w.players.get(id)!.mover, { x, y });
  }

  private shake(how: number, sound: Parameters<typeof play>[0]): void {
    this.view.quake(how);
    play(sound);
  }

  private fallNight(): void {
    const w = this.world;
    w.enemies = [];
    w.night = true;
    w.clock = 30;
    setScene('night');
    play('night');
    for (const [plot, crop] of [
      [9, 0],
      [10, 1],
      [11, 2],
    ] as const)
      Object.assign(w.plots[plot], { stage: Stage.Restless, crop, t: CROPS[crop].restless - sec(9), patience: 1 });
    Object.assign(w.players.get(0)!.mover, { x: 48, y: 44 });
    Object.assign(w.players.get(1)!.mover, { x: -46, y: 34 });
    Object.assign(w.players.get(2)!.mover, { x: 44, y: -34 });
    Object.assign(w.players.get(3)!.mover, { x: -42, y: -38 });
    for (const [kind, x, y] of [
      [EnemyKind.Tick, 210, 110],
      [EnemyKind.Tick, 236, 36],
      [EnemyKind.Tick, 160, 140],
      [EnemyKind.Wasp, 230, -60],
      [EnemyKind.Tick, -220, 60],
      [EnemyKind.Tick, -226, -50],
    ] as const)
      w.spawnEnemy(kind, x, y, true);
  }
  /** That plant has waited for too long. */
  private wake(from: number): void {
    const plot = this.world.plots[from + 3];
    if (plot.stage === Stage.Restless) plot.t = CROPS[plot.crop as 0].restless - 1;
  }
  private gather(): void {
    const w = this.world;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.3;
      w.spawnEnemy(i % 5 === 4 ? EnemyKind.Wasp : EnemyKind.Tick, Math.cos(a) * 150, Math.sin(a) * 104, true);
    }
  }
  private flash(): void {
    this.cover.className = 'light';
    this.cover.animate([{ opacity: 0 }, { opacity: 0.92, offset: 0.16 }, { opacity: 0 }], {
      duration: 1500,
      easing: 'ease-out',
    });
    play('heart');
    play('dawn');
  }
  private dawn(): void {
    const w = this.world;
    w.enemies = [];
    w.projectiles = [];
    w.pickups = [];
    w.night = false;
    w.clock = 0;
    for (const plot of w.plots) Object.assign(plot, { stage: Stage.Empty, t: 0 });
    setScene('day');
  }

  /** Whoever fights looks for the closest one. */
  private aimOf(id: number): { x: number; y: number; fire: boolean } {
    const w = this.world,
      p = w.players.get(id)!.mover;
    if (this.time < NIGHT + 2.6 || this.time > DAWN) return { x: p.x - 40, y: p.y + 4, fire: false };
    let best = null,
      far = 130;
    for (const e of w.targets()) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < far) {
        far = d;
        best = e;
      }
    }
    return best ? { x: best.x, y: best.y, fire: true } : { x: p.x * 2, y: p.y * 2, fire: false };
  }

  /** In the menu they go on with the farm: each one to a plot, and then to the next. */
  private readonly chores = new Map<number, { plot: number; rest: number }>();
  private work(id: number): void {
    const { host } = this.link,
      w = host.world,
      p = w.players.get(id)!;
    let chore = this.chores.get(id);
    if (!chore) this.chores.set(id, (chore = { plot: id * 3, rest: 10 + id * 25 }));
    const plot = PLOTS[chore.plot];
    const [dx, dy] = [plot.x - p.mover.x, plot.y + 14 - p.mover.y];
    const far = Math.hypot(dx, dy);
    let [mx, my] = [0, 0];
    if (chore.rest > 0) chore.rest--;
    else if (far > 5) [mx, my] = [Math.round((dx / far) * 80), Math.round((dy / far) * 80)];
    else {
      const own = w.plots[chore.plot];
      if (own.stage === Stage.Empty) {
        w.begin(p, Deed.Plant, (chore.plot % 3) as 0);
        Object.assign(own, { stage: Stage.Dry, crop: chore.plot % 3, t: 0 });
        chore.rest = 34;
      } else if (own.stage === Stage.Dry) {
        w.begin(p, Deed.Water);
        Object.assign(own, { stage: Stage.Growing, t: 0 });
        chore.rest = 40;
      } else {
        if (own.stage >= Stage.Ripe) {
          w.begin(p, Deed.Harvest);
          Object.assign(own, { stage: Stage.Empty, t: 0 });
        }
        chore.rest = 30 + id * 9;
        chore.plot = (chore.plot + 1) % 12;
      }
    }
    // With everybody still, the first one is moved by the page.
    if (id === 0) {
      this.step = [mx, my];
      return;
    }
    host.input(id, { seq: w.tick + 1, mx, my, ax: plot.x, ay: plot.y, buttons: 0, crop: 0 });
  }
  private step: readonly [number, number] = [0, 0];

  /** Before each tick of its world. */
  private direct(): void {
    const { host } = this.link,
      w = host.world;
    // It is a scene: nobody dies in it, and it never ends.
    w.phase = Phase.Playing;
    w.beastHp = Math.max(w.beastHp, 200);
    w.food = 60;
    for (const p of w.players.values()) {
      p.hp = 100;
      if (this.done) {
        this.work(p.id);
        continue;
      }
      if (p.id === 0) continue;
      const { x, y, fire } = this.aimOf(p.id);
      host.input(p.id, { seq: w.tick + 1, mx: 0, my: 0, ax: x, ay: y, buttons: fire ? Btn.Fire : 0, crop: 0 });
    }
    if (this.done) w.clock = Math.min(w.clock, 200);
    else if (this.time < NIGHT) w.clock = Math.min(w.clock, 200);
    else if (w.night) w.clock = Math.min(w.clock, 300);
  }

  skip(): void {
    if (!this.done && this.time < DAWN - 0.2) {
      this.time = DAWN - 0.2;
      for (const cue of this.cues) if (cue[0] < this.time) cue[1] = noop;
      this.world.enemies = [];
    }
  }

  frame(dt: number): void {
    this.time += dt;
    if (this.done) {
      this.game.frame(dt);
      return;
    }
    const { time, view } = this;
    while (this.cues.length > 0 && this.cues[0][0] <= time) this.cues.shift()![1]();
    this.look();
    const word = WORDS.find(([from, to]) => time >= from && time < to)?.[2] ?? '';
    if (word !== this.said) this.skin.caption((this.said = word));
    if (time < DAWN - 0.3) {
      // As an eye that closes between one shot and the next.
      const dark = Math.max(...BLINKS.map((t) => 1 - Math.abs(time - t) / 0.3), 1 - time / 1.2);
      this.cover.style.opacity = String(clamp(dark * 1.3));
    } else this.cover.style.opacity = '';
    this.game.frame(dt);
    if (time < LAND) return;
    this.done = true;
    view.shot = null;
    view.stage = null;
    this.cover.remove();
    delete document.body.dataset.scene;
    this.game.frame(0);
    this.onEnd();
  }

  private look(): void {
    const { time, view } = this;
    const far = menuScale(innerWidth, innerHeight);
    const menu: Look = { x: menuCenter(innerWidth / far) + view.menuShift, y: 0, close: 1 };
    const shot = SHOTS.findLast(({ from }) => time >= from)!;
    const stage = view.stage!;
    const cam = (view.shot ??= { x: 0, y: 0, scale: 1 });
    let { a, b } = shot;
    let k = smooth((time - shot.from) / (shot.to - shot.from));
    if (shot.from === 0) k = (time / shot.to) * 0.9;
    if (time >= DAWN) {
      ({ b: a } = shot);
      b = menu;
      k = smooth((time - DAWN) / (LAND - DAWN - 0.1));
    }
    cam.x = a.x + (b.x - a.x) * k;
    cam.y = a.y + (b.y - a.y) * k;
    cam.scale = far * a.close * (b.close / a.close) ** k;
    const [start, pace] = shot.land ?? [0, 0];
    stage.rise = smooth((time - RISES) / (STANDS - RISES));
    stage.land = time < WALKS ? Math.max(0, time - 10.8) * 0.5 : start + (time - shot.from) * pace;
  }
}
