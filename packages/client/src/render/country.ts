import { Container, Texture, type Sprite } from 'pixi.js';
import { ARENA_RX, ARENA_RY, TICK_RATE } from '@ce/shared';
import type { ClipArt, ClipName, Frame } from '../art/atlas.ts';
import { clouds, dice, growing, landOf, onSkin, snowAt, weathered, type BiomeName } from '../art/biomes.ts';
import { noise } from '../art/paint.ts';
import { leg, LIP, SHELL_H, SHELL_W, shell, tail } from '../art/land.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import type { Biome, Flake, Prop, Route } from '../entities/biomes.ts';
import { lantern } from '../entities/land.ts';
import { rnd } from './fx.ts';
import { addSprite, crisp, type Scene } from './layers.ts';
import type { FrameData } from './moment.ts';
import { blend } from './shade.ts';
import { Terrain, type Ground } from './terrain.ts';

/** As far as there is something standing on the land. */
const FAR = { x: 760, y: 372 } as const;
const SLOTS = 132;
/** From here on, what is big does not go under the beast. */
const ASIDE = 128;
/** How much more the top of a tree moves than its foot. */
const LEAN = { x: 0.075, y: 0.055 } as const;
const PRINTS = 14,
  TRACKS = 90;
const MAX_LIGHTS = 9;
const WHITE = 0xffffff;

interface Slot {
  x: number;
  y: number;
  lap: number;
  prop: Prop | null;
  pick: number;
  shadow: Sprite;
  body: Sprite;
  glow: Sprite;
  /** The same over the night, for what is not under the beast. */
  shine: Sprite;
  crown: Sprite;
}
interface Swarm {
  biome: Biome;
  flake: Flake;
  sprites: Sprite[];
}
interface Mark {
  s: Sprite;
  x: number;
  y: number;
  since: number;
  biome: Biome | null;
}

const wrap = (n: number, size: number): number => ((n % size) + size) % size;

export class Scenery {
  readonly terrain: Terrain;
  private readonly grounds = new Map<BiomeName, Ground>();
  private readonly skins = new Map<BiomeName, { leg: Texture; tail: Texture }>();
  private readonly emit = new Container();
  private readonly route: Route;
  private readonly scene: Scene;
  private readonly slots: Slot[] = [];
  private readonly swarms: Swarm[] = [];
  private readonly prints: Mark[] = [];
  private readonly tracks: Mark[] = [];
  private readonly air = new Container();
  private readonly sparks = new Container();
  private readonly walkers = new Map<number, { x: number; y: number; left: boolean }>();
  readonly hat: Sprite;
  /** Of all the land that has gone by, and where the first border was put. */
  private scroll = 0;
  private origin: number | null = null;
  private index = -1;
  private a!: Biome;
  private b!: Biome;
  /** In the world. Beyond it, the next one. */
  border = 1e5;
  private walked = 0;
  private printed = 0;
  private tracked = 0;

  constructor(scene: Scene, route: Route) {
    this.scene = scene;
    this.route = route;
    const { layers, assets } = scene;
    const start = performance.now();
    const bare = shell();
    for (const biome of new Set(route.biomes)) {
      const { color, more } = landOf(biome.name);
      const dressed = weathered(bare, biome.name);
      this.dress(dressed, biome);
      this.grounds.set(biome.name, { land: this.keep(color), more: this.keep(more), shell: this.keep(dressed) });
      this.skins.set(biome.name, {
        leg: this.keep(onSkin(leg(), biome.name, 46)),
        tail: this.keep(onSkin(tail(), biome.name, 30)),
      });
    }
    this.terrain = new Terrain(this.keep(clouds()));
    performance.measure('biomes', { start });
    layers.land.addChild(this.terrain.land);
    const floor = new Container(),
      stand = new Container();
    layers.land.addChild(floor, stand);
    const add = (to: Container): Sprite => {
      const s = crisp(addSprite(to, assets.sprite('px')));
      s.visible = false;
      return s;
    };
    for (let i = 0; i < PRINTS; i++) this.prints.push({ s: add(floor), x: 0, y: 0, since: -1e3, biome: null });
    for (let i = 0; i < SLOTS; i++) {
      const y = -FAR.y + ((i + dice(i, 1) * 0.8) / SLOTS) * (FAR.y * 2 + 60);
      const x = (((i * 0.6180339887) % 1) + dice(i, 15) * 0.07) * FAR.x * 2;
      this.slots.push({
        x,
        y,
        lap: NaN,
        prop: null,
        pick: 0,
        shadow: add(floor),
        body: add(stand),
        glow: add(stand),
        shine: add(this.emit),
        crown: add(stand),
      });
    }
    layers.world.addChildAt(this.terrain.veil, layers.world.getChildIndex(layers.dark));
    layers.world.addChildAt(this.emit, layers.world.getChildIndex(layers.dark) + 1);
    scene.lights.shine(this.terrain.glow);
    for (let i = 0; i < TRACKS; i++) this.tracks.push({ s: add(layers.soil), x: 0, y: 0, since: -1e3, biome: null });
    layers.world.addChild(this.air, this.sparks);
    for (const biome of new Set(route.biomes))
      for (const flake of biome.air) {
        const shines = flake.blinks === true;
        const sprites = Array.from({ length: flake.many * (route.far ? 3 : 1) }, () =>
          add(shines ? this.sparks : this.air),
        );
        this.swarms.push({ biome, flake, sprites });
      }
    this.hat = crisp(addSprite(new Container(), assets.sprite('px')));
    this.hat.visible = false;
    this.settle();
  }

