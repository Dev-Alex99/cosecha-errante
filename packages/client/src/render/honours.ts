import { BUILDINGS, FOUNTAIN, Leg, TICK_RATE, hatsOf, type FeatId, type PlayerView, type Village } from '@ce/shared';
import { HATS } from '../entities/worn.ts';
import { portrait } from '../growth/portrait.ts';
import { play as sound } from '../sound/audio.ts';
import { createStance, playOnce, pose, type Stance } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';
import type { FrameData } from './moment.ts';
import { FEET } from './players.ts';

// What the group has done grows at the village: beside them a plant comes up, its bud swells, and out of its flower a hat
// leaps to the head of each one. Nothing stops meanwhile, and nobody has to do anything.

/** What is heard of it, in the order in which it is. */
export const HONOUR_SOUNDS = {
  sprouts: 'hatSprouts',
  swells: 'hatSwells',
  opens: 'hatOpens',
  lands: 'hatLands',
} as const;
/** Seconds of peace before it: after the beast lies down, and after what was handed over, which raises a building. */
const PEACE = 3.5;
/** Ticks of its clip: see `MOMENTS` (drawings/honour.ts). */
const SWELLS = 17,
  OPENS = 45,
  LEAPS = 49,
  ENDS = 119;
/** From one head to the next, and what each hat flies for. */
const NEXT = 6,
  FLIES = 17;
/** Where the flower is from the foot of the plant, and how high a hat leaps over the way to its head. */
const FLOWER = { x: 12, up: 34 } as const,
  HIGH = 30;
/** From the feet of whoever wears a hat to the hat. */
const HEAD = 24;
/** From the one who is closest to the others to the plant. */
const ASIDE = 30;
/** Where nothing can be seen growing. */
const TAKEN: readonly { x: number; y: number }[] = [
  { x: (FOUNTAIN.left + FOUNTAIN.right) / 2, y: (FOUNTAIN.top + FOUNTAIN.bottom) / 2 },
  ...Object.values(BUILDINGS).map(({ at }) => ({ x: at.x, y: at.y - 30 })),
];
/** How far it is from the closest of those. */
const roomAt = (x: number, y: number): number => Math.min(...TAKEN.map((one) => Math.hypot(one.x - x, one.y - y)));

/** Those of the village now that it did not have before. What was there when this page opened is no news. */
export function newHats(before: Village | null, now: Village): readonly FeatId[] {
  if (!before) return [];
  const known = hatsOf(before);
  return hatsOf(now).filter((hat) => !known.includes(hat));
}

const sideOf = (i: number): 1 | -1 => (i % 2 ? -1 : 1);
const tintOf = (hat: FeatId): number => Number.parseInt(HATS[hat].tones[3].slice(1), 16);

/** One that nobody has seen bloom at a village, for the tree of the ending. */
export interface Bloom {
  name: string;
  tones: readonly string[];
  hat: HTMLCanvasElement;
}

/** What is done with it outside. */
interface Tells {
  /** The first `count` players have those on, one each in turn. Null: each one has their own again. */
  crown: (hats: readonly FeatId[] | null, count: number) => void;
  /** False while there is something else to read. */
  say: (text: string) => boolean;
}

/** It comes in its own part of the code. */
export class Honours {
  private readonly scene: Scene;
  private readonly tells: Tells;
  private village: Village | null = null;
  private waiting: readonly FeatId[] = [];
  /** Those that bloom now, or that are worn until the beast leaves. */
  private hats: readonly FeatId[] = [];
  private rested = 0;
  /** Ticks since the plant started, or null. */
  private age: number | null = null;
  private landed = 0;
  private isSaid = false;
  private x = 0;
  private y = 0;
  private last = 0;
  private readonly plants: Figure[] = [];
  private readonly flying: Figure[] = [];
  private readonly stance: Stance = createStance();
  private readonly leap: Stance = Object.assign(createStance(), { view: 'front' });

  constructor(scene: Scene, tells: Tells) {
    this.scene = scene;
    this.tells = tells;
  }

  draw(f: FrameData): void {
    // In the garden of the menu nobody plays, and the village is nobody's: what the group has is no news after it.
    if (f.me < 0) return;
    const { b, village } = f,
      { time } = this.scene,
      dt = Math.min(0.1, time - this.last);
    this.last = time;
    if (village !== this.village) {
      const more = newHats(this.village, village);
      this.village = village;
      if (more.length > 0) {
        this.waiting = [...this.waiting, ...more];
        this.rested = 0;
      }
    }
    if (b.leg !== Leg.Village) return this.leave();
    this.rested += dt;
    if (this.age === null && this.waiting.length > 0 && this.rested > PEACE) this.start(f);
    if (this.age === null) return;
    const before = this.age;
    this.age += dt * TICK_RATE;
    this.grow(before, this.age);
    this.give(f, this.age);
    if (!this.isSaid && this.age > OPENS)
      this.isSaid = this.tells.say(this.hats.map((hat) => HATS[hat].name).join(' y '));
    if (this.age > ENDS) this.age = null;
  }

