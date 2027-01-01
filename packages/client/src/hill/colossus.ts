import { Container, type Sprite, type Texture } from 'pixi.js';
import { TICK_RATE, USUAL_SEEDS, type CropKind, type Seeds } from '@ce/shared';
import type { Assets, ClipName, Frame } from '../art/atlas.ts';
import { SIDE, backAt } from '../art/entrance/profile.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import { createStance } from '../render/clips.ts';
import { Figure } from '../render/figure.ts';
import { Country, DEEP, GROUND, type Land } from './country.ts';
import { clamp, ease, mix } from './curves.ts';
import { Kit } from './kit.ts';
import { LEGS, LIES, NECK, STANDS, TAKES, TREADS } from './poise.ts';
import { Puffs } from './puffs.ts';

// The beast seen from beside it, with all that it has on its back, in a land. How it is in each moment is said by each
// scene: see entrance/side.ts and epilogue/last.ts.

/** Of the slices that it is cut in, so that it can lean without its pixels turning. */
const SLICE = 22;
/** Of the grass that covers it. */
export const THIN = 11;
/** A slice of a drawing, held where the whole of it was. */
export interface Slice {
  s: Sprite;
  /** Its middle. */
  x: number;
}

/** What the bar with the words takes of the screen: see curtain.css. The still pictures have none. */
const BAR = 0.12;

/** Where the foot is in each frame of its walk: see art/drawings/limb.ts. */
const FEET = [31, 10, -10, -31];

const PLANTS = ['corn', 'chili', 'pumpkin', 'onion'] as const satisfies Record<CropKind, string>;
/** What grows on its crest: which of the three that it carries, and how grown it is. */
const CROPS: readonly (readonly [x: number, which: 0 | 1 | 2, age: 'sprout' | 'tall' | 'ripe'])[] = [
  [-176, 0, 'tall'],
  [-150, 0, 'ripe'],
  [-124, 0, 'ripe'],
  [-84, 2, 'ripe'],
  [-58, 2, 'sprout'],
  [62, 1, 'tall'],
  [86, 1, 'ripe'],
  [132, 0, 'tall'],
  [158, 0, 'sprout'],
];
/** The new plant of the first of them, for whoever has lost. */
export const sproutOf = ([first]: Seeds): ClipName => `${PLANTS[first]}.sprout`;
export const LANTERNS: readonly number[] = [-104, 40, 110, 186];

/** Who is on its back: where, and the colour of their scarf. */
export interface Person {
  x: number;
  color: number;
  flip: 1 | -1;
}

/** What the camera looks at, and how many pixels of the screen each unit takes on one of 1280 by 720. */
export interface Look {
  x: number;
  y: number;
  close: number;
}

export class Colossus {
  readonly root = new Container();
  readonly look: Look = { x: 0, y: 0, close: 1 };
  protected readonly body = new Container();
  protected readonly crest = new Container();
  private readonly legs: Sprite[];
  private readonly slices: Slice[] = [];
  private readonly head: Figure;
  /** The grass that makes a hill of it: over its shell, over its head, and what of both stays on the ground in front. */
  protected readonly slopes: Slice[] = [];
  protected readonly mounds: Slice[] = [];
  /** In front of each slice of the slope, what is seen once it has gone. */
  protected readonly tufts: Slice[] = [];
  protected readonly berm = new Container();
  /** What goes over all of it. */
  protected readonly over = new Container();
  private readonly people: readonly Person[];
  private readonly figures: Figure[];
  protected readonly growing: { s: Sprite; clip: ClipName; x: number }[] = [];
  protected readonly stance = createStance();
  protected readonly window = { left: 0, right: 0, top: 0, bottom: 0, coarse: false };
  protected readonly kit: Kit;
  protected readonly country: Country;
  protected readonly puffs: Puffs;
  protected readonly calm: boolean;
  /** How high each end of the shell is now. */
  protected rear: number = LIES;
  protected front: number = LIES;

