import type { Sprite } from 'pixi.js';
import { TICK_RATE, Weeps } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { playOnce, type Stance, type View } from './clips.ts';
import { Figure } from './figure.ts';
import { addSprite, type Scene } from './layers.ts';

/** What someone who walks around needs to be drawn. */
export interface Actor {
  id: number;
  figure: Figure;
  /** What goes over any clip of the figure, once it has been needed. */
  over: Figure | null;
  /** The fire on it, once it has burnt. */
  fire: Figure | null;
  /** The thorns that it kept from its plot, if it had any. */
  collar: Figure | null;
  /** When its slow fire began to go out, in seconds. */
  fadesAt: number | null;
  /** Those that run down its face, once it has cried. */
  tears: Figure | null;
  /** How much it cries, and when it threw off the last ones, in seconds: see weeping.ts. */
  weeps: Weeps;
  shookAt: number;
  /** The seconds that its steps are behind, and until when they have been counted. */
  lag: number;
  pacedAt: number;
  bar: Sprite;
  /** Behind the bar of a boss, once it has been needed: what is missing has to be seen too. */
  frame: Sprite | null;
  ring: Sprite;
  /** Around the ring of a warning. */
  edge: Sprite;
  /** Where a warning with a safe place in the middle starts, once it has been needed. */
  hole: Sprite | null;
  seen: number;
  /** As it was drawn last. */
  kind: number;
  x: number;
  y: number;
  lift: number;
  flip: 1 | -1;
  view: View;
  moving: boolean;
  /** When it was last hurt and when it was born, in seconds. */
  hurtAt: number;
  bornAt: number;
  /** What someone goes on doing, and since when. */
  doing: string;
  doingSince: number;
}

const BAR = 16;

/** Each one keeps its own sprites for as long as it is there. */
export class Actors {
  private readonly all = new Map<number, Actor>();
  /** How many of them have been asked for in the frame `countedAt`. */
  private count = 0;
  private countedAt = -1;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  get(id: number): Actor {
    const { assets, layers, frame } = this.scene;
    let a = this.all.get(id);
    if (!a) {
      a = {
        id,
        // Its clip changes the picture.
        figure: new Figure(layers, assets.sprite('px')),
        over: null,
        fire: null,
        collar: null,
        fadesAt: null,
        tears: null,
        weeps: Weeps.No,
        shookAt: -Infinity,
        lag: 0,
        pacedAt: this.scene.time,
        frame: null,
        bar: addSprite(layers.fx, assets.sprite('px'), 0, 0.5),
        ring: addSprite(layers.marks, assets.sprite('ring')),
        edge: addSprite(layers.marks, assets.sprite('ring')),
        hole: null,
        seen: -1,
        kind: -1,
        x: 0,
        y: 0,
        lift: 0,
        flip: 1,
        view: 'side',
        moving: false,
        hurtAt: -Infinity,
        bornAt: -Infinity,
        doing: '',
        doingSince: 0,
      };
      a.ring.visible = a.edge.visible = false;
      this.all.set(id, a);
    }
    if (this.countedAt !== frame) {
      this.countedAt = frame;
      this.count = 0;
    }
    if (a.seen !== frame) this.count++;
    a.seen = frame;
    return a;
  }

  /** The nearest one of that kind, among those drawn in the last frame. */
  nearest(kind: number, x: number, y: number): Actor | undefined {
    let found: Actor | undefined,
      least = Infinity;
    for (const a of this.all.values()) {
      if (a.kind !== kind) continue;
      // Squared: Math.hypot leaves an object to collect each time.
      const dx = a.x - x,
        dy = a.y - y,
        d = dx * dx + dy * dy;
      if (d >= least) continue;
      found = a;
      least = d;
    }
    return found;
  }

  /** Takes away those who were not drawn in this frame. */
  sweep(): void {
    if (this.countedAt === this.scene.frame && this.count === this.all.size) return;
    for (const a of this.all.values()) {
      if (a.seen === this.scene.frame) continue;
      a.figure.destroy();
      a.over?.destroy();
      a.fire?.destroy();
      a.tears?.destroy();
      a.collar?.destroy();
      a.bar.destroy();
      a.frame?.destroy();
      a.ring.destroy();
      a.edge.destroy();
      a.hole?.destroy();
      this.all.delete(a.id);
    }
  }
}

/** The picture of the ring is as wide as this, and its line as thick. */
const RING = { radius: 50, line: 3 };

/** The two lines of the blow of an enemy, which everybody already knows. */
export const DANGER = { line: 0xff3030, edge: 0xffedd0 } as const;

/**
 * Where a blow will land. The red line says danger and the pale one around it is what stands out for whoever sees red as
 * dark. Nothing falls outside: the pale one ends where the blow does.
 */
export function showWarning({ ring, edge }: Actor, x: number, y: number, radius: number | undefined): void {
  ring.visible = edge.visible = radius !== undefined;
  if (radius === undefined) return;
  ring.position.set(x, y);
  edge.position.set(x, y);
  edge.scale.set(radius / RING.radius);
  ring.scale.set((radius - RING.line + 0.5) / RING.radius);
  edge.tint = DANGER.edge;
  ring.tint = DANGER.line;
}

/** Where the blow does not reach yet: whoever is inside is safe. */
export function showHole({ assets, layers }: Scene, s: Actor, x: number, y: number, radius: number | undefined): void {
  if (s.hole) s.hole.visible = radius !== undefined;
  if (radius === undefined) return;
  s.hole ??= addSprite(layers.marks, assets.sprite('ring'));
  s.hole.position.set(x, y);
  s.hole.scale.set(radius / RING.radius);
  s.hole.tint = DANGER.edge;
}

/** Someone should attend it. It beats close to its body, so that nobody takes it for the place of a blow. */
export function showAlarm({ ring }: Actor, x: number, y: number, radius: number, time: number): void {
  ring.visible = true;
  ring.position.set(x, y);
  ring.scale.set((radius + 9 + Math.sin(time * 9) * 3) / RING.radius);
  ring.tint = 0xffc040;
}

/** Over whatever it is doing, so that a blow never hides what it is about to do. */
export function showHurt({ assets, layers, time }: Scene, s: Actor, clip: ClipName | null | undefined, stance: Stance) {
  // Most of the time nobody has just been hurt: nothing to draw, not even to hide.
  if (!clip || s.hurtAt === -Infinity) return;
  s.over ??= new Figure(layers, assets.sprite('px'));
  const ticks = (time - s.hurtAt) * TICK_RATE;
  if (!playOnce(s.over, assets.clip(clip), ticks, s.x, s.y + stance.feet, stance)) s.hurtAt = -Infinity;
  s.over.depth = s.y + 0.02;
}

/** Its health, from 0 to 1. */
export function showBar({ bar }: Actor, x: number, y: number, health: number, tint: number, visible: boolean): void {
  bar.visible = visible;
  bar.position.set(x - BAR / 2, y);
  bar.scale.set((BAR * health) / 4, 0.5);
  bar.tint = tint;
}
