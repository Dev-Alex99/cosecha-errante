import { Container } from 'pixi.js';
import { BED_PLOTS, PLOTS, Phase, Stage, TICK_RATE, type CropKind, type PlotView } from '@ce/shared';
import { CROP_CARDS } from '../entities/index.ts';
import {
  BEATS,
  BREATH,
  WAKING,
  actOf,
  beatsGone,
  mostUrgent,
  petalsOf,
  ticksLeft,
  urgency,
} from '../entities/waking.ts';
import { createStance, playOnce, type Clip, type Stance } from './clips.ts';
import { Figure } from './figure.ts';
import type { Rect } from './framing.ts';
import { signPlace } from './signs.ts';
import { hasSomeone, type Area } from '../sight.ts';
import type { Scene } from './layers.ts';
import { arrived, type FrameData } from './moment.ts';

/** Ticks that a beat is seen in what is over the ground. */
const PULSE = 7;
/** The dial of the one that wakes up first, by the seconds that are left, and that of the rest. */
const HURRY = [0xff8a3c, 0xff8a3c, 0xffb347, 0xffcf5a] as const,
  CALM = 0xffe9a0,
  LATER = 0x9fb48c;

/** How much of a dial is seen with somebody behind it, how far it reaches and how fast it changes, in times a second. */
const THIN = { alpha: 0.35, half: 13, speed: 12 } as const;
const NONE: readonly PlotView[] = [];

/** Roots from a plot to the heart: how far they start, how far from it they end and what is between two of them. */
const ROOTS = { from: 25, to: 32, every: 15 } as const;
/** How many parts of a root come up and go away in a second, at most. */
const GROWS = 22,
  GOES = 30;
/** Ticks between two moments of a root that has come up. */
const STIR = 5;

/** The way from a plot to the heart, where the plant wants to go. */
class Trail {
  private readonly roots: { figure: Figure; x: number; y: number; since: number }[] = [];
  /** How many of them are out, with decimals. */
  private out = 0;
  private readonly scene: Scene;

  constructor(scene: Scene, plot: number) {
    this.scene = scene;
    const { x, y } = PLOTS[plot],
      far = Math.hypot(x, y);
    for (let at: number = ROOTS.from; at <= far - ROOTS.to; at += ROOTS.every) {
      // Not in a line: a root goes round what it finds.
      const aside = Math.sin(at * 0.19 + plot) * 5,
        part = 1 - at / far;
      this.roots.push({
        figure: new Figure({ shadows: scene.layers.shadows, crowd: scene.layers.low }, scene.assets.sprite('px')),
        x: Math.round(x * part - (y / far) * aside),
        y: Math.round(y * part + (x / far) * aside),
        since: 0,
      });
    }
  }

  /** `part`: how much of the way they should have gone, from 0 to 1. */
  draw(part: number, dt: number, stance: Stance): void {
    const { assets, calm, time } = this.scene,
      { roots, out: before } = this,
      body = assets.clip(WAKING.root),
      end = assets.clip(WAKING.tip),
      goal = part * roots.length;
    if (before === 0 && goal === 0) return;
    this.out = calm ? goal : Math.max(before - GOES * dt, Math.min(before + GROWS * dt, goal));
    for (let i = 0; i < roots.length; i++) {
      const root = roots[i];
      if (this.out <= i) {
        root.figure.hide();
        continue;
      }
      if (before <= i) root.since = time;
      // What goes away sinks first.
      const sinks = this.out < before && this.out < i + 1;
      const frame = calm ? 2 : sinks ? 0 : rootFrame((time - root.since) * TICK_RATE, i);
      const isEnd = i === roots.length - 1 || this.out <= i + 1;
      root.figure.draw(isEnd ? end : body, frame, root.x, root.y, stance);
      root.figure.depth = root.y;
    }
  }
}

/** It comes up, goes past its place and stays there, moving: each one in its own time. */
function rootFrame(ticks: number, i: number): number {
  if (ticks < 2) return 0;
  return ticks < 4 ? 1 : 2 + (Math.floor(ticks / STIR + i) % 3);
}

/** What says how long is left, over everything else. */
interface Sign {
  all: Container;
  arrow: Figure;
  dial: Figure;
  face: Figure;
}

interface Waker {
  /** In the ground. */
  cracks: Figure;
  wave: Figure;
  /** Since it was the first one to wake up. */
  trail: Trail | null;
  /** Beats that have gone by, and when the last one was. -1 while it is not restless. */
  beats: number;
  beatAt: number;
  petals: number;
}

