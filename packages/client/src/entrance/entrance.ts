import type { View } from '../render/view.ts';
import { MENU_MIDDLE, menuCenter, menuScale } from '../render/framing.ts';
import { FIRST } from '../prologue.ts';
import { play, surround } from '../sound/audio.ts';
import { ease, mix } from '../hill/curves.ts';
import { Night, type Tools } from './night.ts';
import {
  CUES,
  CUTS,
  STILLS,
  betweenStills,
  shotAt,
  stillAt,
  through,
  wordsAt,
  type Close,
  type Shot,
} from './script.ts';
import { Side } from './side.ts';

/** From where to where each shot of the shell goes. */
const WAYS = {
  farm: [FIRST, [-60, 42, 2.7]],
  beats: [
    [-60, 42, 2.7],
    [0, 12, 3.4],
  ],
  feed: [
    [264, 8, 2.1],
    [236, 14, 2.4],
  ],
  night: [
    [108, 62, 2.6],
    [92, 44, 2.2],
  ],
} as const satisfies Partial<Record<Shot, readonly [Close, Close]>>;
/** Seconds in which it goes from the mouth of the beast to the garden, while the night falls. */
const PANS = 1.8;

/** Seconds in which the bars come at the start, and go away at the end, as the menu comes. */
const OPENS = 0.6;

/** When it goes dark for a moment. */
const SHUTS = [CUTS.hill, CUTS.feed];

/** Those on the shell. The rest are beside it. */
type Above = 'farm' | 'beats' | 'feed' | 'night' | 'dawn';
const above = (shot: Shot): shot is Above =>
  shot === 'farm' || shot === 'beats' || shot === 'feed' || shot === 'night' || shot === 'dawn';

/** How dark it is on the shell: from 0, by day, to 1, at night. */
const hourAt = (time: number): number =>
  time < CUTS.feed
    ? 0
    : time < CUTS.dawn
      ? 0.16 + 0.22 * through('feed', time) + 0.62 * ease(time, CUTS.night, CUTS.night + PANS + 0.4)
      : 1 - ease(time, CUTS.dawn, CUTS.dawn + 2.4);

/** How strongly each beat shakes the shell. */
const BEATS = 4;

/** The page around the scene: what is read, and what goes over it all. Each part of it, from 0 to 1. */
export interface Page {
  say: (words: string) => void;
  cover: (dark: number) => void;
  /** How far from its side the light of the sun has got, and how much of it is left. */
  shine: (front: number, glow: number) => void;
  /** How much of the bars over and under it is there. */
  frame: (bars: number) => void;
}
/** Seconds that the sun takes to go through the shell. It takes with it what the night has left. */
const SWEEPS = 1.1;

export class Entrance {
  time = 0;
  private readonly view: View;
  private readonly side: Side;
  private readonly night: Night;
  private readonly page: Page;
  /** Of `CUES`, or of `STILLS`. */
  private next = 0;
  /** Whether there is nobody on the shell any more. */
  private isStruck = false;
  private isFirst = true;
  /** Seconds of the still ones. */
  private held = 0;
  private shot: Shot = 'farm';
  /** Where the menu looks from. */
  private readonly home: [x: number, y: number, close: number] = [0, MENU_MIDDLE, 1];

  constructor(view: View, tools: Tools, page: Page) {
    this.view = view;
    this.page = page;
    this.side = new Side(view.assets, view.scene.calm);
    this.night = new Night(view, tools);
  }

  /** One more frame. False when it is over, and what is on the screen is the menu. */
  frame(dt: number): boolean {
    // It does not start before it can be seen.
    if (this.isFirst && this.view.isHidden) {
      this.view.render(dt, null);
      return true;
    }
    this.isFirst = false;
    if (this.view.scene.calm) return this.hold(dt);
    this.time += dt;
    const { time, view, page } = this,
      shot = shotAt(time);
    if (shot !== this.shot) this.turnTo(shot);
    for (; this.next < CUES.length && CUES[this.next][0] <= time; this.next++) {
      play(CUES[this.next][1]);
      if (shot === 'beats') view.scene.fx.jolt(BEATS);
    }
    page.cover(this.dark(time));
    page.shine((time - CUTS.dawn) / SWEEPS, 1 - ease(time, CUTS.dawn + SWEEPS * 0.8, CUTS.dawn + SWEEPS * 2));
    page.frame(Math.min(ease(time, 0, OPENS), 1 - ease(time, CUTS.ends - OPENS, CUTS.ends)));
    return this.show(shot, dt);
  }

