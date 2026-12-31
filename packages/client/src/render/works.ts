import { Boon, ENEMIES, LANTERNS, LANTERN_REACH, TICK_RATE, computeShell, type ShellStats } from '@ce/shared';
import { SWARM, WORKS, timesOf, type Work } from '../entities/works.ts';
import { createStance, playOnce, pose } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';
import { lerp, present, type FrameData } from './moment.ts';

const START = computeShell([]);
/** Seconds that those who live in the lanterns take to come, from the mouth of the beast backwards. */
const COMES = 0.12;

/** One of them, with how many times it has been built and since when. */
interface Built {
  work: Work;
  figure: Figure;
  size: number;
  since: number;
}

/** What the team has chosen for the shell and stays on it. In a game that starts there is nothing. */
export class Works {
  private readonly all: Built[];
  private readonly swarms: Figure[];
  private readonly dazzled: Figure[] = [];
  /** The lanterns that are out, where nobody lives. */
  dimmed: readonly number[] = [];
  /** When they came to live in the lanterns, or infinity if they have not. */
  private lively = Infinity;
  /** How many times they have been chosen. */
  private many = 0;
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.all = Object.values(WORKS).map((work) => ({ work, figure: this.figure(), size: 0, since: -Infinity }));
    this.swarms = LANTERNS.map(() => this.figure());
  }

  private figure(): Figure {
    return new Figure(this.scene.layers, this.scene.assets.sprite('px'));
  }

  /**
   * `start`: what the journey started with, which nobody has built on the shell. `now`: what is new is seen while it is
   * built. Otherwise it was already there for whoever looks.
   */
  build(shell: ShellStats, now: boolean, start = START): void {
    const since = now ? this.scene.time : -Infinity;
    for (const built of this.all) {
      const size = built.work.size(shell, start);
      if (size > built.size) built.since = since;
      built.size = size;
    }
    this.many = timesOf(Boon.LiveLanterns, 'dazzle', shell.dazzle);
    if (shell.dazzle === 0) this.lively = Infinity;
    else if (this.lively === Infinity) this.lively = since;
  }

  draw(f: FrameData | null): void {
    for (const built of this.all) this.drawWork(built, f !== null);
    this.drawSwarms(f);
  }

  private drawWork({ work, figure, size, since }: Built, playing: boolean): void {
    const { assets, lights, time } = this.scene,
      { stance } = this;
    if (size === 0 || !playing) {
      figure.hide();
      return;
    }
    const { x, y } = work.at,
      { rises, stands } = work.stages[Math.min(size, work.stages.length) - 1];
    stance.time = time;
    stance.id = 0;
    if (!playOnce(figure, assets.clip(rises.clip), (time - since) * TICK_RATE, x, y, stance))
      pose(assets, figure, stands, x, y, stance);
    figure.depth = y;
    if (work.light) lights.add(x, y, work.light);
  }

  private drawSwarms(f: FrameData | null): void {
    const { assets, lights, time } = this.scene,
      { stance } = this;
    stance.time = time;
    let shown = 0;
    for (let i = 0; i < LANTERNS.length; i++) {
      const swarm = this.swarms[i];
      if (!f || time - this.lively < i * COMES || this.dimmed.includes(i)) {
        swarm.hide();
        continue;
      }
      const { x, y } = LANTERNS[i];
      stance.id = i;
      pose(assets, swarm, SWARM.clips[Math.min(this.many, SWARM.clips.length) - 1], x + 4, y, stance);
      swarm.depth = y + 1;
      lights.add(x, y, SWARM.light);
    }
    if (f && time >= this.lively) shown = this.drawDazzled(f);
    for (let i = shown; i < this.dazzled.length; i++) this.dazzled[i].hide();
  }

  /** Those that the lanterns slow down, by the same rule. Returns how many. */
  private drawDazzled(f: FrameData): number {
    const { a, b, t } = f;
    const { assets } = this.scene;
    let shown = 0;
    for (const e of b.enemies.values()) {
      const before = a.enemies.get(e.id);
      if (ENEMIES[e.kind].family !== 'parasite' || !present(f, before)) continue;
      const x = lerp(before?.x ?? e.x, e.x, t),
        y = lerp(before?.y ?? e.y, e.y, t);
      let near = false;
      for (let i = 0; i < LANTERNS.length; i++)
        if (!this.dimmed.includes(i) && Math.hypot(LANTERNS[i].x - x, LANTERNS[i].y - y) < LANTERN_REACH) near = true;
      if (!near) continue;
      const figure = (this.dazzled[shown] ??= this.figure());
      shown++;
      this.stance.id = e.id;
      pose(assets, figure, SWARM.dazzled, x, y + 6, this.stance);
      figure.depth = y + 7;
    }
    return shown;
  }
}
