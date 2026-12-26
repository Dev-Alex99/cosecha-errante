import {
  CROPS,
  DT,
  Did,
  Difficulty,
  ENEMIES,
  Ev,
  MOUTH,
  Phase,
  RESTLESS_MULT,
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
  stepFlight,
  stepMover,
  type CropKind,
  type EnemyKind,
  type GameEvent,
  type PlayerInput,
  type PlayerView,
  type RunState,
  type ShotBirth,
  type Snapshot,
} from '@ce/shared';
import { spillText } from './alerts.ts';
import { soundOf, type Act } from './entities/card.ts';
import { cardOf } from './entities/events.ts';
import { CROP_CARDS } from './entities/index.ts';
import { PLAYER_ACTS } from './entities/player.ts';
import type { Hud } from './hud.ts';
import { keyName, type Controls } from './input.ts';
import { onlyKnown, onlyKnownRun } from './known.ts';
import type { Link } from './net.ts';
import { happened, playerOf, type FrameData, type Ghost } from './render/moment.ts';
import type { View } from './render/view.ts';
import { listenFrom, play } from './sound/audio.ts';
import { StateSounds } from './sound/states.ts';

const E = keyName('interact');

/**
 * Inputs without an answer that are remembered: 5 s of them. A live connection never owes more, because after 3 s of
 * silence it is given up for lost, and the rest is for the trip.
 */
const OWED_MAX = 150;

/** Une red, predicción e interpolación. No sabe nada de WebSockets ni de Pixi por dentro. */
export class Game {
  onPhase: (phase: number) => void = () => {};
  latest: Snapshot | null = null;
  /** Of this player. */
  stats = computeStats([]);
  private hard = false;
  /** Until the first snapshot of a connection, the screen keeps showing the last one of the previous connection. */
  private fresh = true;
  private me = -1;
  private snapshotEvery = 2;
  private seq = 0;
  private acc = 0;
  private renderTick = 0;
  private aim = 0;
  private crop = 0;
  private phase = -1;
  private buffer: Snapshot[] = [];
  private pending: PlayerInput[] = [];
  private queued: { tick: number; e: GameEvent }[] = [];
  private readonly mover = createMover();
  /** Where it was a tick ago. */
  private readonly prev = { x: this.mover.x, y: this.mover.y };
  /** Error de predicción que se disuelve poco a poco en vez de dar un salto. */
  private readonly slip = { x: 0, y: 0 };
  private ghosts: Ghost[] = [];
  private drawn: FrameData | null = null;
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

  /** También se llama al reconectar: el servidor vuelve a contar los inputs desde cero. */
  welcome(id: number, snapshotEvery: number): void {
    this.me = id;
    this.snapshotEvery = snapshotEvery;
    this.seq = 0;
    this.pending = [];
    this.fresh = true;
  }

  /** It arrives before the first snapshot it is true for. */
  updateRun(run: RunState): void {
    const mine = onlyKnownRun(run).players.find((p) => p.id === this.me);
    this.stats = computeStats(mine?.upgrades ?? []);
    if (run.difficulty === Difficulty.Hard && !this.hard) this.hud.banner('Dificultad alta');
    this.hard = run.difficulty === Difficulty.Hard;
  }

  private receive(data: Uint8Array): void {
    const s = onlyKnown(decodeSnapshot(data));
    const first = this.fresh;
    if (first) {
      this.buffer = [];
      this.queued = [];
      this.fresh = false;
    }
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
    if (me) this.reconcile(me, s, unseen);
    if (document.hidden) {
      this.queued = [];
      this.ghosts = [];
    }
    for (const e of s.events) {
      if ((e.type === Ev.Shoot || e.type === Ev.Dash) && e.a === this.me) continue;
      if (document.hidden) continue;
      if (cardOf(e).atOnce) this.trigger(e);
      else this.queued.push({ tick: s.tick, e });
    }
    if (s.phase !== this.phase) {
      this.phase = s.phase;
      this.onPhase(s.phase);
    }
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

    const m = this.mover;
    this.prev.x = m.x;
    this.prev.y = m.y;
    if (me && !me.downed) {
      const did = stepMover(m, input, this.stats, canUseCrop(s, input.crop));
      this.aim = Math.atan2(input.ay - m.y, input.ax - m.x);
      if (did & Did.Dash) this.act(PLAYER_ACTS.Dash);
      if (did & Did.Fire) {
        this.ghost(slingshot(this.aim));
        this.act(PLAYER_ACTS.Fire);
      }
      if (did & Did.Use) {
        const crop = CROPS[input.crop];
        for (const { kind, x, y, vx, vy, life } of crop.volley?.({ x: m.x, y: m.y, aim: this.aim }, input) ?? [])
          this.ghosts.push({ kind, x, y, vx, vy, life });
        this.act(CROP_CARDS[input.crop as CropKind].use);
        if (s.stock[input.crop] === 1) this.hud.banner(`Último ${crop.name.toLowerCase()}`, 1);
      }
    }
    if (this.pending.length < OWED_MAX) this.pending.push(input);
    this.link.sendInput(input);

    this.ghosts = this.ghosts.filter((g) => {
      stepFlight(g);
      for (const e of s.enemies.values())
        if (canBeHit(e) && Math.hypot(e.x - g.x, e.y - g.y) < ENEMIES[e.kind].radius + 4) return false;
      return g.life > 0;
    });
  }