  /** Those that the beast never lay down for. Whoever asks tells them, and nobody else will. */
  take(village: Village): Bloom[] {
    const all = [...this.waiting, ...newHats(this.village, village)];
    this.waiting = [];
    this.village = village;
    return all.map((hat) => {
      const { name, tones, clip } = HATS[hat];
      return { name, tones, hat: portrait(this.scene.assets, clip.front ?? clip.clip, 0, '#ffffff') };
    });
  }

  /** The beast goes on: each one wears what they had chosen. */
  private leave(): void {
    if (this.rested === 0) return;
    this.rested = 0;
    this.age = null;
    this.hats = [];
    this.landed = 0;
    for (const one of [...this.plants, ...this.flying]) one.hide();
    this.crown();
  }
  /** Who has which of them on. Told again to whoever draws what is worn, which may come after the hats have landed. */
  crown(): void {
    this.tells.crown(this.landed > 0 ? this.hats : null, this.landed);
  }

  private start(f: FrameData): void {
    const here = f.b.players.filter(({ absent }) => !absent);
    if (here.length === 0) return;
    const middle = (axis: 'x' | 'y'): number => here.reduce((sum, p) => sum + p[axis], 0) / here.length;
    const [mx, my] = [middle('x'), middle('y')];
    // Where somebody is there is ground, and among all of them there may be none.
    const by = here.reduce((a, p) => (Math.hypot(p.x - mx, p.y - my) < Math.hypot(a.x - mx, a.y - my) ? p : a));
    this.y = by.y + FEET;
    this.x = by.x + (roomAt(by.x - ASIDE, this.y) > roomAt(by.x + ASIDE, this.y) ? -ASIDE : ASIDE);
    this.hats = this.waiting;
    this.waiting = [];
    this.age = 0;
    this.landed = 0;
    this.isSaid = false;
    sound(HONOUR_SOUNDS.sprouts, { x: this.x, y: this.y });
  }

  /** Two of them are one plant with two flowers, and more, a bush. */
  private footOf(i: number): number {
    return this.x + sideOf(i) * 9 * (i >> 1);
  }
  private grow(before: number, now: number): void {
    const { scene, stance, hats, plants, x, y } = this,
      art = scene.assets.clip('honour.grows');
    for (let i = 0; i < hats.length; i++) {
      const plant = (plants[i] ??= new Figure(scene.layers, scene.assets.sprite('px')));
      stance.flip = sideOf(i);
      stance.color = tintOf(hats[i]);
      playOnce(plant, art, now, this.footOf(i), y, stance);
      plant.depth = y - i * 0.01;
    }
    if (before < SWELLS && now >= SWELLS) sound(HONOUR_SOUNDS.swells, { x, y });
    if (before < OPENS && now >= OPENS) sound(HONOUR_SOUNDS.opens, { x, y });
  }

  private give({ b, me, x, y }: FrameData, now: number): void {
    const { scene, leap, hats, flying } = this;
    let landed = 0;
    for (let i = 0; i < b.players.length; i++) {
      const p: PlayerView = b.players[i],
        part = (now - LEAPS - i * NEXT) / FLIES,
        hat = hats[i % hats.length];
      const figure = (flying[i] ??= new Figure(scene.layers, scene.assets.sprite('px')));
      if (part >= 1) landed = i + 1;
      if (part <= 0 || part >= 1 || p.absent) {
        figure.hide();
        continue;
      }
      const from = i % hats.length,
        toX = p.id === me ? x : p.x,
        toY = (p.id === me ? y : p.y) + FEET;
      const fromX = this.footOf(from) + FLOWER.x * sideOf(from),
        fromY = this.y - FLOWER.up + HEAD;
      leap.time = scene.time;
      const at = fromY + (toY - fromY) * part - HIGH * 4 * part * (1 - part);
      pose(scene.assets, figure, HATS[hat].clip, Math.round(fromX + (toX - fromX) * part), Math.round(at), leap);
      figure.depth = Math.max(toY, this.y) + 1;
    }
    for (let i = this.landed; i < landed; i++) {
      const p = b.players[i];
      if (p.absent) continue;
      const [at, up] = p.id === me ? [x, y] : [p.x, p.y];
      scene.fx.puff(at, up - HEAD + FEET, tintOf(hats[i % hats.length]), 9, 40, 50);
      sound(HONOUR_SOUNDS.lands, { x: at, y: up });
    }
    if (landed === this.landed) return;
    this.landed = landed;
    this.crown();
  }
}