  private keep(picture: HTMLCanvasElement): Texture {
    const t = Texture.from(picture);
    t.source.scaleMode = 'nearest';
    t.source.autoGarbageCollect = false;
    return t;
  }

  /** What grows on the shell goes with its picture: it costs nothing in each frame. */
  private dress(picture: HTMLCanvasElement, biome: Biome): void {
    const { assets } = this.scene;
    const g = picture.getContext('2d')!;
    const stamp = (name: ClipName, pick: number, x: number, y: number): void => {
      const frames = assets.clip(name).layers.body!;
      const { texture, ax, ay } = frames[Math.floor(pick * frames.length)]!;
      const { x: left, y: top, width, height } = texture.frame;
      const from = texture.source.resource as HTMLImageElement;
      const [toX, toY] = [Math.round(x - ax * width), Math.round(y - ay * height)];
      g.drawImage(
        from,
        Math.floor(left),
        Math.floor(top),
        width,
        height,
        SHELL_W / 2 + toX,
        (SHELL_H - LIP) / 2 + toY,
        width,
        height,
      );
    };
    stamp('land.roots', 0, 0, 6);
    if (biome.name === 'ice') for (const { x, y } of lantern.places) stamp('ice.rim', 0.99, x, y + 2);
    for (const { x, y, pick, edge } of growing()) {
      if (edge) {
        stamp(biome.rim, pick, x, y);
        continue;
      }
      let left = pick * 10;
      for (const [name, many] of biome.small) {
        if (left < many) {
          stamp(name, left / many, x, y);
          break;
        }
        left -= many;
      }
    }
  }

  private settle(): void {
    const { biomes, each, first } = this.route;
    const gone = this.scroll - (this.origin ?? 0);
    /** The border `i` is in this place of the land when it starts. */
    const place = (i: number): number => FAR.x * (this.route.far ? 1 : 0.55) + first + i * each;
    let index = 0;
    if (biomes.length > 1) while (place(index) - gone < -FAR.x - 260) index++;
    this.border = biomes.length > 1 ? place(index) - gone : 1e5;
    if (index === this.index) return;
    this.index = index;
    this.a = biomes[index % biomes.length];
    this.b = biomes[(index + 1) % biomes.length];
    this.terrain.between(this.a, this.grounds.get(this.a.name)!, this.b, this.grounds.get(this.b.name)!);
  }

  /** What there is at that point of the world. */
  at(x: number): Biome {
    return x > this.border ? this.b : this.a;
  }

