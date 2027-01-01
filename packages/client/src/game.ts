import {
  Btn,
  BOONS,
  CROPS,
  DT,
  Deed,
  Did,
  Ev,
  Leg,
  Phase,
  SHOTS,
  Stage,
  TICK_RATE,
  canUseCrop,
  computeShell,
  computeStats,
  copyMover,
  doorAt,
  createMover,
  decodeSnapshot,
  launchFlight,
  nearestPlot,
  slingshot,
  isStop,
  stepMover,
  unitsOf,
  type BoonId,
  type CropKind,
  type EnemyKind,
  type GameEvent,
  type PlayerInput,
  type PlayerView,
  type PlotView,
  type RunState,
  type Volley,
  type Snapshot,
} from '@ce/shared';
import { isTight, newsOf } from './alerts.ts';
import { soundOf, type Act } from './entities/card.ts';
import { BedNews, changesBetween, type Change } from './changes.ts';
import { DeedNews } from './deeds.ts';
import { aimByte } from './entities/aim.ts';
import { DEED_CARDS, UPGRADED, deedCard } from './entities/player.ts';
import { TILL_BITE } from './entities/toss.ts';
import { JUST_IN_TIME } from './entities/waking.ts';
import type { gainOf } from './hands.ts';
import { hintText, isDenied, mouthAt } from './hint.ts';
import type { Hud } from './hud.ts';
import type { Controls } from './input.ts';
import { SETS_OUT, onlyKnown, onlyKnownRun } from './known.ts';
import { biteOf, cardSeen } from './meal.ts';
import type { Link } from './net.ts';
import { OwnDeeds } from './own.ts';
import { Playback } from './playback.ts';
import { arrived, createFrame, happened, playerOf, type FrameData, type Ghost } from './render/moment.ts';
import type { Cast } from './render/cast.ts';
import { Sated } from './render/sated.ts';
import type { View } from './render/view.ts';
import { listenFrom, play, prepare, silence } from './sound/audio.ts';
import type { fallsFor, passing } from './passing.ts';
import { RunNews, isBusy } from './run-news.ts';
import { turned } from './sound/occasions.ts';
import { Slip } from './slip.ts';
import type { StateSounds } from './sound/states.ts';
import { flown } from './touched.ts';

/**
 * Inputs without an answer that are remembered: 5 s of them. A live connection never owes more, because after 3 s of
 * silence it is given up for lost, and the rest is for the trip.
 */
const OWED_MAX = 150;

/** Who makes the sounds of what this player does in an input: a number that no enemy has. */
const makerOf = (seq: number): number => -seq;

/** Une red, predicción e interpolación. No sabe nada de WebSockets ni de Pixi por dentro. */
export class Game {
  onPhase: (phase: number, falls: number) => void = () => {}; // `falls`: see `fallsFor`. Less than 0: nobody saw it here.
  /** Each snapshot. `turns`: midday, dusk, midnight or dawn has come. Its sounds have already been asked for. */
  onStep: (s: Snapshot, turns: boolean) => void = () => {};
  /** What the server says of the run, when the screen gets to that moment and not when the news arrive. */
  onRun: (run: RunState) => void = () => {};
  latest: Snapshot | null = null;
  /** What each one sounds like. Null until the sound arrives. */
  states: StateSounds | null = null;
  /** What is seen and said at a pass, and when the shell gets something. Null until each part of the code arrives. */
  journey: { passing: typeof passing; fallsFor: typeof fallsFor } | null = null;
  gainOf: typeof gainOf | null = null;
  /** Of this player, and of the shell with what the team has chosen. */
  stats = computeStats([]);
  shell = computeShell([]);
  /** Which part of the journey the last snapshot is of, and what there is in the store under the ice, of each crop. */
  where = SETS_OUT;
  private paused = false;
  /** Until the first snapshot of a connection, the screen keeps showing the last one of the previous connection. */
  private fresh = true;
  me = -1;
  private snapshotEvery = 2;
  private seq = 0;
  private acc = 0;
  private readonly playback = new Playback();
  private aim = 0;
  private phase = -1;
  private pending: PlayerInput[] = [];
  private readonly news = new RunNews();
  private readonly bedNews = new BedNews();
  /** The last thing that the beast was given: what it was seasoned with goes along with it. */
  private isThrown = false;
  private queued: { tick: number; e: GameEvent | Change; food?: number; seq?: number }[] = [];
  private readonly mover = createMover();
  /** Where it was a tick ago. */
  private readonly prev = { x: this.mover.x, y: this.mover.y };
  private readonly slip = new Slip();
  private ghosts: Ghost[] = [];
  readonly own = new OwnDeeds();
  private readonly sated = new Sated();
  private readonly deeds = new DeedNews();
  drawn: FrameData | null = null;
  private readonly plots: PlotView[] = [];
  private moving = false;
  private buttons = 0;
  private crop = 0;
  private readonly link: Link;
  private readonly view: View;
  private readonly cast: Cast;
  private readonly hud: Hud;
  private readonly controls: Controls;