  constructor(assets: Assets, calm: boolean, people: readonly Person[], seeds: Seeds = USUAL_SEEDS) {
    const { root, body } = this,
      kit = (this.kit = new Kit(assets)),
      px = assets.sprite('px');
    this.calm = calm;
    this.people = people;
    const behind = new Container(),
      before = new Container();
    root.addChild(behind);
    this.country = new Country(kit, behind, before);
    root.addChild(body);
    const farther = kit.many(2, body);
    for (const part of ['belly', 'roots'] as const) this.cutUp(`colossus.${part}`, body, this.slices);
    this.head = new Figure({ shadows: body, crowd: null as never }, px, body);
    this.legs = [...farther, ...kit.many(2, body)];
    // What is on its crest goes behind the edge of its back, or it would seem to float.
    body.addChild(this.crest);
    this.cutUp('colossus.shell', body, this.slices);
    for (const [x, which, age] of CROPS)
      this.growing.push({ s: kit.sprite(this.crest), clip: `${PLANTS[seeds[which]]}.${age}`, x });
    for (const x of LANTERNS) this.growing.push({ s: kit.sprite(this.crest), clip: 'land.lit', x });
    this.growing.push({ s: kit.sprite(this.crest), clip: 'heart.beat', x: 0 });
    this.figures = people.map(() => new Figure({ shadows: this.crest, crowd: null as never }, px, this.crest));
    this.cutUp('colossus.slope', body, this.slopes, LIES);
    this.cutUp('colossus.mound', body, this.mounds, NECK.asleep - NECK.y + LIES);
    root.addChild(before);
    const row = kit.frame('blades.row');
    if (row) for (const { x } of this.slopes) this.tufts.push({ s: kit.sprite(root, this.tuft(row, x)), x });
    root.addChild(this.berm);
    this.puffs = new Puffs(kit, root);
    root.addChild(this.over, this.country.wipe);
  }

  /** In slices from side to side. With `down`, what is under that line stays on the ground, in front. */
  private cutUp(name: ClipName, parent: Container, into: Slice[], down?: number): void {
    const slice = down === undefined ? SLICE : THIN;
    const frame = this.kit.frame(name);
    if (!frame) return;
    const { kit } = this,
      place = frame.texture.frame,
      left = Math.round(-frame.ax * place.width),
      top = Math.round(-frame.ay * place.height),
      tall = down === undefined ? place.height : Math.min(place.height, down - top);
    for (let x = 0; x < place.width; x += slice) {
      const width = Math.min(slice, place.width - x),
        s = kit.sprite(parent, kit.cut(frame.texture, x, 0, width, tall));
      s.anchor.set(-(left + x) / width, -top / tall);
      into.push({ s, x: left + x + width / 2 });
    }
    if (tall === place.height) return;
    const rest = place.height - tall,
      s = kit.sprite(this.berm, kit.cut(frame.texture, 0, tall, place.width, rest));
    s.anchor.set(frame.ax, -(top + tall) / rest);
    if (name === 'colossus.mound') s.position.set(NECK.x + 8, NECK.y - NECK.asleep - LIES);
    else s.y = -LIES;
  }

  /** What of a row of grass is at that point. */
  private tuft({ texture }: Frame, x: number): Texture {
    const left = ((Math.round(x) % (GROUND - THIN)) + GROUND - THIN) % (GROUND - THIN);
    return this.kit.cut(texture, left, 0, THIN, texture.frame.height);
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.kit.destroy();
  }

  protected lookAt(x: number, y: number, close: number): void {
    const { look } = this;
    look.x = x;
    look.y = y;
    look.close = close;
  }

  /** The land, seen from where `look` says on a screen of that size. `gone` and `here`: see `Country`. */
  protected stage(land: Land, time: number, shake: number, gone: number, here: number, w: number, h: number): void {
    const { root, look, window } = this,
      fits = Math.min(w / 1280, h / 720),
      scale = look.close * fits,
      wide = w / scale,
      high = h / scale;
    // On a tall screen there would be more ground than there is: it looks further up, at the sky.
    look.y = Math.min(look.y, DEEP * 2 - high * (0.5 - (this.calm ? 0 : BAR)));
    root.scale.set(scale);
    root.position.set(
      Math.round(w / 2 - (look.x + Math.sin(time * 71) * shake) * scale),
      Math.round(h / 2 - (look.y + Math.sin(time * 93 + 1) * shake) * scale),
    );
    window.left = look.x - wide / 2;
    window.right = look.x + wide / 2;
    window.top = look.y - high / 2;
    window.bottom = look.y + high / 2;
    // By the screen, and not by how close it looks, or it would change before the eyes of whoever looks.
    window.coarse = fits < 1;
    this.country.draw(land, time, gone, here, window);
    this.body.tint = land.light;
    this.berm.tint = land.shade;
  }