  /** `v`: what the beast has walked since the last frame. */
  draw(walked: number, v: number, f: FrameData | null, camX: number, camY: number, w: number, h: number): void {
    // The scene cuts to another place: what was left on the ground stays behind.
    if (Math.abs(walked - this.walked) > 300)
      for (const mark of [...this.prints, ...this.tracks]) {
        mark.biome = null;
        mark.s.visible = false;
      }
    this.walked = walked;
    const { lights, time } = this.scene;
    if (this.origin === null || walked < this.scroll) this.origin = walked;
    this.scroll = walked;
    this.settle();
    const { dark } = lights;
    const part = Math.max(0, Math.min(1, (ARENA_RX + 60 - this.border) / (ARENA_RX * 2 + 60)));
    lights.under(this.a.sky, this.b.sky, part);
    const left = camX - w / 2,
      top = camY - h / 2;
    this.terrain.draw(walked, this.border, time, dark, left, top, w, h);
    this.drawProps(camX, camY, w, h, dark);
    this.drawPrints(v);
    this.drawAir(left, top, w, h, dark, part);
    if (f) this.drawTracks(f);
  }

  private drawProps(camX: number, camY: number, w: number, h: number, dark: number): void {
    const { assets, lights, time } = this.scene;
    const ticks = time * TICK_RATE;
    let lit = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      const far = slot.x - this.scroll,
        lap = Math.floor(far / (FAR.x * 2));
      const x = far - lap * FAR.x * 2 - FAR.x,
        { y } = slot;
      if (lap !== slot.lap) {
        slot.lap = lap;
        this.choose(slot, i, x);
      }
      const { prop, pick, shadow, body, glow, shine, crown } = slot;
      const near = Math.abs(x - camX) < w / 2 + 90 && y > camY - h / 2 - 20 && y < camY + h / 2 + 130;
      if (!prop || !near) {
        shadow.visible = body.visible = glow.visible = shine.visible = crown.visible = false;
        continue;
      }
      const art = assets.clip(prop.clip);
      const { timeline, layers } = art;
      const count = (layers.body ?? layers.glow)?.length ?? 1;
      const frame = timeline.loop ? frameAt(timeline, ticks + i * 17) : Math.floor(pick * count);
      // Turned over, half of them are others.
      const flip = dice(i, slot.lap, 11) > 0.5 && !prop.crown ? -1 : 1;
      shadow.scale.x = body.scale.x = glow.scale.x = shine.scale.x = flip;
      put(shadow, layers.ground?.[frame], x, y);
      put(body, layers.body?.[frame], x, y);
      const free = dark > 0 && away(x, y);
      put(glow, free ? null : layers.glow?.[frame], x, y);
      put(shine, free ? layers.glow?.[frame] : null, x, y);
      if (prop.crown) {
        const over = assets.clip(prop.crown.clip);
        const up = prop.crown.up;
        const strong = up > 0 ? 1.7 : 1;
        put(
          crown,
          over.layers.body?.[frameAt(over.timeline, ticks + i * 23)],
          x + (x - camX) * LEAN.x * strong,
          y - up + (y - camY) * LEAN.y * strong,
        );
      } else crown.visible = false;
      if (prop.light && dark > 0 && lit < MAX_LIGHTS && Math.abs(x - camX) < w / 2 + 30) {
        lit++;
        lights.add(x, y, prop.light, 1 + Math.sin(time * 3 + i) * 0.04);
      }
    }
  }

  private choose(slot: Slot, i: number, x: number): void {
    const { props } = this.at(x + 60);
    const aside = Math.abs(slot.y - 20) > ASIDE + 30 * dice(i, slot.lap, 4);
    slot.pick = dice(i, slot.lap, 6);
    // Animals are not land: there is one here and there, wherever it is.
    const animal = props.find(({ alive }) => alive);
    if (animal && dice(i, slot.lap, 13) < 0.055) {
      slot.prop = animal;
      return;
    }
    const fits = props.filter(({ big, alive }) => !alive && (aside || !big));
    // Each kind with its own: groves, and clearings between them.
    const land = noise(Math.floor(x + this.scroll), slot.y + 1000, 170);
    const even = Math.max(0, Math.min(1, (land - 0.2) / 0.6));
    const where = Math.abs(even * even * (3 - 2 * even) + (dice(i, slot.lap, 5) - 0.5) * 0.5) % 1;
    let left = where * fits.reduce((sum, { many }) => sum + many, 0);
    slot.prop = fits.find(({ many }) => (left -= many) < 0) ?? null;
    // A volcano needs room.
    if (slot.prop?.clip === 'volcano.cone' && slot.y > FAR.y - 40) slot.prop = props[0];
  }

  /** Its legs and its tail bring something of where they are. */
  clothe(legs: readonly Sprite[], end: Sprite): void {
    for (const s of legs) s.texture = this.skins.get(this.at(s.x + 40).name)!.leg;
    end.texture = this.skins.get(this.at(end.x).name)!.tail;
  }

  /** A foot has just landed there. */
  step(x: number, y: number): Biome {
    const biome = this.at(x);
    const mark = this.prints[this.printed++ % PRINTS];
    // The border is ragged: near it, the print is already of the next one.
    Object.assign(mark, { x, y, since: this.scene.time, biome: this.at(x + 40) });
    return biome;
  }

  private drawPrints(v: number): void {
    const { assets, lights, time } = this.scene;
    for (const mark of this.prints) {
      if (!mark.biome) continue;
      mark.x -= v;
      const age = (time - mark.since) * TICK_RATE;
      if (mark.x < -FAR.x - 60) {
        mark.biome = null;
        mark.s.visible = false;
        continue;
      }
      const art = assets.clip(mark.biome.print);
      put(mark.s, art.layers.body?.[frameAt(art.timeline, Math.min(age, lengthOf(art.timeline) - 1))], mark.x, mark.y);
      if (mark.biome.shines === 1 && age < 100)
        lights.add(mark.x, mark.y, { radius: 62, color: 0xffa060, night: 1 - age / 100, halo: 0, up: 0 });
    }
  }

  private drawAir(left: number, top: number, w: number, h: number, dark: number, part: number): void {
    const { assets, lights, time } = this.scene;
    const M = 24,
      W = w + M * 2,
      H = h + M * 2;
    this.air.tint = blend(WHITE, blend(this.a.sky.body, this.b.sky.body, part), dark);
    for (let k = 0; k < this.swarms.length; k++) {
      const { biome, flake, sprites } = this.swarms[k];
      const here = biome === this.a || (biome === this.b && this.border < 900);
      const share = flake.day + ((flake.night ?? 1) - flake.day) * dark;
      const art = assets.clip(flake.clip);
      const frames = art.layers.body ?? art.layers.glow;
      // The wind does not always blow the same.
      const t = time + Math.sin(time * 0.43) * 0.7 + Math.sin(time * 1.1) * 0.12;
      let lit = 0;
      for (let i = 0; i < sprites.length; i++) {
        const s = sprites[i];
        if (!here || !frames || i >= sprites.length * share) {
          s.visible = false;
          continue;
        }
        const phase = dice(i, k, 9);
        const swing = Math.sin((t * flake.beat + phase) * Math.PI * 2) * flake.sway;
        const px = dice(i, k, 7) * 4096 + t * flake.vx * (0.8 + phase * 0.4) + swing - left * (flake.near - 1),
          py = dice(i, k, 8) * 4096 + t * flake.vy * (0.8 + phase * 0.4) + swing * 0.35 - top * (flake.near - 1);
        const x = left - M + wrap(px - left, W),
          y = top - M + wrap(py - top, H);
        const n = art.timeline.loop
          ? frameAt(art.timeline, time * TICK_RATE + i * 7)
          : Math.floor(phase * frames.length);
        put(s, (x + (phase - 0.5) * 160 > this.border ? this.b : this.a) === biome ? frames[n] : null, x, y);
        // Less of it falls where they fight at night: it would hide what comes.
        let alpha = 1;
        if (dark > 0 && i % 7 !== 0)
          alpha -= dark * Math.max(0, Math.min(1, (1.12 - Math.hypot(x / ARENA_RX, y / ARENA_RY)) * 6));
        if (flake.blinks && biome.shines === 0) alpha = 1;
        else if (alpha <= 0) s.visible = false;
        if (s.alpha !== alpha) s.alpha = alpha;
        if (!flake.blinks || !s.visible) continue;
        const life = Math.sin((time * (0.25 + phase * 0.2) + phase * 7) * Math.PI * 2);
        s.alpha = alpha * Math.max(0, Math.min(1, life * 2.4 + 0.6));
        if (biome.shines === 0 && lit < 7 && s.alpha > 0.5) {
          lit++;
          lights.add(x, y, FIREFLY);
        }
      }
    }
  }

  /** Whoever walks on the snow leaves a trail. */
  private drawTracks(f: FrameData): void {
    const { assets, time } = this.scene;
    for (const p of f.b.players) {
      const x = p.id === f.me ? f.x : p.x,
        y = (p.id === f.me ? f.y : p.y) + 9;
      const last = this.walkers.get(p.id);
      if (!last) {
        this.walkers.set(p.id, { x, y, left: false });
        continue;
      }
      const [dx, dy] = [x - last.x, y - last.y],
        far = Math.hypot(dx, dy);
      if (far < 8) continue;
      Object.assign(last, { x, y, left: !last.left });
      const { name } = this.at(x);
      if (this.at(x - 90) !== this.at(x + 90)) continue;
      const { fx } = this.scene;
      if (name === 'forest' && last.left)
        fx.add('forest.petal', x, y, { vx: rnd(-26, 26), vy: rnd(-34, -14), g: 70, life: 0.7, from: 1, to: 1 });
      if (name === 'volcano') {
        fx.add('px', x, y, {
          vx: rnd(-14, 14),
          vy: rnd(-12, -4),
          g: -6,
          tint: 0x937676,
          life: 0.5,
          from: 1.1,
          to: 0.3,
          alpha: 0.8,
        });
        if (last.left)
          fx.add('volcano.ember', x, y, { vx: rnd(-18, 18), vy: rnd(-40, -20), g: 30, life: 0.8, to: 0.4 });
      }
      if (name !== 'ice' || snowAt(x, y) < 0.01) continue;
      const side = last.left ? 2.5 : -2.5;
      const mark = this.tracks[this.tracked++ % TRACKS];
      Object.assign(mark, {
        x: Math.round(x - (dy / far) * side),
        y: Math.round(y + (dx / far) * side),
        since: time,
        biome: this.at(x),
      });
    }
    // In the cold, everybody's breath is seen.
    if (this.at(0).name === 'ice')
      for (const p of f.b.players) {
        const now = (time + p.id * 0.7) % 2.6;
        if (now > 0.25 || p.downed || this.scene.frame % 4 !== 0) continue;
        const own = p.id === f.me,
          way = Math.cos(own ? f.aim : p.aim) < 0 ? -1 : 1;
        this.scene.fx.add('px', (own ? f.x : p.x) + way * 7, (own ? f.y : p.y) - 5, {
          vx: way * rnd(8, 16),
          vy: rnd(-9, -3),
          g: -8,
          tint: 0xf4f9f2,
          life: 0.9,
          from: 0.6,
          to: 1.5,
          alpha: 0.75,
        });
      }
    const art = assets.clip('ice.tracks');
    for (const mark of this.tracks) {
      if (!mark.biome) continue;
      const age = time - mark.since;
      put(mark.s, age < 22 && this.at(mark.x).name === 'ice' ? art.layers.body?.[0] : null, mark.x, mark.y);
      mark.s.alpha = Math.min(1, (22 - age) / 5);
    }
  }

  /** On the head of the beast, which is at that point: it goes with it. */
  wear(head: Sprite, rest: ClipArt): void {
    const biome = this.at(ARENA_RX + 60);
    const { assets, time } = this.scene;
    const art = assets.clip(biome.head);
    const first = rest.layers.body?.[0];
    if (!first) return;
    // The first frame of `eat` is moved (1, -2) from its place.
    const left = head.x - head.anchor.x * head.width - (-first.ax * first.texture.width - 1),
      top = head.y - head.anchor.y * head.height - (-first.ay * first.texture.height + 2);
    const frame = art.timeline.loop ? frameAt(art.timeline, time * TICK_RATE) : 0;
    put(this.hat, art.layers.body?.[frame], left + 46, top + 54);
  }
}

const FIREFLY = { radius: 20, color: 0xc8f890, night: 0.7, halo: 0, up: 0 } as const;

/** Whether what stands there, with its light, is clear of the beast. */
const away = (x: number, y: number): boolean =>
  Math.hypot(x / (SHELL_W / 2 + 44), (y - 40) / (SHELL_H / 2 + 52)) > 1 && !(x > 280 && x < 480 && y > -50 && y < 130);

function put(s: Sprite, frame: Frame | null | undefined, x: number, y: number): void {
  s.visible = Boolean(frame);
  if (!frame) return;
  s.texture = frame.texture;
  s.anchor.set(frame.ax, frame.ay);
  s.position.set(x, y);
}
