import { Container, Sprite, Texture } from 'pixi.js';
import { ARENA_RX, ARENA_RY, DAY_TICKS, Leg, Phase, TICK_RATE, type Snapshot } from '@ce/shared';
import { RX, RY, flowering } from '../art/land.ts';
import { canvas } from '../art/paint.ts';
import { INK, RAMPS, colour } from '../art/palette.ts';
import { lengthOf } from '../art/timeline.ts';
import type { BiomeCard } from '../entities/biomes/biome.ts';
import { DANDELION, DAWN, DUSK, EYES, LINE, SUN } from '../entities/twilight.ts';
import { createStance, playOnce, pose } from './clips.ts';
import { Figure, GLOW } from './figure.ts';
import { rnd } from './fx.ts';
import { addSprite, type Scene } from './layers.ts';
import { arrived, lerp, type FrameData } from './moment.ts';
import { blend } from './shade.ts';

type Place = Pick<BiomeCard, 'turn' | 'bright'>;

const clamp = (n: number): number => Math.max(0, Math.min(1, n));

/** The light behind its line, in units, and the points of its picture: it is stretched, and `Darkness` gives it its grain. */
const LIGHT = { long: 2200, high: 1100, across: 550, down: 110 } as const;
/** Units that it takes to be whole, and what there is of the picture before it. */
const SOFT = 210,
  BEFORE = 200;
/** How far the edge goes ahead or behind along the line. */
const wavy = (y: number): number =>
  Math.sin(y / 61 + 1) * 26 + Math.sin(y / 27) * 12 + Math.sin(y / 13 + 2) * 5 + (y / LIGHT.high) * 260;
/** What the light tears off whoever has outlived the night. */
const NIGHT = [colour(RAMPS.tick[0]), colour(RAMPS.tick[1]), colour(RAMPS.stripe[1])] as const;
const TORN = 9;
const SEED = colour(RAMPS.linen[4]);

/**
 * What the light is like along its way, from where there is none. Never through a pure red: on the floor that is a blow
 * that is about to land.
 */
function front(...stops: readonly (readonly [at: number, color: string])[]): Texture {
  const [picture, g] = canvas(LIGHT.across, LIGHT.down);
  const scale = LIGHT.across / LIGHT.long;
  for (let row = 0; row < LIGHT.down; row++) {
    const from = (BEFORE + wavy((row / LIGHT.down - 0.5) * LIGHT.high)) * scale;
    const grad = g.createLinearGradient(from, 0, from + SOFT * scale, 0);
    grad.addColorStop(0, '#000');
    for (const [at, color] of stops) grad.addColorStop(at, color);
    g.fillStyle = grad;
    g.fillRect(0, row, LIGHT.across, 1);
  }
  return Texture.from(picture);
}

/**
 * A light that folds, in columns, around the shell and never on it: over the floor it would hide whoever comes from some
 * people. `after` and `lasts`, in times that the night takes to cross. `grain`: units in each point of its picture.
 * `rows`: those that are painted in each frame, long before it is seen.
 */
const FOLDS = { after: 0.45, lasts: 2.3, wide: 900, high: 560, grain: 2, width: 74, strength: 0.6, rows: 14 } as const;
function* folds(colors: readonly string[]): Generator<undefined, Texture> {
  const { wide, high, grain, width } = FOLDS;
  const [picture, g] = canvas(wide / grain, high / grain);
  for (let row = 0; row < high / grain; row++) {
    if (row % FOLDS.rows === 0) yield;
    const y = (row + 0.5) * grain - high / 2;
    g.globalAlpha = 0.6 + 0.4 * Math.sin(y / 23 + Math.sin(y / 41) * 2);
    for (let i = -1; i <= wide / width; i++) {
      const from = i * width + wavy(y) * 0.6 + width * 0.6,
        color = colors[(i + colors.length) % colors.length];
      const grad = g.createLinearGradient(from / grain, 0, (from + width) / grain, 0);
      // Each one with its edge, and lost to the other side.
      grad.addColorStop(0, `${color}00`);
      grad.addColorStop(0.16, color);
      grad.addColorStop(1, `${color}00`);
      g.fillStyle = grad;
      g.fillRect(from / grain, row, width / grain, 1);
    }
    if (Math.abs(y) >= RY) continue;
    const half = RX * Math.sqrt(1 - (y / RY) ** 2);
    g.clearRect((wide / 2 - half) / grain, row, (2 * half) / grain, 1);
  }
  return Texture.from(picture);
}

