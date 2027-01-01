import type { Sprite } from 'pixi.js';
import { NO_OWNER, PLOTS, Stage } from '@ce/shared';
import { hasHead } from './alerts.ts';
import { hasSomeone, touches, type Area, type Scenery, type Sight } from './sight.ts';

// How much each thing takes around its place, in units, as in sight.ts.
const BED = { half: 13, up: 10, down: 10 };
const PLANT_UP = 30;
/** With the dial that says when it wakes up. */
const WAKING_UP = 66;
const LOOT = { half: 17, up: 24, down: 12 };
/** Of an enemy. Those of the team are no danger, so nobody has to see them coming. */
const SHOT = 6;

/** Whether something there cannot wait: somebody, a blow that comes or a plant that is about to wake up. */
export function isUrgent(a: Area, scenery: Scenery): boolean {
  if (hasSomeone(a, scenery)) return true;
  const { plots, shots } = scenery.b;
  for (let i = 0; i < plots.length; i++)
    if (plots[i].stage === Stage.Restless && touches(a, PLOTS[i].x, PLOTS[i].y, BED.half, WAKING_UP, BED.down))
      return true;
  for (const s of shots.values()) if (s.owner === NO_OWNER && touches(a, s.x, s.y, SHOT, SHOT, SHOT)) return true;
  return false;
}

/** Whether there is something to play with in that part of the world. */
export function isBusy(a: Area, scenery: Scenery): boolean {
  if (isUrgent(a, scenery)) return true;
  const { b } = scenery;
  for (let i = 0; i < b.plots.length; i++) {
    const up = b.plots[i].stage === Stage.Empty ? BED.up : PLANT_UP;
    if (touches(a, PLOTS[i].x, PLOTS[i].y, BED.half, up, BED.down)) return true;
  }
  for (const k of b.pickups.values()) if (touches(a, k.x, k.y, LOOT.half, LOOT.up, LOOT.down)) return true;
  return false;
}

type Picture = Pick<Sprite, 'x' | 'y' | 'width' | 'height' | 'visible'> & { anchor: { x: number; y: number } };

/** The first panels are those of the upper corners, which are always there. */
const CORNERS = 2;

interface Panel {
  el: HTMLElement;
  box: Pick<DOMRect, keyof Area>;
  seen: boolean;
  hides: typeof isBusy;
  /** Whether somebody, or what comes, is there too. Null: it does not matter. */
  over: boolean | null;
}

/** Marks the parts of the interface that have something to play with behind: style.css lets it be seen through them. */
export class Veil {
  /** Something on them has changed, and with it perhaps their size. */
  stale = true;
  private latest: Scenery['b'] | null = null;
  private width = 0;
  private height = 0;
  private readonly area: Area = { left: 0, top: 0, right: 0, bottom: 0 };
  private readonly panels: Panel[];

  /**
   * `brief`: those that go away soon. Behind them, only what is urgent is seen. `bane`: the life of a boss, which is always
   * looked at, so behind it only its head and whoever plays. `read`: of the first ones, those with so much to read that
   * they are seen through as the rest only over what is urgent.
   */
  constructor(
    els: readonly HTMLElement[],
    brief: readonly HTMLElement[] = [],
    bane: readonly HTMLElement[] = [],
    read: readonly HTMLElement[] = [],
  ) {
    const over = (some: readonly HTMLElement[], hides: typeof isBusy): Panel[] =>
      some.map((el) => ({
        el,
        box: { left: 0, top: 0, right: 0, bottom: 0 },
        seen: false,
        hides,
        over: read.includes(el) ? false : null,
      }));
    this.panels = [...over(els, isBusy), ...over(brief, isUrgent), ...over(bane, hasHead)];
  }

  /** Once for each piece of news from the game: nothing goes far in less, and looking in every frame leaves garbage. */
  update(scenery: Scenery, { x, y, scale }: Sight): void {
    if (scenery.b === this.latest) return;
    this.latest = scenery.b;
    this.measure();
    const { area } = this;
    for (const panel of this.panels) {
      const { left, top, right, bottom } = panel.box;
      area.left = x + left / scale;
      area.top = y + top / scale;
      area.right = x + right / scale;
      area.bottom = y + bottom / scale;
      // What is empty is not on the screen.
      const seen = right > left && panel.hides(area, scenery);
      if (panel.over !== null) {
        const isOver = seen && isUrgent(area, scenery);
        if (isOver !== panel.over) panel.el.classList.toggle('peopled', (panel.over = isOver));
      }
      if (seen === panel.seen) continue;
      panel.seen = seen;
      panel.el.classList.toggle('veiled', seen);
    }
  }

  /** All of them together, so that none of the panels of the upper corners covers any. They are of the world. */
  below(pictures: readonly Picture[], { x, y, scale }: Sight): void {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const one of pictures) {
      if (!one.visible) continue;
      const { anchor, width, height } = one,
        l = one.x - anchor.x * width,
        t = one.y - anchor.y * height;
      left = Math.min(left, l);
      top = Math.min(top, t);
      right = Math.max(right, l + width);
      bottom = Math.max(bottom, t + height);
    }
    for (let i = 0; i < CORNERS; i++) {
      const { box } = this.panels[i],
        low = y + box.bottom / scale;
      if (right <= x + box.left / scale || left >= x + box.right / scale || top >= low || bottom <= y) continue;
      for (const one of pictures) one.y += Math.ceil(low - top);
      return;
    }
  }

  /** Asking the browser is slow, so only when it may answer something else. */
  private measure(): void {
    if (!this.stale && this.width === innerWidth && this.height === innerHeight) return;
    this.stale = false;
    this.width = innerWidth;
    this.height = innerHeight;
    for (const panel of this.panels) panel.box = panel.el.getBoundingClientRect();
  }
}