  constructor(link: Link, view: View, cast: Cast, hud: Hud, controls: Controls) {
    this.link = link;
    this.view = view;
    this.cast = cast;
    this.hud = hud;
    this.controls = controls;
    link.onSnapshot = (d) => this.receive(d);
  }

  /** Opens or closes a menu over the game. Returns whether the game is stopped: with more people it goes on. */
  pause(on: boolean): boolean {
    const paused = on && this.link.waits;
    if (paused !== this.paused) {
      this.hud.hold(paused);
      if (!paused) this.states?.resume();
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
    const { players, boons, village, iced, seeds } = (this.where = onlyKnownRun(run));
    const me = players.find((p) => p.id === this.me);
    this.own.stats = this.stats = computeStats(me?.upgrades ?? [], me?.guest);
    this.own.shell = this.shell = computeShell(boons, village, iced);
    this.own.learn(village);
    this.controls.carry(seeds);
    this.news.add(run);
  }

  /** Those whose moment has come. After what else happens then. */
  private showRuns(now: number): void {
    for (let run = this.news.next(now); run; run = this.news.next(now)) {
      for (const id of this.news.takers(run)) this.showUpgrade(id);
      const { boons, village, gained } = this.news.shell(run);
      this.cast.raise(run, gained !== null);
      if (gained !== null) this.showBoon(gained, run.luck, this.gainOf?.(boons, village));
      for (const { act, x, y } of this.news.lanterns(run, this.cast)) this.perform(act, x, y, 0);
      this.onRun(run);
    }
  }

  private showUpgrade(id: number): void {
    const p = this.latest && playerOf(this.latest, id);
    if (!p || document.hidden) return;
    const { x, y } = id === this.me ? this.mover : p;
    this.perform(UPGRADED, x, y, id);
  }

  /** `gain`: what is seen of it, if that has arrived. Whoever asked for something else knows why it is not that. */
  private showBoon(id: BoonId, luck: boolean, gain?: ReturnType<typeof gainOf>): void {
    if (document.hidden) return;
    if (gain) this.perform(gain.gained, gain.at.x, gain.at.y, id);
    this.hud.banner(`${luck ? 'Lo decidió la suerte: ' : ''}${BOONS[id].name}${gain ? `. ${gain.text}` : ''}`, 4);
  }

  private receive(data: Uint8Array): void {
    const s = onlyKnown(decodeSnapshot(data));
    const first = this.fresh;
    if (first) {
      this.playback.open();
      this.queued = [];
      this.deeds.forget();
      this.states?.forget();
      this.fresh = false;
    }
    const before = first ? null : this.latest;
    this.latest = s;
    // What nobody sees can jump, so that whoever comes back to the tab finds everything in its place.
    const unseen = first || document.hidden;
    this.playback.add(s, this.snapshotEvery === 1 ? 1 : this.snapshotEvery * 2, unseen);
    if (s.phase === Phase.Playing && s.phase !== this.phase) this.playback.begin(s.tick);
    const me = playerOf(s, this.me);
    if (me) {
      this.reconcile(me, s, unseen);
      for (const seq of this.own.settle(s, me)) this.undo(seq);
      if (!document.hidden)
        for (const { act, e } of this.own.rescues.happened) {
          this.perform(act, e.x, e.y, e.a);
          if (act === JUST_IN_TIME) this.cast.cheer(e, this.mover.y);
        }
    }
    if (document.hidden) {
      this.queued = [];
      this.ghosts = [];
      this.own.forget();
    } else {
      for (const e of s.events) this.queued.push({ tick: s.tick, e, food: before?.food });
      const all = before ? [...changesBetween(before, s), ...this.cast.changesOf(before, s, this.me)] : [];
      if (before && this.journey) all.push(...this.journey.passing(before, s, this.where));
      for (const e of all) this.queued.push({ tick: s.tick + (e.act.after ?? 0), e });
      // What waits lets the rest go first.
      this.queued.sort((x, y) => x.tick - y.tick);
    }
    this.news.date(s.tick);
    prepare(s, this.news);
    this.onStep(s, before !== null && turned(before, s));
    if (s.phase !== this.phase) {
      this.phase = s.phase;
      this.news.begin(s);
      if (s.phase === Phase.Playing) this.hud.begin();
      this.onPhase(s.phase, before ? (this.journey?.fallsFor(before, s) ?? 0) : -1);
    }
    // Nobody has seen what came before, or nobody looks: there is nothing to wait for.
    if (unseen) this.showRuns(Infinity);
  }

  private reconcile(me: PlayerView, s: Snapshot, unseen: boolean): void {
    const m = this.mover,
      { x: bx, y: by } = m;
    copyMover(me, m);
    while (this.pending.length > 0 && this.pending[0].seq <= s.ack) this.pending.shift();
    if (!me.downed)
      for (const p of this.pending) {
        stepMover(m, p, this.stats, canUseCrop(s, p.crop), s.leg === Leg.Village);
        this.own.ate(p.seq, m);
      }
    this.prev.x += m.x - bx;
    this.prev.y += m.y - by;
    this.slip.push(bx - m.x, by - m.y, unseen);
  }

  private tick(): void {
    const s = this.latest;
    if (!s) return;
    const me = playerOf(s, this.me);
    const input: PlayerInput = { seq: ++this.seq, ...this.controls.sample(this.mover) };
    this.moving = input.mx !== 0 || input.my !== 0;
    this.own.tick(input.buttons);

    const m = this.mover;
    this.prev.x = m.x;
    this.prev.y = m.y;
    if (me && !me.downed) {
      const farm = this.own.farm ?? s;
      const did = stepMover(m, input, this.stats, canUseCrop(farm, input.crop), s.leg === Leg.Village);
      this.aim = Math.atan2(input.ay - m.y, input.ax - m.x);
      // In the order of the server, which says only the last one of an input.
      if (did & Did.Dash) this.act(input, Deed.Dash, s);
      if (did & Did.Fire) {
        const { kind, damage, ...birth } = slingshot(this.aim, this.stats);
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
      // Before doing it: with the last thing it needs, there is nothing left to hand over.
      const denied = isDenied(input, this.buttons, m, farm, this.own.village);
      if (input.buttons & Btn.Interact) {
        for (const e of this.own.interact(input.seq, m.x, m.y, input.crop as CropKind, s, { ...me, run: m.run }))
          this.trigger(e, farm.food, input.seq);
        if (this.own.ate(input.seq, m)) this.perform(DEED_CARDS.Eat, m.x, m.y, aimByte(this.aim), input.seq);
      }
      if (denied) this.hud.hand('denied', input.crop);
      this.buttons = input.buttons;
    }
    if (this.pending.length < OWED_MAX) this.pending.push(input);
    this.link.sendInput(input);

    this.ghosts = flown(this.ghosts, s);
  }

  /**
   * What lands does it with an event, which is seen when the rest of the screen gets there: its flight takes as much
   * longer as the server is far away. What hits whatever it touches goes at its own speed.
   */
  private ghost({ seq }: PlayerInput, shot: Volley[number]): void {
    const { life } = shot;
    const late = SHOTS[shot.kind].lands ? this.lateness() : 0;
    this.ghosts.push({ ...shot, struck: 0, seq, pace: life / (life + late) });
  }

  /** Ticks from what this player does until it is seen as the server did it: a second at most. */
  private lateness(): number {
    const unread = this.pending.length + 1;
    return Math.min(TICK_RATE, unread + (this.latest?.tick ?? 0) - this.playback.due);
  }

  /** What this player does: seen and heard without waiting for the server. */
  private act({ seq, crop }: PlayerInput, deed: Deed, s: Snapshot): void {
    this.own.begin(s, seq, deed, crop as CropKind);
    this.perform(deedCard(deed, crop as CropKind)!, this.mover.x, this.mover.y, aimByte(this.aim), seq);
  }

  /** `seq`: the input it comes from, while nobody knows whether the server agrees. */
  private perform(act: Act, x: number, y: number, a: number, seq?: number, maker = seq && makerOf(seq)): void {
    this.cast.show(act, x, y, a, seq);
    play(soundOf(act, a), { x, y, maker });
  }

  private readonly showDeed = (act: Act, { x, y }: PlayerView, aim: number, maker?: number): void =>
    this.perform(act, x, y, aim, undefined, maker);

  /** The server did not do what this player started in that input. */
  private undo(seq: number): void {
    this.cast.undo(seq);
    silence(makerOf(seq));
    this.queued = this.queued.filter((q) => q.seq !== seq);
    this.ghosts = this.ghosts.filter((g) => g.seq !== seq);
  }

  /** From the hand of whoever throws it to the beast, which eats it when it gets there. */
  private toss(e: GameEvent, card: Act, food: number, seq?: number): void {
    const isSpice = e.type === Ev.Spice,
      isMine = seq !== undefined || (!isSpice && e.target === this.me),
      from = isMine ? this.mover : this.latest && playerOf(this.latest, e.target);
    if (from && !isSpice) this.perform(card, from.x, from.y, e.a, seq);
    const act = biteOf(e, food, this.latest, isMine ? this.stats : null);
    if (!act) return;
    this.queued.push({ tick: this.playback.now + TILL_BITE, e: { act, x: e.x, y: e.y, a: e.a }, seq });
    this.queued.sort((x, y) => x.tick - y.tick);
  }

  /** What is still to be seen of the game says nothing over how it has ended. */
  private get isOver(): boolean {
    return this.phase === Phase.Won || this.phase === Phase.Lost;
  }

  /** What changed without an event. */
  private reveal({ act, x, y, a, born, beds, news, tip, fronts }: Change, tick: number): void {
    this.bedNews.tell(this.cast, this.hud, this.isOver ? { beds } : { beds, news, tip, fronts }, tick);
    if (born !== undefined) this.cast.enemyBorn(born);
    this.cast.show(act, x, y, a);
    play(soundOf(act, a), { x, y, maker: born });
  }

  private trigger(e: GameEvent, foodBefore = 0, seq?: number): void {
    const card = cardSeen(e, foodBefore, this.latest, seq === undefined ? null : this.stats);
    if (!card) return;
    if (e.type === Ev.Feed || e.type === Ev.Toss) this.isThrown = e.type === Ev.Toss;
    if (e.type === Ev.Toss || (e.type === Ev.Spice && this.isThrown)) return this.toss(e, card, foodBefore, seq);
    if (e.type === Ev.Kill) {
      this.cast.showDeath(e.a as EnemyKind, e.x, e.y);
      play(soundOf(card, e.a), e);
    } else this.perform(card, e.x, e.y, e.a, seq);
    // The screen still shows the plant that has just been pulled out.
    const rescue = this.own.rescues.see(this.plots, e, seq);
    if (rescue) this.perform(rescue, e.x, e.y, e.a);
    if (e.type === Ev.Hit && e.a > 0) this.cast.enemyStruck(e.target as EnemyKind, e.x, e.y);
    if (e.type === Ev.PlayerHurt) this.cast.playerStruck(e.a, e.a === this.me);
    this.hud.tell(e.type);
    const news = newsOf(e, this.latest?.night ?? false, this.news.offered);
    // The dawn of a pass has its own.
    if (news && !this.isOver && !(e.type === Ev.Dawn && this.latest && isStop(this.latest))) this.hud.banner(...news);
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

    this.playback.step(dt);
    const { a, b, t, now } = this.playback;
    const anew = this.playback.anew();
    // Whoever was dying does not go on in the next game.
    if (anew) this.cast.undo();

    while (this.queued.length && happened(this.queued[0].tick, now)) {
      const { tick, e, food } = this.queued.shift()!;
      if ('act' in e) this.reveal(e, tick);
      else this.trigger(e, food);
    }
    this.showRuns(now);
    const headline = last.phase === Phase.Playing ? this.news.headline(dt, isBusy(a, b)) : null;
    if (headline) this.hud.banner(...headline);

    this.slip.fade(dt);
    const k = this.acc / DT,
      m = this.mover;
    const x = this.prev.x + (m.x - this.prev.x) * k + this.slip.x,
      y = this.prev.y + (m.y - this.prev.y) * k + this.slip.y;

    const me = playerOf(last, this.me);
    const farm = this.own.farm ?? last;
    const plot = me && !me.downed && last.phase === Phase.Playing ? nearestPlot(farm.plots, x, y) : -1;
    const mouth = mouthAt(farm, x, y, plot, this.controls.crop as CropKind, this.stats);
    const f = (this.drawn ??= createFrame({ a, b, t }, this.plots, this.news.here));
    f.a = a;
    f.b = b;
    f.t = t;
    f.me = this.me;
    f.x = x;
    f.y = y;
    f.aim = this.aim;
    this.news.paint(f);
    f.leads = this.cast.herd?.leads ?? null;
    f.anew = anew;
    f.ghosts = this.ghosts;
    this.drawOwn(f, k);
    f.hintPlot = mouth ? -1 : plot;
    listenFrom(x, y);
    this.deeds.tell(f, this.showDeed, silence);
    if (this.controls.crop !== this.crop) this.hud.hand('choose', this.controls.crop);
    this.crop = this.controls.crop;
    this.states?.update(f, this.me);
    this.view.render(dt, f);
    this.hud.clear(f, this.view.sight, this.view.isAway);
    const ripe = f.hintPlot >= 0 && farm.plots[plot].stage >= Stage.Ripe;
    // What is seen on the ground: the last snapshot knows of it before it falls.
    const { barn } = this.shell;
    const tight = isTight(last.stock, barn, a.pickups, ripe ? unitsOf(farm.plots[plot], this.stats) : 0);
    this.hud.update(
      last,
      this.me,
      this.controls.crop,
      hintText({
        s: last,
        farm,
        me,
        plot,
        mouth,
        full: this.sated.see(farm.food),
        door: doorAt(farm, x, y),
        village: this.own.village,
        crop: this.controls.crop as CropKind,
        seeds: this.where.seeds,
        stats: this.stats,
        shell: this.shell,
      }),
      tight,
      barn,
      this.where,
    );
  }

  /** `k`: the part of the next tick that has gone by. */
  private drawOwn(f: FrameData, k: number): void {
    f.mine.moving = this.moving;
    f.mine.dashT = this.mover.dashT;
    this.own.draw(f.mine.deed, k);
    this.own.drawPlots(this.plots, (arrived(f) ? f.b : f.a).plots, this.playback.now);
  }
}