/** The large words of the new day come out of the light, from where it comes. */
function uncover(): void {
  document.querySelector('#title')?.animate(
    [
      { clipPath: 'inset(-20% 0 -20% 100%)', filter: 'brightness(1.9) sepia(0.5)' },
      { clipPath: 'inset(-20% -5% -20% -5%)', filter: 'brightness(1.5) sepia(0.3)', offset: 0.6 },
      { clipPath: 'inset(-20% -5% -20% -5%)', filter: 'none' },
    ],
    { duration: DAWN.crosses * 1000, delay: DAWN.holds * 1000, easing: 'ease-out', fill: 'backwards' },
  );
}

/**
 * The two moments of the road in which the light changes: it goes away over the shell, and comes back the same way. They
 * only show it: whoever is there goes on as they were. How the last night of a stretch falls and ends is of the pass.
 */
export class Twilight {
  private night: boolean | null = null;
  /** Seconds since the last change, or a lot. */
  private since = Infinity;
  /** Where the line is, and where it was in the frame before. */
  private line: number = LINE.from;
  private was: number = LINE.from;
  private readonly rays: Sprite;
  private readonly dawn = front([0.45, '#c8a08c'], [1, '#fff6ea']);
  private readonly dusk = front([0.2, '#4a2a66'], [0.5, '#c0683a'], [0.72, '#f0a868'], [1, '#ffe4b8']);
  private readonly gold: Sprite;
  private readonly curtain: Sprite;
  private hung: Place['turn']['curtain'] = null;
  /** While it is being painted. */
  private painting: ReturnType<typeof folds> | null = null;
  /** How much there was of the last light in the frame before: of its gold, and of the long shadows. */
  private gilt = 0;
  private late = 0;
  /** Of the biome: what it puts in it, and whether its floor is bright. */
  private place: Place | undefined;
  private readonly shadows: Sprite[] = [];
  private readonly cast = new Container();
  private readonly dandelions: { figure: Figure; x: number; y: number; age: number }[];
  private readonly eyes: { figure: Figure; open: boolean }[];
  /** Seconds since they began to leave. */
  private left = Infinity;
  private readonly sun = { ...DAWN.light, radius: 0 };
  private readonly low = { ...DUSK.light, radius: 0 };
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    const { assets, layers, lights } = scene;
    this.rays = new Sprite(this.dawn);
    this.rays.anchor.set(BEFORE / LIGHT.long, 0.5);
    this.rays.setSize(LIGHT.long, LIGHT.high);
    this.rays.visible = false;
    lights.shine(this.rays);
    this.gold = addSprite(layers.veil, Texture.WHITE, 0, 0);
    this.gold.blendMode = 'multiply';
    this.gold.visible = false;
    this.curtain = addSprite(layers.halos, Texture.EMPTY, 0.5, 0.5);
    this.curtain.blendMode = 'add';
    this.curtain.visible = false;
    layers.shadows.addChild(this.cast);
    this.dandelions = flowering()
      .filter((_, i) => i % DANDELION.every === 0)
      .map(({ x, y }) => ({
        x: x + DANDELION.aside.x,
        y: y + DANDELION.aside.y,
        age: Infinity,
        figure: new Figure(layers, assets.sprite('px'), layers.emit),
      }));
    this.eyes = EYES.places.map(() => ({ open: false, figure: new Figure(layers, assets.sprite('px'), layers.emit) }));
  }

  /** How dark it is going to be. `other`: what it would be without them. */
  step(dt: number, f: FrameData | null, other: number): number {
    const now = f && (arrived(f) ? f.b : f.a);
    this.since += dt;
    if (!now || f.anew) this.gilt = this.late = 0;
    if (!now || f.anew || now.phase !== Phase.Playing || now.leg !== Leg.Road) {
      this.night = null;
      this.since = Infinity;
      return other;
    }
    if (this.night !== null && this.night !== now.night) {
      this.since = 0;
      this.line = this.was = LINE.from;
      if (this.night && !this.scene.calm) uncover();
    }
    this.night = now.night;
    return !now.night && this.since < DAWN.holds ? 1 : other;
  }

  /** `now`: what the screen goes to, where it may already be night. `place`: the biome. The rest is the part of the world on the screen. */
  draw(
    dt: number,
    now: Snapshot | null,
    place: Place | undefined,
    left: number,
    top: number,
    width: number,
    height: number,
  ): void {
    const { calm, lights } = this.scene;
    const falls = this.night === true,
      way = this.since / (falls ? DUSK.crosses : DAWN.crosses);
    // Off the road, what was left of the light goes little by little.
    const gone = this.night === null ? dt / DUSK.leaves : 1;
    const day = now?.night ? 0 : 1 - (now?.clock ?? 0);
    const evening = this.night === false ? clamp((1 - (day * DAY_TICKS) / TICK_RATE / DUSK.evening) * 1.4) : 0;
    this.late = Math.max(evening, this.late - gone);
    const crosses = !calm && this.night !== null && way < (falls ? 1 : 2);
    this.place = place;
    this.was = this.line;
    this.line = lerp(LINE.from, LINE.to, falls ? Math.min(1, way) ** 1.15 : 1 - (1 - Math.min(1, way)) ** 1.5);
    this.rays.visible = crosses && lights.dark > 0;
    if (crosses) this.shine(falls, way);
    // What is left of the gold goes with the light. None comes back with it: over the snow it hides enemies, as a halo does.
    this.gilt = Math.max(falls ? clamp(1 - way * 3) : evening, this.gilt - gone);
    this.gild(this.gilt, left, top, width, height);
    this.throwShadows(calm ? 0 : falls ? clamp(1.05 - way) : this.late, falls);
    this.hang(!calm && falls ? (way - FOLDS.after) / FOLDS.lasts : 0);
    this.grow(dt, crosses && !falls);
    this.watch(dt, falls);
    if (!crosses || way >= 1) return;
    this.raise(dt, falls);
    if (!falls && now) this.tear(now);
  }

  private shine(falls: boolean, way: number): void {
    const { rays, line } = this,
      side = falls ? -1 : 1;
    rays.texture = falls ? this.dusk : this.dawn;
    rays.scale.x = Math.abs(rays.scale.x) * side;
    rays.x = line;
    // It tints all that is ahead of it, so it comes in little by little, as the darkness does.
    rays.alpha = falls
      ? clamp(way * 6) * clamp(DUSK.fades.from - way * DUSK.fades[this.place?.bright ? 'bright' : 'any'])
      : 1;
    const { lights } = this.scene,
      light = falls ? this.low : this.sun,
      x = SUN.x * side;
    light.radius = Math.max(60, Math.abs(line - x) * 1.35);
    lights.add(x, SUN.y, light, 1, falls ? clamp(2 - way * 1.8) : clamp(way * 4) * clamp(2 - way));
  }

  private gild(part: number, left: number, top: number, width: number, height: number): void {
    const { gold } = this;
    gold.visible = part > 0.01;
    if (!gold.visible) return;
    gold.tint = blend(0xffffff, this.place?.turn.gold ?? 0xffffff, part);
    gold.position.set(left, top);
    gold.width = width;
    gold.height = height;
  }

  /** Of everybody who stands on the shell, away from the sun. */
  private throwShadows(evening: number, falls: boolean): void {
    const { shadows, cast, scene } = this,
      { all } = scene.layers.crowd;
    const rises = this.since < DAWN.shadows && !falls && !scene.calm;
    const part = rises ? 1 - this.since / DAWN.shadows : evening,
      longest = rises ? DAWN.shadow : DUSK.shadow;
    let shown = 0;
    if (part > 0.02)
      for (let i = 0; i < all.length; i++) {
        const { sprite, over } = all[i];
        if (!sprite.visible || over !== 0 || sprite.label === GLOW) continue;
        // Where the light has already gone, or has not got to yet, there are none.
        const lit = rises || falls ? clamp((rises ? sprite.x - this.line : this.line - sprite.x) / 60) : 1;
        if (lit === 0) continue;
        const s = (shadows[shown] ??= addSprite(cast, sprite.texture));
        shown++;
        s.visible = true;
        s.texture = sprite.texture;
        s.anchor.copyFrom(sprite.anchor);
        s.position.copyFrom(sprite.position);
        const long = lerp(0.3, longest, part) * (rises ? -1 : 1),
          high = 0.34;
        s.scale.set(sprite.scale.x, Math.hypot(long, high));
        s.skew.x = Math.atan2(-long, high);
        s.tint = colour(INK);
        s.alpha = 0.46 * lit * Math.min(1, part * 2.4);
      }
    for (let i = shown; i < shadows.length; i++) shadows[i].visible = false;
  }

  /** The light that the night brings behind it. */
  private hang(way: number): void {
    const { curtain } = this,
      colors = this.place?.turn.curtain ?? null;
    if (this.hung !== colors) {
      this.hung = colors;
      this.painting = colors && folds(colors);
      const { texture } = curtain;
      curtain.texture = Texture.EMPTY;
      if (texture !== Texture.EMPTY) texture.destroy(true);
    }
    const painted = this.painting?.next();
    if (painted?.done) {
      curtain.texture = painted.value;
      this.painting = null;
    }
    curtain.visible = way > 0 && way < 1 && curtain.texture !== Texture.EMPTY;
    if (!curtain.visible) return;
    curtain.setSize(FOLDS.wide, FOLDS.high);
    // It wavers as it goes out.
    curtain.alpha = FOLDS.strength * clamp(way * 4) * clamp((1 - way) * 2) * (0.85 + 0.15 * Math.sin(way * 21));
  }

  private grow(dt: number, opens: boolean): void {
    const { stance, scene } = this,
      { assets, fx } = scene,
      art = assets.clip(DANDELION.clip),
      lasts = lengthOf(art.timeline);
    for (let i = 0; i < this.dandelions.length; i++) {
      const one = this.dandelions[i],
        before = one.age;
      if (opens && this.line <= one.x && one.x < this.was) one.age = 0;
      else if (one.age > lasts) continue;
      else one.age += dt * TICK_RATE;
      stance.id = i;
      playOnce(one.figure, art, one.age, one.x, one.y, stance);
      if (before >= DANDELION.lets || one.age < DANDELION.lets) continue;
      for (let n = 0; n < DANDELION.seeds; n++)
        fx.add('px', one.x + rnd(-4, 4), one.y - DANDELION.up + rnd(-4, 4), {
          vx: rnd(-58, -22),
          vy: rnd(-26, -8),
          g: -4,
          life: rnd(1.1, 2.2),
          tint: SEED,
          from: 1,
          to: 0.5,
        });
    }
  }

  /** Whoever waits out there from when the night falls until it ends. */
  private watch(dt: number, falls: boolean): void {
    const { stance, scene } = this,
      { assets, calm, time } = scene;
    this.left = falls ? 0 : this.left + dt * TICK_RATE;
    stance.time = time;
    for (let i = 0; i < this.eyes.length; i++) {
      const { x, y, after } = EYES.places[i],
        one = this.eyes[i];
      stance.id = i;
      if (falls) one.open = !calm && this.since > after;
      if (!one.open || this.night === null) one.figure.hide();
      else if (falls) pose(assets, one.figure, EYES.open, x, y, stance);
      else one.open = playOnce(one.figure, assets.clip(EYES.leave), this.left, x, y, stance);
    }
  }

  /** What the line takes with it. */
  private raise(dt: number, falls: boolean): void {
    for (let left = dt * (falls ? 40 : 60); left > 0; left--) {
      if (Math.random() > left) break;
      const x = this.line + rnd(-14, 40),
        y = rnd(-ARENA_RY, ARENA_RY);
      if (Math.hypot(x / ARENA_RX, y / ARENA_RY) < 1) this.place?.turn.spark(this.scene.fx, x, y, falls);
    }
  }

  /** Whoever is still there is still there: the light only takes a bit of the night from them. */
  private tear({ enemies }: Snapshot): void {
    for (const { x, y } of enemies.values()) {
      if (x < this.line || x >= this.was) continue;
      for (let i = 0; i < TORN; i++)
        this.scene.fx.add('px', x + rnd(-6, 6), y - rnd(2, 14), {
          vx: rnd(-120, -40),
          vy: rnd(-20, 2),
          life: rnd(0.4, 0.8),
          tint: NIGHT[i % 3],
          from: rnd(1.6, 2.4),
          to: 0.3,
          alpha: 0.8,
        });
    }
  }
}
