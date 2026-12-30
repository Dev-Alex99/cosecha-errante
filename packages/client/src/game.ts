import {
  BEAST,
  Btn,
  CROPS,
  DT,
  Deed,
  Did,
  Difficulty,
  Ev,
  MOUTH,
  Phase,
  SHOTS,
  Stage,
  TICK_RATE,
  canUseCrop,
  computeStats,
  copyMover,
  createMover,
  canBeHit,
  decodeSnapshot,
  launchFlight,
  nearestPlot,
  slingshot,
  goesOn,
  hitReach,
  stepFlight,
  stepMover,
  unitsOf,
  type CropKind,
  type EnemyKind,
  type EnemyView,
  type Farm,
  type GameEvent,
  type Mover,
  type PlayerInput,
  type PlayerView,
  type PlotView,
  type RunState,
  type Volley,
  type Snapshot,
} from '@ce/shared';
import { biomeText, isTight, nestText, newsOf, plotText } from './alerts.ts';
import { soundOf, type Act } from './entities/card.ts';
import { BedNews, changesBetween, type Change } from './changes.ts';
import { cardOf } from './entities/events.ts';
import { aimByte } from './entities/aim.ts';
import { UPGRADED, deedCard } from './entities/player.ts';
import { JUST_IN_TIME, rescueOf } from './entities/waking.ts';
import type { Hud } from './hud.ts';
import { keyName, type Controls } from './input.ts';
import { onlyKnown, onlyKnownRun } from './known.ts';
import { mealText } from './meal.ts';
import type { Link } from './net.ts';
import { OwnDeeds } from './own.ts';
import { arrived, createDeed, deedAt, happened, playerOf, type FrameData, type Ghost } from './render/moment.ts';
import type { View } from './render/view.ts';
import { listenFrom, play, prepare, silence } from './sound/audio.ts';
import { RunNews } from './run-news.ts';
import { turned } from './sound/occasions.ts';
import { StateSounds } from './sound/states.ts';

const E = keyName('interact');

/**
 * Inputs without an answer that are remembered: 5 s of them. A live connection never owes more, because after 3 s of
 * silence it is given up for lost, and the rest is for the trip.
 */
const OWED_MAX = 150;

/** Less than this of a flight is nothing: what is left after adding up its parts. */
const ALMOST = 1e-6;

/** Who makes the sounds of what this player does in an input: a number that no enemy has. */
const makerOf = (seq: number): number => -seq;

/** Une red, predicción e interpolación. No sabe nada de WebSockets ni de Pixi por dentro. */
export class Game {
  onPhase: (phase: number) => void = () => {};
  /** Midday, dusk, midnight or dawn has come. What is needed then has already been asked for. */
  onTurn: () => void = () => {};
  /** What the server says of the run, when the screen gets to that moment and not when the news arrive. */
  onRun: (run: RunState) => void = () => {};
  latest: Snapshot | null = null;
  /** Of this player. */
  stats = computeStats([]);
  private hard = false;
  private paused = false;
  /** Until the first snapshot of a connection, the screen keeps showing the last one of the previous connection. */
  private fresh = true;
  private me = -1;
  private snapshotEvery = 2;
  private seq = 0;
  private acc = 0;
  private renderTick = 0;
  private aim = 0;
  private phase = -1;
  private buffer: Snapshot[] = [];
  private pending: PlayerInput[] = [];
  private readonly news = new RunNews();
  private readonly bedNews = new BedNews();
  private queued: { tick: number; e: GameEvent | Change }[] = [];
  private readonly mover = createMover();
  /** Where it was a tick ago. */
  private readonly prev = { x: this.mover.x, y: this.mover.y };
  /** Error de predicción que se disuelve poco a poco en vez de dar un salto. */
  private readonly slip = { x: 0, y: 0 };
  private ghosts: Ghost[] = [];
  private readonly own = new OwnDeeds();
  /** When each player started the last thing they were seen doing. */
  private readonly started = new Map<number, number>();
  private readonly deed = createDeed();
  private drawn: FrameData | null = null;
  private readonly plots: PlotView[] = [];
  private moving = false;
  private buttons = 0;
  private crop = 0;
  private readonly states = new StateSounds();
  private readonly link: Link;
  private readonly view: View;
  private readonly hud: Hud;
  private readonly controls: Controls;