  private ghost(shot: ShotBirth): void {
    this.ghosts.push({ kind: shot.kind, ...launchFlight(shot, this.mover.x, this.mover.y) });
  }

  /** What this player does: seen and heard without waiting for the server. */
  private act(act: Act): void {
    this.view.show(act, this.mover.x, this.mover.y, 0);
    play(soundOf(act, 0), this.mover);
  }

  private trigger(e: GameEvent): void {
    const card = cardOf(e);
    if (e.type === Ev.Kill) this.view.showDeath(e.a as EnemyKind, e.x, e.y);
    else this.view.show(card, e.x, e.y, e.a);
    play(soundOf(card, e.a), e);
    if (e.type === Ev.PlayerHurt && e.a === this.me) this.view.hurtShake();
    else if (e.type === Ev.Night) this.hud.banner(`Cae la noche ${e.a}`);
    else if (e.type === Ev.Dawn) this.hud.banner(`Amanece el día ${e.a}`);
    else if (e.type === Ev.Awaken) this.hud.banner(`¡${CROPS[e.a].name} despierta!`, 1.6);
  }

  /**
   * With the tab hidden nobody plays: nothing is sent, alone the game stops, and online the server finds the player absent
   * after 3 s and goes on without them. It is decided here because browsers do not agree: Chrome gives a hidden page no
   * frames, and Firefox one after 1, 2, 4, 8... seconds. What still arrives is kept up to date in `receive`. `Controls`
   * lets go of the keys and `Player` stops the sound.
   */
  frame(dt: number): void {
    if (document.hidden) return;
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

    while (this.queued.length && happened(this.queued[0].tick, this.renderTick)) this.trigger(this.queued.shift()!.e);

    const fade = Math.exp(-dt * 12);
    this.slip.x *= fade;
    this.slip.y *= fade;
    const k = this.acc / DT,
      m = this.mover;
    const x = this.prev.x + (m.x - this.prev.x) * k + this.slip.x,
      y = this.prev.y + (m.y - this.prev.y) * k + this.slip.y;

    const me = playerOf(last, this.me);
    const plot = me && !me.downed && last.phase === Phase.Playing ? nearestPlot(last.plots, x, y) : -1;
    const atMouth = Math.hypot(x - MOUTH.x, y - MOUTH.y) < MOUTH.r;
    const f = (this.drawn ??= { a, b, t, me: -1, x, y, aim: 0, ghosts: [], hintPlot: -1 });
    f.a = a;
    f.b = b;
    f.t = t;
    f.me = this.me;
    f.x = x;
    f.y = y;
    f.aim = this.aim;
    f.ghosts = this.ghosts;
    f.hintPlot = atMouth ? -1 : plot;
    listenFrom(x, y);
    if (this.controls.crop !== this.crop) play('choose');
    this.crop = this.controls.crop;
    this.states.update(f, this.me);
    this.view.render(dt, f);
    this.hud.update(last, this.me, this.controls.crop, this.hint(last, me, plot, atMouth));
  }

  private hint(s: Snapshot, me: PlayerView | undefined, plot: number, atMouth: boolean): string {
    if (s.phase !== Phase.Playing || !me) return '';
    if (me.downed)
      return s.players.some((p) => p.id !== me.id && !p.absent)
        ? 'Caíste: que un compañero se acerque'
        : 'Caíste: te levantarás en unos segundos';
    const name = CROPS[this.controls.crop].name.toLowerCase();
    if (atMouth)
      return s.stock[this.controls.crop] === 0
        ? `No queda ${name}`
        : s.food >= 99
          ? 'La bestia está llena'
          : `${E} · Alimentar con ${name}`;
    if (plot < 0) return '';
    const p = s.plots[plot],
      crop = CROPS[p.crop].name.toLowerCase();
    if (p.stage === Stage.Empty) return `${E} · Plantar ${name}`;
    if (p.stage === Stage.Dry) return `${E} · Regar ${crop}`;
    const restless = p.stage === Stage.Restless;
    const spill = spillText(CROPS[p.crop].yield * (restless ? RESTLESS_MULT : 1), s.stock);
    return `${E} · ${restless ? `¡Arrancar ${crop} ya! (doble)` : `Cosechar ${crop}`}${spill}`;
  }
}