  protected heightAt(x: number): number {
    return mix(this.rear, this.front, clamp((x + SIDE.rx) / (SIDE.rx * 2)));
  }

  /** How high each end of its shell is. */
  protected lean(rear: number, front: number): void {
    this.rear = rear;
    this.front = front;
    for (let i = 0; i < this.slices.length; i++) {
      const { s, x } = this.slices[i];
      s.y = -Math.round(this.heightAt(x));
    }
  }

  /** `ticks`: of its walk. Null if it does not walk. */
  protected tread(ticks: number | null, dust: number): void {
    const { kit } = this,
      cycle = lengthOf(kit.assets.clip('limb.walk').timeline);
    for (let i = 0; i < LEGS.length; i++) {
      const { x, late, far } = LEGS[i],
        s = this.legs[i];
      // Under the shell there is little light, and less on the far side.
      s.tint = far ? 0x8f93b4 : 0xffffff;
      if (ticks === null) {
        kit.wear(s, kit.frame('limb.walk', 14));
        s.position.set(x, Math.round(Math.max(0, STANDS - this.heightAt(x))) + (far ? -7 : 0));
        continue;
      }
      const at = (ticks + late * cycle) % cycle;
      kit.wear(s, kit.frame('limb.walk', at));
      const drawn = at < TREADS ? FEET[Math.floor(at / 14)] : 0,
        wanted = at < TREADS ? TAKES / 2 - (at / TREADS) * TAKES : 0;
      s.position.set(Math.round(x + wanted - drawn), far ? -7 : 0);
      if (at < 26) this.puffs.raise(x + wanted, far ? -6 : 2, at / 1.2, dust);
    }
  }
  /** The last of them, which is the one that is seen best, in something else. */
  protected reach(clip: ClipName, ticks: number): void {
    const { x } = LEGS[3],
      s = this.legs[3];
    this.kit.wear(s, this.kit.frame(clip, ticks));
    s.position.set(x, Math.round(Math.max(0, STANDS - this.heightAt(x))));
  }

  /** Its head follows the front of the shell, and lies on the ground with it. */
  protected nod(clip: ClipName, ticks: number): void {
    const { assets } = this.kit,
      art = assets.clip(clip),
      lies = NECK.asleep * (1 - ease(this.front, LIES + 20, STANDS));
    this.head.draw(art, frameAt(art.timeline, ticks), NECK.x, Math.round(NECK.y - this.front - lies), this.stance);
  }

  /** Where something that is on its back at that point treads. */
  protected top(x: number): number {
    return Math.round(3 - this.heightAt(x) - backAt(x));
  }

  /** What one of those that grow there shows now, which may not be its own. */
  protected wornBy(clip: ClipName, _x: number, _time: number): ClipName {
    return clip;
  }
  /** What one of those on its back does. */
  protected doneBy(_i: number, _time: number): ClipName {
    return 'player.rest';
  }
  protected drawCrest(time: number): void {
    const { kit, stance, people } = this,
      { assets } = kit;
    for (const { s, clip, x } of this.growing) {
      const art = assets.clip(this.wornBy(clip, x, time));
      kit.wear(s, kit.at(art, (time * TICK_RATE + x) % Math.max(1, lengthOf(art.timeline))));
      s.position.set(x, this.top(x));
    }
    for (let i = 0; i < people.length; i++) {
      const { x, color, flip } = people[i],
        art = assets.clip(this.doneBy(i, time));
      stance.color = color;
      stance.flip = flip;
      this.figures[i].draw(art, frameAt(art.timeline, time * TICK_RATE + i * 9), x, this.top(x) - 1, stance);
    }
    stance.flip = 1;
  }
}
