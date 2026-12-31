import { Container, type Sprite } from 'pixi.js';
import { TICK_RATE } from '@ce/shared';
import { frameAt, lengthOf } from '../art/timeline.ts';
import { BIOME_CARDS } from '../entities/biomes/index.ts';
import type { Crossing } from './crossing.ts';
import { addSprite, crisp, show, type Scene } from './layers.ts';
import type { FrameData } from './moment.ts';
import { FAR } from './props.ts';
import type { Place } from './terrain.ts';

/** Those of the beast that are on the screen at once, and those of all the players that last. */
const PRINTS = 14,
  TRACKS = 90;
/** The feet of a player, from their middle, and how far apart they are. */
const FEET = 9,
  APART = 2.5;
/** Of a step of a player. */
const STEP = 8;
/** Seconds that a track takes to be filled. */
const FADES = 5;
/** Seconds between one breath and the next, what one lasts and between one part of it and the next. */
const BREATH = { every: 2.6, lasts: 0.25, part: 0.066 } as const;

/** Something that somebody left there. */
interface Mark {
  s: Sprite;
  x: number;
  y: number;
  since: number;
  place: Place;
}
interface Walker {
  x: number;
  y: number;
  left: boolean;
  breathedAt: number;
}

const cardAt = (place: Place) => (place === null ? undefined : BIOME_CARDS[place]);
function marks(count: number, layer: Container, { assets }: Scene): Mark[] {
  return Array.from({ length: count }, () => {
    const s = crisp(addSprite(layer, assets.sprite('px')));
    s.visible = false;
    return { s, x: 0, y: 0, since: 0, place: null };
  });
}

/** What the beast and the players leave behind when they step, and what each step raises. */
export class Prints {
  private readonly prints: Mark[];
  private readonly tracks: Mark[];
  /** Those of the beast stay in their place of the land, and only this moves. */
  private readonly land = new Container();
  private printed = 0;
  private tracked = 0;
  private readonly walkers = new Map<number, Walker>();
  private readonly scene: Scene;

  /** Those of the beast go to `floor`, and those of the players, to `shell`. */
  constructor(scene: Scene, floor: Container, shell: Container) {
    this.scene = scene;
    floor.addChild(this.land);
    this.prints = marks(PRINTS, this.land, scene);
    this.tracks = marks(TRACKS, shell, scene);
  }

  /** A foot of the beast has landed there. */
  stamp(x: number, y: number, crossing: Crossing, scroll: number): void {
    // The border is ragged: near it, the land is already that of the next one.
    this.leave(this.prints[this.printed++ % PRINTS], x + scroll, y, crossing.at(x + 40));
  }

  private leave(mark: Mark, x: number, y: number, place: Place): void {
    mark.s.position.set(x, y);
    Object.assign(mark, { x, y, since: this.scene.time, place });
  }

  /** `scroll`: of all the land that has gone by. */
  draw(f: FrameData | null, scroll: number, crossing: Crossing): void {
    this.drawPrints(scroll);
    if (!f) return;
    for (const p of f.b.players) {
      const mine = p.id === f.me;
      const x = mine ? f.x : p.x,
        y = mine ? f.y : p.y;
      const card = cardAt(crossing.at(x));
      let walker = this.walkers.get(p.id);
      if (!walker) this.walkers.set(p.id, (walker = { x, y, left: false, breathedAt: 0 }));
      this.walk(walker, x, y, crossing);
      const { time, fx } = this.scene;
      if (!card?.exhale || p.downed || (time + p.id * 0.7) % BREATH.every > BREATH.lasts) continue;
      if (time - walker.breathedAt < BREATH.part) continue;
      walker.breathedAt = time;
      card.exhale(fx, x, y, Math.cos(mine ? f.aim : p.aim) < 0 ? -1 : 1);
    }
    this.drawTracks(crossing);
  }

  private walk(walker: Walker, x: number, y: number, crossing: Crossing): void {
    const dx = x - walker.x,
      dy = y - walker.y,
      far = Math.hypot(dx, dy);
    if (far < STEP) return;
    Object.assign(walker, { x, y, left: !walker.left });
    const place = crossing.at(x),
      card = cardAt(place);
    if (!card) return;
    card.step?.(this.scene.fx, x, y + FEET, walker.left);
    if (!card.track?.on(x, y + FEET)) return;
    const side = walker.left ? APART : -APART;
    const mark = this.tracks[this.tracked++ % TRACKS];
    this.leave(mark, Math.round(x - (dy / far) * side), Math.round(y + FEET + (dx / far) * side), place);
  }

  private drawPrints(scroll: number): void {
    const { assets, lights, time } = this.scene;
    this.land.x = -scroll;
    for (let i = 0; i < PRINTS; i++) {
      const mark = this.prints[i],
        card = cardAt(mark.place);
      if (!card) continue;
      const x = mark.x - scroll;
      if (x < -FAR.x) {
        mark.place = null;
        mark.s.visible = false;
        continue;
      }
      const { clip, light } = card.print,
        age = (time - mark.since) * TICK_RATE;
      const { layers, timeline } = assets.clip(clip),
        lasts = lengthOf(timeline);
      // The last frame stays.
      show(mark.s, layers.body?.[frameAt(timeline, Math.min(age, lasts - 1))]);
      if (light && age < lasts) lights.add(x, mark.y, light, 1, 1 - age / lasts);
    }
  }

  private drawTracks(crossing: Crossing): void {
    const { assets, time } = this.scene;
    // After the last one, nobody has left any.
    const count = Math.min(this.tracked, TRACKS);
    for (let i = 0; i < count; i++) {
      const mark = this.tracks[i];
      if (mark.place === null) continue;
      const track = cardAt(mark.place)?.track;
      if (!track) continue;
      const left = track.seconds - (time - mark.since);
      if (left <= 0 || crossing.at(mark.x) !== mark.place) {
        mark.place = null;
        mark.s.visible = false;
        continue;
      }
      show(mark.s, assets.clip(track.clip).layers.body?.[0]);
      mark.s.alpha = Math.min(1, left / FADES);
    }
  }
}