  constructor(link: Link, view: View, hud: Hud, controls: Controls) {
    this.link = link;
    this.view = view;
    this.hud = hud;
    this.controls = controls;
    link.onSnapshot = (d) => this.receive(d);
  }

  /** Opens or closes a menu over the game. Returns whether the game is stopped: with more people it goes on. */
  pause(on: boolean): boolean {
    const paused = on && this.link.waits;
    if (paused !== this.paused) {
      this.hud.hold(paused);
      if (!paused) this.states.resume();
    }
    return (this.paused = paused);
  }

  /** También se llama al reconectar: el servidor vuelve a contar los inputs desde cero. */
  welcome(id: number, snapshotEvery: number): void {
    this.me = id;
    this.snapshotEvery = snapshotEvery;
    this.seq = 0;
    this.pending = [];
    this.own.forget();
    this.news.clear();
    this.fresh = true;
  }

  /** It arrives before the first snapshot it is true for. What is predicted needs it now, and the rest, with that one. */
  updateRun(run: RunState): void {
    this.own.stats = this.stats = computeStats(onlyKnownRun(run).players.find((p) => p.id === this.me)?.upgrades ?? []);
    this.hard = run.difficulty === Difficulty.Hard;
    this.news.add(run);
  }

  /** Those whose moment has come. After what else happens then. */
  private showRuns(now: number): void {
    for (let run = this.news.next(now); run; run = this.news.next(now)) {
      for (const id of this.news.takers(run)) this.showUpgrade(id);
      this.onRun(run);
    }
  }

  private showUpgrade(id: number): void {
    const p = this.latest && playerOf(this.latest, id);
    if (!p || document.hidden) return;
    const { x, y } = id === this.me ? this.mover : p;
    this.perform(UPGRADED, x, y, id);
  }

  private receive(data: Uint8Array): void {
    const s = onlyKnown(decodeSnapshot(data));
    const first = this.fresh;
    if (first) {
      this.buffer = [];
      this.queued = [];
      this.started.clear();
      this.states.forget();
      this.fresh = false;
    }
    const before = first ? null : this.latest;
    this.latest = s;
    // While nobody plays, the server repeats the same moment: two of them leave no time between to interpolate.
    if (this.buffer.at(-1)?.tick === s.tick) this.buffer.pop();
    this.buffer.push(s);
    if (this.buffer.length > 24) this.buffer.shift();

    const target = s.tick - (this.snapshotEvery === 1 ? 1 : this.snapshotEvery * 2);
    const drift = target - this.renderTick;
    // What nobody sees can jump, so that whoever comes back to the tab finds everything in its place.
    const unseen = first || document.hidden;
    this.renderTick = unseen || Math.abs(drift) > 15 ? target : this.renderTick + drift * 0.08;

    const me = playerOf(s, this.me);
    if (me) {
      this.reconcile(me, s, unseen);
      for (const seq of this.own.settle(s, me)) this.undo(seq);
    }
    if (document.hidden) {
      this.queued = [];
      this.ghosts = [];
      this.own.forget();
    } else {
      for (const e of s.events) this.queued.push({ tick: s.tick, e });
      if (before) for (const e of changesBetween(before, s)) this.queued.push({ tick: s.tick + (e.act.after ?? 0), e });
      // What waits lets the rest go first.
      this.queued.sort((x, y) => x.tick - y.tick);
    }
    this.news.date(s.tick);
    prepare(s);
    if (before && turned(before, s)) this.onTurn();
    if (s.phase !== this.phase) {
      this.phase = s.phase;
      this.news.begin();
      // Whoever comes in with the game already started has not seen it chosen.
      if (s.phase === Phase.Playing && this.hard) this.hud.banner('Dificultad alta');
      this.onPhase(s.phase);
    }
    // Nobody has seen what came before, or nobody looks: there is nothing to wait for.
    if (unseen) this.showRuns(Infinity);
  }

