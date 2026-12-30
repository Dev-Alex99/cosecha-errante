import { Container, type Sprite } from 'pixi.js';
import { TICK_RATE } from '@ce/shared';
import type { Frame as Cut } from '../art/atlas.ts';
import { dice } from '../art/biomes/painting.ts';
import { SHELL_H, SHELL_W } from '../art/land.ts';
import { noise } from '../art/pixels.ts';
import { frameAt } from '../art/timeline.ts';
import type { BiomeCard, Prop } from '../entities/biomes/biome.ts';
import { BIOME_CARDS } from '../entities/biomes/index.ts';
import type { Crossing } from './crossing.ts';
import { addSprite, crisp, type Scene } from './layers.ts';
import type { Frame } from './scenery.ts';
import type { Place } from './terrain.ts';

/** As far from the middle of the world as there is something standing. */
export const FAR = { x: 760, y: 372 } as const;
const SLOTS = 132;
/** Nearer the middle than this, what is big would come out from under the beast. */
const ASIDE = 128;
/** How much more the top of a tree moves than its foot, and what comes out of the top of something. */
const LEAN = { x: 0.075, y: 0.055, over: 1.7 } as const;
/** Lights at once: the rest of those that shine are on the edges of the screen. */
const MAX_LIGHTS = 9;
/** How many of the things that there are, are animals. */
const ANIMALS = 0.055;

/** What is seen of a place of the land, whatever stands there. */
interface Slot {
  x: number;
  y: number;
  /** Which turn of the land it is on. In each one there is something else. */
  lap: number;
  place: Place;
  prop: Prop | null;
  /** The frame of what does not move by itself. */
  still: number;
  /** What is seen of it: which frame, or -1, and whether its glow is over the night. */
  frame: number;
  free: boolean;
  shadow: Sprite;
  body: Sprite;
  /** What shines of it: over the night, but under it for what the beast may cover. */
  glow: Sprite;
  shine: Sprite;
  crown: Sprite;
}

/** That frame of a clip, or nothing. A sprite that is not seen costs nothing. */
export function show(s: Sprite, frame: Cut | null | undefined): void {
  if (!frame) {
    if (s.visible) s.visible = false;
    return;
  }
  if (!s.visible) s.visible = true;
  if (s.texture !== frame.texture) {
    s.texture = frame.texture;
    s.anchor.set(frame.ax, frame.ay);
  }
}

/** Whether what stands there, with its light, is clear of the beast. */
const isClear = (x: number, y: number): boolean =>
  (x / (SHELL_W / 2 + 44)) ** 2 + ((y - 40) / (SHELL_H / 2 + 52)) ** 2 > 1 &&
  !(x > 280 && x < 480 && y > -50 && y < 130);

/** The sum of how many there are of each. */
const total = (props: readonly Prop[]): number => props.reduce((sum, { many }) => sum + many, 0);

/** What stands in that slot in that turn of the land. Each kind goes with its own: groves, and clearings between them. */
export function chooseProp({ props, animal }: BiomeCard, i: number, lap: number, x: number, y: number): Prop | null {
  if (dice(i, lap, 13) < ANIMALS) return animal;
  const aside = Math.abs(y - 20) > ASIDE + 30 * dice(i, lap, 4);
  const fits = props.filter(({ big, room }) => (aside || !big) && !(room && y > FAR.y - 40));
  const even = Math.max(0, Math.min(1, (noise(Math.floor(x), y + 1000, 170) - 0.2) / 0.6));
  const where = Math.abs(even * even * (3 - 2 * even) + (dice(i, lap, 5) - 0.5) * 0.5) % 1;
  let left = where * total(fits);
  return fits.find(({ many }) => (left -= many) < 0) ?? null;
}

/** The trees, the rocks and whoever lives among them. They go by with the land. */
export class Props {
  private readonly slots: Slot[] = [];
  private readonly scene: Scene;
  /** Each thing stays in its place of the land, and only these move. */
  private readonly moving: readonly Container[];
  /** The glow of what is clear of the beast. */
  private readonly free = new Container();

  /** What each one leaves on the ground goes to `floor`, and it stands in `stand`, from the furthest to the nearest. */
  constructor(scene: Scene, floor: Container, stand: Container) {
    this.scene = scene;
    this.moving = [floor.addChild(new Container()), stand.addChild(new Container()), this.free];
    scene.layers.emit.addChild(this.free);
    const [shadows, bodies] = this.moving;
    const add = (to: Container): Sprite => {
      const s = crisp(addSprite(to, scene.assets.sprite('px')));
      s.visible = false;
      return s;
    };
    for (let i = 0; i < SLOTS; i++)
      this.slots.push({
        // Whole, as everything else that is worked out for each one in each frame: a number with decimals can be one more
        // object to collect.
        x: Math.round((((i * 0.6180339887) % 1) + dice(i, 15) * 0.07) * FAR.x * 2),
        y: Math.round(-FAR.y + ((i + dice(i, 1) * 0.8) / SLOTS) * (FAR.y * 2 + 60)),
        lap: NaN,
        place: null,
        prop: null,
        still: 0,
        frame: -1,
        free: false,
        shadow: add(shadows),
        body: add(bodies),
        glow: add(bodies),
        shine: add(this.free),
        crown: add(bodies),
      });
  }

