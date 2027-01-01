import { Container, type Sprite, type Texture } from 'pixi.js';
import { TICK_RATE } from '@ce/shared';
import type { Assets, ClipName, Frame } from '../art/atlas.ts';
import { SIDE, backAt } from '../art/entrance/profile.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import { createStance } from '../render/clips.ts';
import { Figure } from '../render/figure.ts';
import { Country, DEEP, GROUND, MORNING, landOf, type Land } from './country.ts';
import { chance, clamp, ease, mix } from './curves.ts';
import { Kit } from './kit.ts';
import { Loose } from './loose.ts';
import { EYE, LEGS, LIES, NECK, PACE, SPEED, STANDS, TAKES, TREADS, fallsAt, lift, trembles } from './poise.ts';
import { CUTS, MOMENTS, through, type Shot } from './script.ts';

// The beast seen from beside it, and whoever looks at it.

/** Of the slices that it is cut in, so that it can lean without its pixels turning. */
const SLICE = 22,
  /** Of the grass that falls. */
  THIN = 11;
/** A slice of a drawing, held where the whole of it was. */
interface Slice {
  s: Sprite;
  /** Its middle. */
  x: number;
}

/** What the bar with the words takes of the screen: see stage.css. The still pictures have none. */
const BAR = 0.12;

/** Where the foot is in each frame of its walk: see art/drawings/limb.ts. */
const FEET = [31, 10, -10, -31];

/** What grows on its crest, and who takes care of it. */
const CROPS: readonly (readonly [x: number, clip: ClipName])[] = [
  [-176, 'corn.tall'],
  [-150, 'corn.ripe'],
  [-124, 'corn.ripe'],
  [-84, 'pumpkin.ripe'],
  [-58, 'pumpkin.sprout'],
  [62, 'chili.tall'],
  [86, 'chili.ripe'],
  [132, 'corn.tall'],
  [158, 'corn.sprout'],
];
const LANTERNS = [-104, 40, 110, 186];
const PEOPLE = [
  { x: -136, color: 0xf2a33c },
  { x: -30, color: 0x5fa9d3 },
  { x: 74, color: 0xe893ad },
] as const;

/** What the camera looks at, and how many pixels of the screen each unit takes on one of 1280 by 720. */
export interface Look {
  x: number;
  y: number;
  close: number;
}

export class Side {
  readonly root = new Container();
  readonly look: Look = { x: 0, y: 0, close: 1 };
  private readonly body = new Container();
  private readonly crest = new Container();
  private readonly legs: Sprite[];
  private readonly slices: Slice[] = [];
  private readonly head: Figure;
  private readonly slopes: Slice[] = [];
  private readonly mounds: Slice[] = [];
  /** In front of each slice of the slope, what is seen once it has gone. */
  private readonly tufts: Slice[] = [];
  private readonly berm = new Container();
  private readonly people: Figure[];
  private readonly growing: { s: Sprite; clip: ClipName; x: number }[] = [];
  private readonly stance = createStance();
  private readonly window = { left: 0, right: 0, top: 0, bottom: 0 };
  private readonly kit: Kit;
  private readonly country: Country;
  private readonly loose: Loose;
  private readonly calm: boolean;
  /** How high each end of the shell is now. */
  private rear = LIES;
  private front = LIES;