  private reconcile(me: PlayerView, s: Snapshot, unseen: boolean): void {
    const m = this.mover,
      bx = m.x,
      by = m.y;
    copyMover(me, m);
    let i = 0;
    while (i < this.pending.length && this.pending[i].seq <= s.ack) i++;
    this.pending.splice(0, i);
    if (!me.downed) for (const p of this.pending) stepMover(m, p, this.stats, canUseCrop(s, p.crop));
    const dx = m.x - bx,
      dy = m.y - by;
    this.prev.x += dx;
    this.prev.y += dy;
    this.slip.x -= dx;
    this.slip.y -= dy;
    if (unseen || Math.hypot(this.slip.x, this.slip.y) > 48) {
      this.slip.x = 0;
      this.slip.y = 0;
    }
  }

  private tick(): void {
    const s = this.latest;
    if (!s) return;
    const me = playerOf(s, this.me);
    const input: PlayerInput = { seq: ++this.seq, ...this.controls.sample() };
    this.moving = input.mx !== 0 || input.my !== 0;
    this.own.tick();

    const m = this.mover;
    this.prev.x = m.x;
    this.prev.y = m.y;
    if (me && !me.downed) {
      const farm = this.own.farm ?? s;
      const did = stepMover(m, input, this.stats, canUseCrop(farm, input.crop));
      this.aim = Math.atan2(input.ay - m.y, input.ax - m.x);
      // In the order of the server, which says only the last one of an input.
      if (did & Did.Dash) this.act(input, Deed.Dash, s);
      if (did & Did.Fire) {
        const { kind, damage, ...birth } = slingshot(this.aim);
        this.ghost(input, { kind, damage, hits: 1, ...launchFlight(birth, m.x, m.y) });
        this.act(input, Deed.Fire, s);
      }
      if (did & Did.Use) {
        const crop = CROPS[input.crop];
        for (const shot of crop.volley?.({ mover: m, aim: this.aim }, input, this.stats) ?? []) this.ghost(input, shot);
        if (farm.stock[input.crop] === 1) {
          this.hud.hand('last', input.crop);
          this.hud.banner(`Último ${crop.name.toLowerCase()}`, 1);
        }
        this.act(input, Deed.Use, s);
      }
      if (input.buttons & Btn.Interact) {
        for (const e of this.own.interact(input.seq, m.x, m.y, input.crop as CropKind, s)) this.trigger(e, input.seq);
      }
      if (this.denied(input, m, farm)) this.hud.hand('denied', input.crop);
    }
    if (this.pending.length < OWED_MAX) this.pending.push(input);
    this.link.sendInput(input);

    this.ghosts = this.ghosts.filter((g) => {
      stepFlight(g, g.pace);
      if (g.life <= ALMOST) return false;
      const e = SHOTS[g.kind].land ? undefined : this.touched(g, s);
      return !e || goesOn(g, e);
    });
  }

  /** Whether a key that has just been pressed can do nothing there. Resting from the last time is not that. */
  private denied({ buttons, crop }: PlayerInput, { x, y }: Mover, farm: Farm): boolean {
    const pressed = buttons & ~this.buttons;
    this.buttons = buttons;
    if (pressed & Btn.Use && farm.stock[crop] === 0) return true;
    const atMouth = Math.hypot(x - MOUTH.x, y - MOUTH.y) < MOUTH.r;
    return (pressed & Btn.Interact) !== 0 && atMouth && (farm.stock[crop] === 0 || farm.food >= BEAST.foodMax - 1);
  }

  private touched({ x, y, struck }: Ghost, { enemies }: Snapshot): EnemyView | undefined {
    for (const e of enemies.values())
      if (e.id !== struck && canBeHit(e) && Math.hypot(e.x - x, e.y - y) < hitReach(e.kind)) return e;
    return undefined;
  }

  /**
   * What lands does it with an event, which is seen when the rest of the screen gets there: its flight takes as much
   * longer as the server is far away. What hits whatever it touches goes at its own speed.
   */
  private ghost({ seq }: PlayerInput, shot: Volley[number]): void {
    const { life } = shot;
    const late = SHOTS[shot.kind].land ? this.lateness() : 0;
    this.ghosts.push({ ...shot, struck: 0, seq, pace: life / (life + late) });
  }