/**
 * The scene of the plants that are about to wake up: what each one does to the ground around it, the roots of the first
 * one on their way to the heart, and the dial of each one, which nobody loses sight of. `Farm` draws the plants.
 */
export class Waking {
  /** Of each plot, ticks until its plant wakes up. Infinity if it will not. */
  readonly left: number[] = PLOTS.map(() => Infinity);
  /** The plot whose plant wakes up first, or -1. */
  first = -1;
  private readonly wakers: Waker[];
  /** One for each plot, and the last one, over the rest, for the plant that wakes up first. */
  private readonly signs: Sign[];
  private readonly stance = createStance();
  private readonly place = { x: 0, y: 0, arrow: -1 };
  private readonly area: Area = { left: 0, top: 0, right: 0, bottom: 0 };
  private drawnAt = 0;
  /** Seconds since the last frame. */
  private dt = 0;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    const { layers, assets } = scene;
    const flat = (parent: Container): Figure => new Figure(layers, assets.sprite('px'), parent);
    this.wakers = PLOTS.map(() => ({
      cracks: flat(layers.cracks),
      wave: flat(layers.cracks),
      trail: null,
      beats: -1,
      beatAt: -Infinity,
      petals: 0,
    }));
    this.signs = [...PLOTS, null].map(() => {
      const all = new Container();
      all.visible = false;
      layers.signs.addChild(all);
      return { all, arrow: flat(all), dial: flat(all), face: flat(all) };
    });
  }

  /** What the plant of that plot does now, if it is no longer what it does while it has time. */
  clipOf(i: number, { crop, stage }: PlotView): Clip | null {
    const act = stage === Stage.Restless ? actOf(this.left[i]) : 'restless';
    return act === 'restless' ? null : CROP_CARDS[crop as CropKind].waking[act];
  }

  /** Before the plants, which go by what is left. */
  draw(f: FrameData): void {
    const { a, b, t } = f,
      { time } = this.scene,
      now = arrived(f) ? b : a;
    // Once the game has ended nothing wakes up: what was on its way goes back.
    const plots = now.phase === Phase.Playing ? f.plots : NONE;
    this.dt = Math.max(0, time - this.drawnAt);
    this.drawnAt = time;
    // What the plots say is of the last news that have arrived: some time has gone by since then.
    const since = now === b ? 0 : t * (b.tick - a.tick);
    this.first = mostUrgent(plots, this.first);
    for (let i = 0; i < PLOTS.length; i++) {
      this.left[i] = i < plots.length ? Math.max(0, ticksLeft(plots[i]) - since) : Infinity;
      this.drawOne(i, plots[i], this.dt);
    }
  }

  private drawOne(i: number, plot: PlotView | undefined, dt: number): void {
    const { scene, stance } = this,
      { assets, lights, time, calm } = scene;
    const left = this.left[i],
      waker = this.wakers[i],
      { x, y } = PLOTS[i];
    if (!plot || left === Infinity) {
      waker.cracks.hide();
      waker.wave.hide();
      waker.beats = -1;
      waker.petals = 0;
      waker.trail?.draw(0, dt, stance);
      return;
    }
    const { waking, lights: own } = CROP_CARDS[plot.crop],
      hurry = urgency(left);
    const gone = beatsGone(left);
    if (gone !== waker.beats) {
      waker.beats = gone;
      waker.beatAt = time;
    }
    const beat = (time - waker.beatAt) * TICK_RATE;
    stance.color = waking.color;
    const cracks = assets.clip(WAKING.cracks);
    waker.cracks.draw(cracks, Math.min(cracks.timeline.ends.length - 1, Math.floor(hurry * 6.5)), x, y + 2, stance);
    this.drawWave(waker, i, beat, x, y, hurry);
    // They get to the heart when it takes its breath.
    const part = i === this.first ? Math.min(1, 0.1 + 0.9 * (hurry / urgency(BREATH))) : 0;
    if (part > 0) waker.trail ??= new Trail(scene, i);
    waker.trail?.draw(part, dt, stance);

    const gathers = left < BREATH;
    const pulse = calm || gathers ? 0 : Math.max(0, 1 - beat / PULSE);
    const size = (1 + hurry * 0.75 + pulse * 0.3) * (gathers && !calm ? 0.35 + (0.65 * left) / BREATH : 1);
    // The rest shine less, so that it is known where to go first.
    if (own.restless) lights.add(x, y, own.restless, i === this.first ? size : size * 0.7, i === this.first ? 1 : 0.7);
  }

  /** Every beat goes along the ground, from the one that wakes up first. In the end it comes back, with all the rest. */
  private drawWave(waker: Waker, i: number, beat: number, x: number, y: number, hurry: number): void {
    const { stance } = this,
      { assets, calm } = this.scene,
      art = assets.clip(WAKING.wave),
      left = this.left[i];
    // Of the others, only the one with which they say that they are there.
    const seen = i === this.first || hurry < 0.05;
    if (calm || !seen || waker.beats >= BEATS.length) {
      if (calm || left > BREATH || !seen) waker.wave.hide();
      else waker.wave.draw(art, Math.floor((left / BREATH) * (art.timeline.ends.length - 1)), x, y + 2, stance);
      return;
    }
    playOnce(waker.wave, art, beat, x, y + 2, stance);
  }

  /** The dials, when everything else is in its place. `window`: the part of the world that is on the screen. */
  drawSigns(f: FrameData, window: Rect): void {
    const last = this.signs.length - 1;
    for (let i = 0; i < last; i++) {
      if (i !== this.first && this.left[i] < Infinity) this.drawSign(this.signs[i], i, f, window);
      else this.signs[i].all.visible = false;
    }
    if (this.first >= 0) this.drawSign(this.signs[last], this.first, f, window);
    else this.signs[last].all.visible = false;
  }

  /** Out of the screen, those of a bed are in the same direction: only the first of them is seen. */
  private isCovered(i: number): boolean {
    const bed = Math.floor(i / BED_PLOTS) * BED_PLOTS;
    for (let j = bed; j < bed + BED_PLOTS; j++)
      if (this.left[j] < this.left[i] || (this.left[j] === this.left[i] && j < i)) return true;
    return false;
  }

  /** Whoever is behind it is seen through it: at once if it has just appeared, and otherwise little by little. */
  private thin(sign: Sign, appears: boolean, x: number, y: number, f: FrameData): void {
    const { area } = this;
    area.left = x - THIN.half;
    area.right = x + THIN.half;
    area.top = y - THIN.half;
    area.bottom = y + THIN.half;
    const goal = hasSomeone(area, f) ? THIN.alpha : 1,
      { alpha } = sign.all;
    sign.all.alpha = appears ? goal : alpha + (goal - alpha) * Math.min(1, this.dt * THIN.speed);
  }

  private drawSign(sign: Sign, i: number, f: FrameData, window: Rect): void {
    const plot = f.plots[i],
      appears = !sign.all.visible;
    const { place, stance, scene } = this,
      { assets, calm, time, fx } = scene;
    const left = this.left[i],
      first = i === this.first,
      waker = this.wakers[i],
      petals = petalsOf(left);
    signPlace(window, PLOTS[i].x, PLOTS[i].y, place);
    sign.all.visible = place.arrow < 0 || !this.isCovered(i);
    if (!sign.all.visible) return;
    this.thin(sign, appears, place.x, place.y, f);

    const beat = (time - waker.beatAt) * TICK_RATE;
    const jump = first && !calm && beat < PULSE ? Math.round(Math.sin((beat / PULSE) * Math.PI) * 4) : 0;
    const x = Math.round(place.x),
      y = Math.round(place.y) - jump;
    const color = first ? (HURRY[petals] ?? CALM) : LATER;
    stance.color = color;
    const art = assets.clip(plot.patient ? WAKING.patientDial : WAKING.dial);
    sign.dial.draw(art, Math.min(petals, Math.max(0, art.timeline.ends.length - 1)), x, y, stance);
    if (place.arrow >= 0) sign.arrow.draw(assets.clip(WAKING.arrow), place.arrow, x, y, stance);
    else sign.arrow.hide();
    const face = assets.clip(CROP_CARDS[plot.crop].waking.face);
    sign.face.draw(face, left < 2.2 * TICK_RATE ? 2 : left < 4.1 * TICK_RATE ? 1 : 0, x, y, stance);

    if (first && !calm && petals < waker.petals) {
      // Clockwise from the top: the one that has just fallen is the next one.
      const all = art.timeline.ends.length - 1,
        turn = (-0.25 + (all - petals - 0.5) / all) * Math.PI * 2;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      fx.add('waking.petal', x + cos * 10, y + sin * 10, {
        vx: cos * 26,
        vy: sin * 14 - 30,
        g: 130,
        life: 0.7,
        to: 0.8,
        tint: color,
      });
    }
    waker.petals = petals;
  }
}