  constructor(assets: Assets, calm: boolean) {
    const { root, body } = this,
      kit = (this.kit = new Kit(assets)),
      px = assets.sprite('px');
    this.calm = calm;
    const behind = new Container(),
      before = new Container();
    root.addChild(behind);
    this.country = new Country(kit, behind, before);
    root.addChild(body);
    const none = { shadows: body, crowd: null as never };
    const farther = kit.many(2, body);
    for (const part of ['belly', 'roots'] as const) this.cutUp(`colossus.${part}`, body, this.slices);
    this.head = new Figure(none, px, body);
    this.legs = [...farther, ...kit.many(2, body)];
    // What is on its crest goes behind the edge of its back, or it would seem to float.
    body.addChild(this.crest);
    this.cutUp('colossus.shell', body, this.slices);
    for (const [x, clip] of CROPS) this.growing.push({ s: kit.sprite(this.crest), clip, x });
    for (const x of LANTERNS) this.growing.push({ s: kit.sprite(this.crest), clip: 'land.lit', x });
    this.growing.push({ s: kit.sprite(this.crest), clip: 'heart.beat', x: 0 });
    this.people = PEOPLE.map(() => new Figure({ shadows: this.crest, crowd: null as never }, px, this.crest));
    this.cutUp('colossus.slope', body, this.slopes, LIES);
    this.cutUp('colossus.mound', body, this.mounds, NECK.asleep - NECK.y + LIES);
    root.addChild(before);
    const row = kit.frame('blades.row');
    if (row) for (const { x } of this.slopes) this.tufts.push({ s: kit.sprite(root, this.tuft(row, x)), x });
    root.addChild(this.berm);
    this.loose = new Loose(kit, root);
    root.addChild(this.country.wipe);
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

  /** All that is seen at that moment, on a screen of that size. */
  draw(shot: Shot, time: number, width: number, height: number): void {
    const { root, look } = this;
    this.aim(shot, time);
    const scale = look.close * Math.min(width / 1280, height / 720),
      w = width / scale,
      h = height / scale;
    // On a tall screen there would be more ground than there is: it looks further up, at the sky.
    look.y = Math.min(look.y, DEEP * 2 - h * (0.5 - (this.calm ? 0 : BAR)));
    const shake = this.calm ? 0 : trembles(time);
    root.scale.set(scale);
    root.position.set(
      Math.round(width / 2 - (look.x + Math.sin(time * 71) * shake) * scale),
      Math.round(height / 2 - (look.y + Math.sin(time * 93 + 1) * shake) * scale),
    );
    const land = landOf(shot),
      walks = land !== MORNING,
      gone = walks ? (time - CUTS.forest) * SPEED + 40 : 0;
    const { window } = this;
    window.left = look.x - w / 2;
    window.right = look.x + w / 2;
    window.top = look.y - h / 2;
    window.bottom = look.y + h / 2;
    this.country.draw(land, time, gone, window);
    this.body.tint = land.light;
    this.drawBeast(time, walks, land);
    this.loose.drawBirds(shot, time);
    this.country.cover(time, window);
  }

  private lookAt(x: number, y: number, close: number): void {
    const { look } = this;
    look.x = x;
    look.y = y;
    look.close = close;
  }
  private aim(shot: Shot, time: number): void {
    const k = through(shot, time),
      soft = k * k * (3 - 2 * k);
    const eye = NECK.x + EYE.x;
    if (shot === 'eye') this.lookAt(mix(eye - 10, eye - 4, k), mix(-40, -34, k), mix(4.6, 5.2, k));
    else if (shot === 'leg') this.lookAt(mix(230, 236, k), mix(-62, -78, soft), mix(3, 2.7, k));
    else if (shot === 'rises') {
      const far = ease(time, CUTS.rises, MOMENTS.stands + 0.3);
      this.lookAt(mix(150, 48, far), mix(-96, -122, far), mix(2.3, 1.36, far));
    } else if (shot === 'forest') this.lookAt(mix(212, 190, k), -112, 1.24);
    else if (shot === 'fire') this.lookAt(mix(430, 400, k), -98, mix(1.52, 1.46, k));
    else if (shot === 'ice') this.lookAt(mix(-150, -120, k), -116, mix(1.3, 1.2, k));
    else this.lookAt(mix(-10, 26, k), -96, mix(1.5, 1.62, k));
  }

  private heightAt(x: number): number {
    return mix(this.rear, this.front, clamp((x + SIDE.rx) / (SIDE.rx * 2)));
  }

  private drawBeast(time: number, walks: boolean, land: Land): void {
    const { breaksOut } = MOMENTS,
      { kit, loose } = this;
    loose.begin();
    const ticks = Math.max(0, time - CUTS.forest) * TICK_RATE * PACE,
      cycle = lengthOf(kit.assets.clip('limb.walk').timeline);
    const step = (ticks / cycle) * Math.PI * 4;
    this.rear = walks ? STANDS + Math.sin(step) * 3 : lift(false, time);
    this.front = walks ? STANDS + Math.sin(step + 1.4) * 3 : lift(true, time);
    for (let i = 0; i < this.slices.length; i++) {
      const { s, x } = this.slices[i];
      s.y = -Math.round(this.heightAt(x));
    }
    for (let i = 0; i < LEGS.length; i++) {
      const { x, late, far } = LEGS[i],
        s = this.legs[i];
      const sunk = STANDS - this.heightAt(x);
      if (walks) {
        const at = (ticks + late * cycle) % cycle,
          frame = kit.frame('limb.walk', at);
        kit.wear(s, frame);
        const drawn = at < TREADS ? FEET[Math.floor(at / 14)] : 0,
          wanted = at < TREADS ? TAKES / 2 - (at / TREADS) * TAKES : 0;
        s.position.set(Math.round(x + wanted - drawn), far ? -7 : 0);
        if (at < 26) loose.puff(x + wanted, far ? -6 : 2, at / 1.2, land.dust);
      } else if (i === 3 && time >= breaksOut) {
        kit.wear(s, kit.frame('limb.out', (time - breaksOut) * TICK_RATE));
        s.position.set(x, Math.round(Math.max(0, sunk)));
      } else {
        kit.wear(s, kit.frame('limb.walk', 14));
        s.position.set(x, Math.round(Math.max(0, sunk)) + (far ? -7 : 0));
      }
      // Under the shell there is little light, and less on the far side.
      s.tint = far ? 0x8f93b4 : 0xffffff;
    }
    this.drawHead(time, walks, step);
    this.drawCrest(time);
    if (walks) {
      this.berm.visible = false;
      for (const { s } of this.slopes) s.visible = false;
      for (const { s } of this.tufts) s.visible = false;
      for (const { s } of this.mounds) s.visible = false;
      loose.rest();
      return;
    }
    this.berm.visible = true;
    // The grass that hid it comes off from its head backwards, faster and faster.
    for (const { s, x } of this.slopes) {
      const falls = fallsAt(x),
        since = Math.max(0, time - falls);
      s.visible = since < 1.6;
      s.y = -LIES + Math.round(330 * since * since);
    }
    for (const { s, x } of this.tufts) {
      s.visible = time > fallsAt(x);
      s.position.set(Math.round(x - THIN / 2), 1 - s.height);
    }
    for (const { s, x } of this.mounds) {
      const since = Math.max(0, time - (MOMENTS.heaves + 0.1 + chance(Math.round(x / 40), 3) * 0.2));
      s.visible = since < 1.4;
      s.position.set(NECK.x + 8, -LIES - NECK.asleep + NECK.y + Math.round(230 * since * since));
    }
    loose.throwEarth(time);
    loose.raise(time, land.dust);
  }

  private drawHead(time: number, walks: boolean, step: number): void {
    const { opens, stands, calls } = MOMENTS,
      { stance } = this,
      { assets } = this.kit;
    let clip: ClipName = 'beast.doze',
      ticks = 0;
    if (walks) {
      const art = assets.clip('beast.walk');
      clip = 'beast.walk';
      ticks = ((step / (Math.PI * 4)) % 1) * lengthOf(art.timeline);
    } else if (time >= calls && time < calls + lengthOf(assets.clip('beast.go').timeline) / TICK_RATE) {
      clip = 'beast.go';
      ticks = (time - calls) * TICK_RATE;
    } else if (time >= opens) {
      clip = time < stands - 1 ? 'beast.brace' : 'beast.rest';
      ticks = (time - opens) * TICK_RATE;
    }
    const lies = NECK.asleep * (1 - ease(this.front, LIES + 20, STANDS));
    const { timeline } = assets.clip(clip);
    this.head.draw(assets.clip(clip), frameAt(timeline, ticks), NECK.x, Math.round(NECK.y - this.front - lies), stance);
  }

  /** Where something that is on its back at that point treads. */
  private top(x: number): number {
    return Math.round(3 - this.heightAt(x) - backAt(x));
  }
  private drawCrest(time: number): void {
    const { kit, stance } = this,
      { assets } = kit;
    for (const { s, clip, x } of this.growing) {
      const art = assets.clip(clip);
      kit.wear(s, kit.at(art, (time * TICK_RATE + x) % Math.max(1, lengthOf(art.timeline))));
      s.position.set(x, this.top(x));
    }
    const { heaves, stands, calls } = MOMENTS;
    const scared = time > heaves && time < stands + 0.5;
    for (let i = 0; i < PEOPLE.length; i++) {
      const { x, color } = PEOPLE[i];
      const clip: ClipName = scared
        ? 'farmhand.holds'
        : time > calls + 0.8 && time < CUTS.forest
          ? 'player.cheer'
          : i === 1
            ? 'player.restFront'
            : 'player.rest';
      const art = assets.clip(clip);
      stance.color = color;
      stance.flip = i === 2 ? -1 : 1;
      this.people[i].draw(art, frameAt(art.timeline, time * TICK_RATE + i * 9), x, this.top(x) - 1, stance);
    }
    stance.flip = 1;
  }
}