  /** Ticks from what this player does until it is seen as the server did it: a second at most. */
  private lateness(): number {
    const unread = this.pending.length + 1;
    return Math.min(TICK_RATE, unread + (this.latest?.tick ?? 0) - this.renderTick);
  }

  /** What this player does: seen and heard without waiting for the server. */
  private act({ seq, crop }: PlayerInput, deed: Deed, s: Snapshot): void {
    this.own.begin(s, seq, deed, crop as CropKind);
    this.perform(deedCard(deed, crop as CropKind)!, this.mover.x, this.mover.y, aimByte(this.aim), seq);
  }

  /** `seq`: the input it comes from, while nobody knows whether the server agrees. */
  private perform(act: Act, x: number, y: number, a: number, seq?: number): void {
    this.view.show(act, x, y, a, seq);
    play(soundOf(act, a), seq === undefined ? { x, y } : { x, y, maker: makerOf(seq) });
  }

  /** The server did not do what this player started in that input. */
  private undo(seq: number): void {
    this.view.undo(seq);
    silence(makerOf(seq));
    this.ghosts = this.ghosts.filter((g) => g.seq !== seq);
  }

  /** The others, and this player when the server did something that was not expected, such as getting up. */
  private showDeeds(f: FrameData): void {
    for (const p of f.b.players) {
      const { deed, crop, start } = deedAt(f, p, this.deed);
      const known = this.started.get(p.id);
      this.started.set(p.id, start);
      // Whoever was already here when this player came in did it before.
      if (known === undefined || start <= known) continue;
      const card = deedCard(deed, crop);
      if (card) this.perform(card, p.x, p.y, aimByte(p.aim));
    }
  }

  /** What changed without an event. */
  private reveal({ act, x, y, a, born, beds, news, tip }: Change, tick: number): void {
    this.bedNews.tell(this.view, this.hud, { beds, news, tip }, tick);
    if (born !== undefined) this.view.enemyBorn(born);
    this.view.show(act, x, y, a);
    play(soundOf(act, a), { x, y, maker: born });
  }

  private trigger(e: GameEvent, seq?: number): void {
    const card = cardOf(e);
    if (e.type === Ev.Kill) {
      this.view.showDeath(e.a as EnemyKind, e.x, e.y);
      play(soundOf(card, e.a), e);
    } else this.perform(card, e.x, e.y, e.a, seq);
    // The screen still shows the plant that has just been pulled out.
    const rescue = rescueOf(this.plots, e);
    if (rescue) this.perform(rescue, e.x, e.y, e.a, seq);
    if (rescue === JUST_IN_TIME && seq !== undefined) this.hud.banner('¡Justo a tiempo!', 1);
    if (e.type === Ev.Hit && e.a > 0) this.view.enemyStruck(e.target as EnemyKind, e.x, e.y);
    if (e.type === Ev.PlayerHurt) this.view.playerStruck(e.a);
    if (e.type === Ev.PlayerHurt && e.a === this.me) this.view.hurtShake();
    const news = newsOf(e, this.latest?.night ?? false);
    if (news) this.hud.banner(...news);
  }

  /**
   * With the tab hidden nobody plays: nothing is sent, alone the game stops, and online the server finds the player absent
   * after 3 s and goes on without them. It is decided here because browsers do not agree: Chrome gives a hidden page no
   * frames, and Firefox one after 1, 2, 4, 8... seconds. What still arrives is kept up to date in `receive`. `Controls`
   * lets go of the keys and `Player` stops the sound.
   */
  frame(dt: number): void {
    if (document.hidden) return;
    if (this.paused) {
      this.view.keep(this.drawn);
      return;
    }
    this.acc = Math.min(this.acc + dt, DT * 5);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.tick();
    }
    this.link.update(dt);

    const last = this.latest;
    if (!last) {
      this.view.render(dt, null);
      return;
    }