  /** What stands there now, in that point of the land. */
  private choose(slot: Slot, i: number, at: number): void {
    const { assets } = this.scene,
      { lap, y, place } = slot;
    const card = place === null ? undefined : BIOME_CARDS[place],
      prop = card ? chooseProp(card, i, lap, at, y) : null;
    slot.prop = prop;
    slot.frame = -1;
    hide(slot);
    if (!prop) return;
    const { layers } = assets.clip(prop.clip);
    slot.still = Math.floor(dice(i, lap, 6) * ((layers.body ?? layers.glow)?.length ?? 1));
    // Turned over, half of them are others. A crown would come off its trunk.
    const flip = dice(i, lap, 11) > 0.5 && !prop.crown ? -1 : 1;
    for (const s of [slot.shadow, slot.body, slot.glow, slot.shine]) {
      s.scale.x = flip;
      s.position.set(at, y);
    }
  }

  draw(crossing: Crossing, scroll: number, { x: camX, y: camY, width: w, height: h }: Frame): void {
    const { dark } = this.scene.lights,
      ticks = Math.floor(this.scene.time * TICK_RATE);
    for (const part of this.moving) part.x = -scroll;
    const gone = Math.floor(scroll),
      left = Math.floor(camX - w / 2) - 90,
      right = Math.ceil(camX + w / 2) + 90,
      top = Math.floor(camY - h / 2) - 20,
      bottom = Math.ceil(camY + h / 2) + 130;
    let lit = 0;
    for (let i = 0; i < SLOTS; i++) {
      const slot = this.slots[i],
        { y } = slot;
      const lap = Math.floor((slot.x - gone) / (FAR.x * 2)),
        at = slot.x - (lap * 2 + 1) * FAR.x,
        x = at - gone;
      const place = crossing.at(x);
      if (lap !== slot.lap || place !== slot.place) {
        slot.lap = lap;
        slot.place = place;
        this.choose(slot, i, at);
      }
      const { prop } = slot;
      if (!prop) continue;
      if (x < left || x > right || y < top || y > bottom) {
        if (slot.frame !== -1) hide(slot);
        slot.frame = -1;
        continue;
      }
      this.drawOne(slot, prop, i, ticks, dark > 0 && isClear(x, y));
      if (prop.crown) this.drawCrown(slot.crown, prop.crown, i, ticks, at, y, at - scroll - camX, y - camY);
      if (!prop.light || dark === 0 || lit === MAX_LIGHTS || x < left + 60 || x > right - 60) continue;
      lit++;
      this.scene.lights.add(x, y, prop.light, 1 + Math.sin(this.scene.time * 3 + i) * 0.04);
    }
  }

  /** `free`: at night, and clear of the beast. */
  private drawOne(slot: Slot, prop: Prop, i: number, ticks: number, free: boolean): void {
    const { timeline, layers } = this.scene.assets.clip(prop.clip);
    const frame = timeline.loop ? frameAt(timeline, ticks + i * 17) : slot.still;
    if (frame === slot.frame && free === slot.free) return;
    slot.frame = frame;
    slot.free = free;
    show(slot.shadow, layers.ground?.[frame]);
    show(slot.body, layers.body?.[frame]);
    show(slot.glow, free ? null : layers.glow?.[frame]);
    show(slot.shine, free ? layers.glow?.[frame] : null);
  }

  /** `dx` and `dy`: how far its foot is from the middle of the screen. Its top is nearer, so it moves more. */
  private drawCrown(
    s: Sprite,
    { clip, up }: NonNullable<Prop['crown']>,
    i: number,
    ticks: number,
    x: number,
    y: number,
    dx: number,
    dy: number,
  ): void {
    const { layers, timeline } = this.scene.assets.clip(clip),
      lean = up > 0 ? LEAN.over : 1;
    show(s, layers.body?.[frameAt(timeline, ticks + i * 23)]);
    s.position.set(x + dx * LEAN.x * lean, y - up + dy * LEAN.y * lean);
  }
}

function hide({ shadow, body, glow, shine, crown }: Slot): void {
  show(shadow, null);
  show(body, null);
  show(glow, null);
  show(shine, null);
  show(crown, null);
}
