import {
  CROPS,
  DT,
  Did,
  ENEMIES,
  Ev,
  MOUTH,
  Phase,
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
  type GameEvent,
  type PlayerInput,
  type PlayerView,
  type RunState,
  type ShotBirth,
  type Snapshot,
} from '@ce/shared';
import { play, type SfxName } from './audio.ts';
import type { Hud } from './hud.ts';
import type { Controls } from './input.ts';
import { onlyKnown, onlyKnownRun } from './known.ts';
import type { Ghost } from './moment.ts';
import type { Link } from './net.ts';
import type { View } from './view.ts';

const SOUND: Partial<Record<number, SfxName>> = {
  [Ev.Hit]: 'hit',
  [Ev.Kill]: 'kill',
  [Ev.Boom]: 'boom',
  [Ev.Flame]: 'flame',
  [Ev.Plant]: 'plant',
  [Ev.Water]: 'water',
  [Ev.Harvest]: 'harvest',
  [Ev.Feed]: 'feed',
  [Ev.Awaken]: 'awaken',
  [Ev.PlayerHurt]: 'hurt',
  [Ev.Down]: 'down',
  [Ev.Revive]: 'revive',
  [Ev.HeartHurt]: 'heart',
  [Ev.Eaten]: 'eaten',
  [Ev.Slam]: 'slam',
  [Ev.Night]: 'night',
  [Ev.Dawn]: 'dawn',
  [Ev.Pickup]: 'pickup',
  [Ev.Dash]: 'dash',
  [Ev.Shoot]: 'shoot',
};
/** Respuestas a una acción: se muestran al llegar, sin esperar al búfer de interpolación. */
const IMMEDIATE = new Set<number>([Ev.Flame, Ev.Plant, Ev.Water, Ev.Harvest, Ev.Feed, Ev.PlayerHurt]);

/** Une red, predicción e interpolación. No sabe nada de WebSockets ni de Pixi por dentro. */
export class Game {
  onPhase: (phase: number) => void = () => {};
  latest: Snapshot | null = null;
  /** Of this player. */
  stats = computeStats([]);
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
  private queued: { tick: number; e: GameEvent }[] = [];
  private readonly mover = createMover();
  private readonly prev = { x: 0, y: 0 };
  /** Error de predicción que se disuelve poco a poco en vez de dar un salto. */
  private readonly slip = { x: 0, y: 0 };
  private ghosts: Ghost[] = [];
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
    this.renderTick = first || Math.abs(drift) > 15 ? target : this.renderTick + drift * 0.08;

    const me = s.players.find((p) => p.id === this.me);
    if (me) this.reconcile(me, s, first);
    for (const e of s.events) {
      if ((e.type === Ev.Shoot || e.type === Ev.Dash) && e.a === this.me) continue;
      if (document.hidden) continue;
      if (IMMEDIATE.has(e.type)) this.trigger(e);
      else this.queued.push({ tick: s.tick, e });
    }
    if (s.phase !== this.phase) {
      this.phase = s.phase;
      this.onPhase(s.phase);
    }
  }

  private reconcile(me: PlayerView, s: Snapshot, first: boolean): void {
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
    if (first || Math.hypot(this.slip.x, this.slip.y) > 48) {
      this.slip.x = 0;
      this.slip.y = 0;
      this.prev.x = m.x;
      this.prev.y = m.y;
    }
  }

  private tick(): void {
    const s = this.latest;
    if (!s) return;
    const me = s.players.find((p) => p.id === this.me);
    const { mx, my, buttons } = this.controls.sample();
    const at = this.view.screenToWorld(this.controls.mouseX, this.controls.mouseY);
    const clip = (n: number): number => Math.max(-2000, Math.min(2000, Math.round(n)));
    const input: PlayerInput = {
      seq: ++this.seq,
      mx,
      my,
      ax: clip(at.x),
      ay: clip(at.y),
      buttons,
      crop: this.controls.crop,
    };

    const m = this.mover;
    this.prev.x = m.x;
    this.prev.y = m.y;
    if (me && !me.downed) {
      const did = stepMover(m, input, this.stats, canUseCrop(s, input.crop));
      this.aim = Math.atan2(input.ay - m.y, input.ax - m.x);
      if (did & Did.Dash) play('dash');
      if (did & Did.Fire) {
        this.ghost(slingshot(this.aim));
        play('shoot');
      }
      const volley = did & Did.Use ? CROPS[input.crop].volley?.(this.aim) : undefined;
      if (volley) {
        for (const shot of volley) this.ghost(shot);
        play('burst');
      }
      if (did & Did.Use && s.stock[input.crop] === 1)
        this.hud.banner(`Último ${CROPS[input.crop].name.toLowerCase()}`, 1);
    }
    if (this.pending.length < 90) this.pending.push(input);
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

  private trigger(e: GameEvent): void {
    this.view.effect(e);
    const sound = SOUND[e.type];
    if (sound) play(sound);
    if (e.type === Ev.PlayerHurt && e.a === this.me) this.view.hurtShake();
    else if (e.type === Ev.Night) this.hud.banner(`Cae la noche ${e.a}`);
    else if (e.type === Ev.Dawn) this.hud.banner(`Amanece el día ${e.a}`);
    else if (e.type === Ev.Awaken) this.hud.banner(`¡${CROPS[e.a].name} despierta!`, 1.6);
  }

  frame(dt: number): void {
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

    while (this.queued.length && this.queued[0].tick <= this.renderTick + 0.5) this.trigger(this.queued.shift()!.e);

    const fade = Math.exp(-dt * 12);
    this.slip.x *= fade;
    this.slip.y *= fade;
    const k = this.acc / DT,
      m = this.mover;
    const x = this.prev.x + (m.x - this.prev.x) * k + this.slip.x,
      y = this.prev.y + (m.y - this.prev.y) * k + this.slip.y;

    const me = last.players.find((p) => p.id === this.me);
    const plot = me && !me.downed && last.phase === Phase.Playing ? nearestPlot(last.plots, x, y) : -1;
    const atMouth = Math.hypot(x - MOUTH.x, y - MOUTH.y) < MOUTH.r;
    this.view.render(dt, {
      a,
      b,
      t,
      me: this.me,
      x,
      y,
      aim: this.aim,
      ghosts: this.ghosts,
      hintPlot: atMouth ? -1 : plot,
    });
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
          : `E · Alimentar con ${name}`;
    if (plot < 0) return '';
    const p = s.plots[plot],
      crop = CROPS[p.crop].name.toLowerCase();
    if (p.stage === Stage.Empty) return `E · Plantar ${name}`;
    if (p.stage === Stage.Dry) return `E · Regar ${crop}`;
    return p.stage === Stage.Restless ? `E · ¡Arrancar ${crop} ya! (doble)` : `E · Cosechar ${crop}`;
  }
}