  /** Each of the moments that tell it, without anything that moves, for as long as it takes to read. */
  private hold(dt: number): boolean {
    this.held += dt;
    const still = stillAt(this.held);
    this.page.cover(betweenStills(this.held));
    if (still === STILLS.length) return false;
    if (still !== this.next - 1) {
      const [time, , sound] = STILLS[still],
        shot = shotAt(time);
      this.next = still + 1;
      this.time = time;
      if (shot !== this.shot) this.turnTo(shot);
      if (above(shot))
        this.night.run(shot === 'feed' || shot === 'night' ? time - CUTS.feed - this.night.seconds : 0.5);
      if (sound) play(sound);
    }
    return this.show(this.shot, 0);
  }

  private show(shot: Shot, dt: number): boolean {
    const { time, view } = this;
    this.page.say(wordsAt(time));
    if (time >= CUTS.ends) return false;
    if (above(shot)) {
      this.lookAt(shot, time);
      if (shot === 'dawn') this.dawn(time, dt);
      else this.night.frame(dt);
    } else {
      this.side.draw(shot, time, innerWidth, innerHeight);
      view.renderFilm();
    }
    return true;
  }

  /** The night goes on until the sun gets to it. */
  private dawn(time: number, dt: number): void {
    const { view, night } = this,
      front = (time - CUTS.dawn) / SWEEPS;
    if (front < 1 && !view.scene.calm) {
      const { look } = view;
      night.sun = look!.x + ((0.5 - front) * innerWidth) / look!.scale;
      night.frame(dt);
      return;
    }
    if (!this.isStruck) night.strike();
    this.isStruck = view.look!.home = true;
    view.render(dt, null);
  }

  private turnTo(shot: Shot): void {
    const { view, night } = this;
    if (shot === 'feed') night.comeEvening();
    view.show(above(shot) ? null : this.side.root);
    // What is heard on the shell is not heard beside it.
    if (!above(shot)) surround(null);
    this.shot = shot;
  }

  /** Over the shell, and at the end up to where the menu looks from. */
  private lookAt(shot: Above, time: number): void {
    const far = menuScale(innerWidth, innerHeight),
      look = (this.view.look ??= { x: 0, y: 0, scale: far, still: true, dark: 0 });
    look.still = shot === 'farm' || shot === 'beats';
    look.dark = hourAt(time);
    let k = through(shot, time),
      from: Close,
      to: Close;
    if (shot === 'dawn') {
      [, from] = WAYS.night;
      to = this.home;
      this.home[0] = menuCenter(innerWidth / far);
      k = this.view.scene.calm ? 1 : ease(time, CUTS.dawn + 0.3, CUTS.ends);
    } else if (shot === 'night' && time < CUTS.night + PANS) {
      [, from] = WAYS.feed;
      [to] = WAYS.night;
      k = ease(time, CUTS.night, CUTS.night + PANS);
    } else {
      [from, to] = WAYS[shot];
      if (shot === 'night') k = (time - CUTS.night - PANS) / (CUTS.dawn - CUTS.night - PANS);
    }
    look.x = mix(from[0], to[0], k);
    look.y = mix(from[1], to[1], k);
    look.scale = far * from[2] * (to[2] / from[2]) ** k;
  }

  /** As an eye that shuts between two places. */
  private dark(time: number): number {
    let most = 0;
    for (const cut of SHUTS) most = Math.max(most, 1 - Math.abs(time - cut) / 0.22);
    return Math.max(0, Math.min(1, most * 1.25));
  }

  /** What it had taken goes back, and the world is seen again. */
  close(): void {
    const { view } = this;
    view.show(null);
    view.look = null;
    if (!this.isStruck) this.night.strike();
    this.side.destroy();
  }
}