    this.renderTick = Math.min(this.renderTick + dt * TICK_RATE, last.tick);
    let i = this.buffer.length - 1;
    while (i > 0 && this.buffer[i - 1].tick > this.renderTick) i--;
    const b = this.buffer[i],
      a = this.buffer[Math.max(0, i - 1)];
    const t = b === a ? 1 : Math.max(0, Math.min(1, (this.renderTick - a.tick) / (b.tick - a.tick)));

    while (this.queued.length && happened(this.queued[0].tick, this.renderTick)) {
      const { tick, e } = this.queued.shift()!;
      if ('act' in e) this.reveal(e, tick);
      else this.trigger(e);
    }
    this.showRuns(this.renderTick);
    const arrival = last.phase === Phase.Playing ? this.news.arrival() : null;
    if (arrival !== null) this.hud.banner(biomeText(arrival, last.day), 5);

    const fade = Math.exp(-dt * 12);
    this.slip.x *= fade;
    this.slip.y *= fade;
    const k = this.acc / DT,
      m = this.mover;
    const x = this.prev.x + (m.x - this.prev.x) * k + this.slip.x,
      y = this.prev.y + (m.y - this.prev.y) * k + this.slip.y;

    const me = playerOf(last, this.me);
    const farm = this.own.farm ?? last;
    const plot = me && !me.downed && last.phase === Phase.Playing ? nearestPlot(farm.plots, x, y) : -1;
    const atMouth = Math.hypot(x - MOUTH.x, y - MOUTH.y) < MOUTH.r;
    const f = (this.drawn ??= {
      a,
      b,
      t,
      me: -1,
      x,
      y,
      aim: 0,
      ghosts: [],
      hintPlot: -1,
      mine: { moving: false, dashT: 0, deed: createDeed() },
      plots: this.plots,
    });
    f.a = a;
    f.b = b;
    f.t = t;
    f.me = this.me;
    f.x = x;
    f.y = y;
    f.aim = this.aim;
    f.ghosts = this.ghosts;
    this.drawOwn(f, k);
    f.hintPlot = atMouth ? -1 : plot;
    listenFrom(x, y);
    this.showDeeds(f);
    if (this.controls.crop !== this.crop) this.hud.hand('choose', this.controls.crop);
    this.crop = this.controls.crop;
    this.states.update(f, this.me);
    this.view.render(dt, f);
    this.hud.clear(f, this.view.sight);
    const ripe = f.hintPlot >= 0 && farm.plots[plot].stage >= Stage.Ripe;
    // What is seen on the ground: the last snapshot knows of it before it falls.
    const tight = isTight(last.stock, a.pickups.size, ripe ? unitsOf(farm.plots[plot], this.stats) : 0);
    this.hud.update(last, this.me, this.controls.crop, this.hint(last, farm, me, plot, atMouth), tight);
  }

  /** `k`: the part of the next tick that has gone by. */
  private drawOwn(f: FrameData, k: number): void {
    const { deed, crop, age } = this.own.now;
    f.mine.moving = this.moving;
    f.mine.dashT = this.mover.dashT;
    f.mine.deed.deed = deed;
    f.mine.deed.crop = crop;
    f.mine.deed.age = age + k;
    const { plots } = arrived(f) ? f.b : f.a;
    this.plots.length = plots.length;
    for (let i = 0; i < plots.length; i++) this.plots[i] = this.own.plot(i, this.renderTick) ?? plots[i];
  }

  private hint(s: Snapshot, farm: Farm, me: PlayerView | undefined, plot: number, atMouth: boolean): string {
    if (s.phase !== Phase.Playing || !me) return '';
    if (me.downed)
      return s.players.some((p) => p.id !== me.id && !p.absent)
        ? 'Caíste: que un compañero se acerque'
        : 'Caíste: te levantarás en unos segundos';
    const name = CROPS[this.controls.crop].name.toLowerCase();
    if (atMouth)
      return farm.stock[this.controls.crop] === 0
        ? `No queda ${name}`
        : farm.food >= 99
          ? 'La bestia está llena'
          : `${E} · ${mealText(this.controls.crop as CropKind, farm.food, s, this.stats)}`;
    if (plot < 0) return nestText(s, farm.stock, me, this.controls.crop);
    return plotText(farm.plots[plot], farm.stock, name, this.stats);
  }
}
