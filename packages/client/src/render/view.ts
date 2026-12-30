import { RAMPS } from '../art/palette.ts';
import { Application, Container, TilingSprite } from 'pixi.js';
import { ARENA_RY, type EnemyKind } from '@ce/shared';
import { buildAssets, type Assets } from '../art/atlas.ts';
import { PACKS } from '../art/drawing.ts';
import { loadPack } from '../art/packs.ts';
import { Later } from '../download.ts';
import { routeOf } from '../entities/biomes.ts';
import { clipFor, type Act, type Spot } from '../entities/card.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import { aimOf } from '../entities/aim.ts';
import { Beast } from './beast.ts';
import { Enemies } from './enemies.ts';
import { Farm } from './farm.ts';
import { Lanterns } from './lanterns.ts';
import { gameScale, lastSeen, menuCenter, menuScale } from './framing.ts';
import { Fx, rnd } from './fx.ts';
import { Layers, type Scene } from './layers.ts';
import { Lights } from './lights.ts';
import type { FrameData } from './moment.ts';
import { OneShots } from './one-shots.ts';
import { Players } from './players.ts';
import { Shots } from './shots.ts';
import type { Sight } from '../veil.ts';

const [FIRST, ...LATER] = PACKS;

/** The drawings without which there is no game did not arrive. */
export class MissingArt extends Error {}

/** The screen: which part of the world it shows, and in what order everything is drawn. */
export class View {
  readonly app = new Application();
  assets!: Assets;
  private scale = 3;
  /** Where the last frame was drawn from. The same object every time. */
  readonly sight: Sight = { x: 0, y: 0, scale: 3 };
  private shown = { width: 0, height: 0, ratio: 0, inMenu: true };
  /** Prototype of the interface (#149): from the game (0) to the whole beast (1), and where it goes. Null: as always. */
  wide: number | null = null;
  toWide = 1;
  /** Seconds that it takes. */
  glide = 1.5;
  /** Of a scene: what is in the middle of the screen, and how close. */
  shot: { x: number; y: number; scale: number } | null = null;
  menuShift = 0;
  private camX = -160;
  private camY = 0;
  private followX = 0;
  private followY = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly route = routeOf(location.search);
  private readonly root = new Container();
  private readonly layers = new Layers();
  private scene!: Scene;
  private beast!: Beast;
  private farm!: Farm;
  private lanterns!: Lanterns;
  private players!: Players;
  private enemies!: Enemies;
  private shots!: Shots;
  private oneShots!: OneShots;
  /** The drawings that the menu does not need. The game goes on without those that do not come. */
  readonly later = new Later(LATER, async (name, how) => {
    const source = this.assets.add(await loadPack(name, how));
    // To the graphics card now, and not in the first frame of a fight in which one of them is seen.
    this.app.renderer.texture.initSource(source);
  });

  async init(host: HTMLElement): Promise<void> {
    // Asked for at once: the pictures travel while the graphics card gets ready.
    const first = loadPack(FIRST)
      .catch(() => loadPack(FIRST, { again: true }))
      .catch((cause: unknown) => {
        throw new MissingArt('the first drawings did not load', { cause });
      });
    const ready = this.app.init({
      // As a list there is no fallback: Pixi's canvas renderer paints the lights wrong and reports no error.
      preference: ['webgl'],
      background: RAMPS.meadow[2],
      // They bring events, DOM and accessibility for things inside the canvas: 10 kB that nobody uses here.
      skipExtensionImports: true,
      antialias: false,
      autoDensity: true,
      autoStart: false,
      powerPreference: 'high-performance',
    });
    await Promise.all([ready, first]);
    host.append(this.app.canvas);
    this.assets = buildAssets(await first);
    for (const { name } of new Set(this.route?.biomes)) this.assets.add(await loadPack(name));
    this.build();
  }

  private build(): void {
    const { assets, layers } = this;
    const ground = new TilingSprite({ texture: assets.ground, width: 100, height: 100 });
    this.app.stage.addChild(this.root);
    this.root.addChild(ground, layers.world);
    const lights = new Lights(assets, layers, this.app.renderer);
    this.scene = {
      assets,
      layers,
      lights,
      fx: new Fx(assets, layers.fx, lights),
      time: 0,
      frame: 0,
      stage: null,
    };
    this.farm = new Farm(this.scene);
    this.beast = new Beast(this.scene, ground, this.route);
    this.lanterns = new Lanterns(this.scene);
    this.players = new Players(this.scene);
    this.enemies = new Enemies(this.scene);
    this.shots = new Shots(this.scene);
    this.oneShots = new OneShots(this.scene);
  }

  /**
   * Follows the window, the zoom and the monitor it is on. It looks in every frame because not every browser says when
   * the last two change.
   */
  private fits(inMenu: boolean): boolean {
    const { shown } = this;
    return (
      shown.width === innerWidth &&
      shown.height === innerHeight &&
      shown.ratio === devicePixelRatio &&
      shown.inMenu === inMenu
    );
  }

  private fit(inMenu: boolean): void {
    if (this.wide !== null || this.shot) {
      this.fitWide();
      return;
    }
    if (this.fits(inMenu)) return;
    this.shown = { width: innerWidth, height: innerHeight, ratio: devicePixelRatio, inMenu };
    const resolution = Math.min(devicePixelRatio, 2);
    this.app.renderer.resize(innerWidth, innerHeight, resolution);
    this.scale = inMenu ? menuScale(innerWidth, innerHeight) : gameScale(innerWidth, innerHeight, resolution);
    if (this.route?.far) this.scale = Math.max(1, Math.round((innerWidth * resolution) / 1280)) / resolution;
    this.root.scale.set(this.scale);
  }

  private fitWide(): void {
    const resolution = Math.min(devicePixelRatio, 2);
    const { shown } = this;
    if (shown.width !== innerWidth || shown.height !== innerHeight || shown.ratio !== devicePixelRatio) {
      Object.assign(shown, { width: innerWidth, height: innerHeight, ratio: devicePixelRatio });
      this.app.renderer.resize(innerWidth, innerHeight, resolution);
    }
    const near = gameScale(innerWidth, innerHeight, resolution),
      far = menuScale(innerWidth, innerHeight);
    const k = this.eased;
    this.scale = this.shot ? this.shot.scale : near * (far / near) ** k;
    this.root.scale.set(this.scale);
  }
  private get eased(): number {
    const w = this.wide ?? 0;
    return w * w * w * (w * (6 * w - 15) + 10);
  }

  screenToWorld(x: number, y: number): { x: number; y: number } {
    const { world } = this.layers;
    return { x: (x - world.x * this.scale) / this.scale, y: (y - world.y * this.scale) / this.scale };
  }

  /** The game is stopped: the last frame stays on the screen, unless a change of the window has taken it away. */
  keep(f: FrameData | null): void {
    if (!this.fits(!f)) this.render(0, f);
  }

  /** Dibuja un cuadro. Sin datos (menú) solo camina la bestia. */
  render(dt: number, f: FrameData | null): void {
    const { scene } = this,
      { lights, fx } = scene;
    scene.time += dt;
    scene.frame++;
    if (this.wide !== null) {
      const by = this.calm ? 1 : dt / this.glide;
      this.wide =
        this.toWide > this.wide ? Math.min(this.toWide, this.wide + by) : Math.max(this.toWide, this.wide - by);
    }
    this.fit(!f);
    const w = innerWidth / this.scale,
      h = innerHeight / this.scale;
    this.moveCamera(dt, f, w, h);
    lights.begin(dt, f?.b.night ?? false);
    this.beast.draw(dt, f, this.camX, this.camY, w, h);
    this.lanterns.draw();
    if (f) {
      this.farm.drawPlots(f);
      this.players.draw(f);
      this.enemies.draw(f);
      this.shots.draw(f);
    }
    this.oneShots.draw();
    const { x, y } = this.layers.world;
    lights.end(-x, -y, w, h);
    this.sight.x = -x;
    this.sight.y = -y;
    this.sight.scale = this.scale;
    // After the light, so that the night does not hide what there is to pick up.
    if (f) this.farm.drawPickups(f);
    fx.step(dt);
    this.layers.crowd.sort();
    this.app.render();
  }

  /** It follows the player and looks a little towards where they aim, without leaving the beast. */
  private moveCamera(dt: number, f: FrameData | null, w: number, h: number): void {
    const { fx } = this.scene;
    let tx = menuCenter(w),
      ty = 0;
    if (this.route?.far) tx = 46;
    else if (f) {
      tx = f.x + Math.cos(f.aim) * 16;
      ty = f.y + Math.sin(f.aim) * 10;
      const { left, right } = lastSeen(f.x),
        my = Math.max(0, ARENA_RY + 48 - h / 2);
      tx = Math.max(Math.min(0, left + w / 2), Math.min(Math.max(0, right - w / 2), tx));
      ty = Math.max(-my, Math.min(my, ty));
    }
    const k = 1 - Math.exp(-dt * 7);
    if (this.wide !== null && this.wide > 0) {
      // The size of the screen changes while it goes: what counts is where each end of the way would be.
      const e = this.eased,
        far = innerWidth / menuScale(innerWidth, innerHeight);
      this.followX += (tx - this.followX) * k;
      this.followY += (ty - this.followY) * k;
      if (!f) this.followX = this.followY = 0;
      this.camX = this.followX * (1 - e) + (menuCenter(far) + this.menuShift) * e;
      this.camY = this.followY * (1 - e);
    } else {
      this.camX += (tx - this.camX) * k;
      this.camY += (ty - this.camY) * k;
      this.followX = this.camX;
      this.followY = this.camY;
    }
    if (this.shot) {
      this.camX = this.shot.x;
      this.camY = this.shot.y;
    }
    fx.shake = Math.max(0, fx.shake - dt * 22);
    const sx = this.calm ? 0 : rnd(-1, 1) * fx.shake,
      sy = this.calm ? 0 : rnd(-1, 1) * fx.shake;
    this.layers.world.position.set(this.snap(w / 2 - this.camX + sx), this.snap(h / 2 - this.camY + sy));
  }

  private snap(n: number): number {
    return Math.round(n * this.scale) / this.scale;
  }

  /** What is seen of something that happens there. */
  show(act: Act & { spots?: readonly Spot[] }, x: number, y: number, a: number, guess = 0): void {
    const { fx } = this.scene,
      { show, beast, spots } = act,
      clip = clipFor(act, a);
    fx.guess = guess;
    show?.(fx, x, y, a);
    fx.guess = 0;
    if (clip) {
      const art = this.assets.clip(clip);
      if (!spots) this.oneShots.add(art, x, y, { guess });
      for (const { ahead, turn, up, after } of spots ?? []) {
        const angle = aimOf(a) + turn;
        this.oneShots.add(art, x + Math.cos(angle) * ahead, y + Math.sin(angle) * ahead, { lift: up, after, guess });
      }
    }
    if (beast) this.beast.react(beast);
  }

  /** Takes away what is left of what was shown for that input: the server says that it did not happen. */
  undo(guess: number): void {
    this.scene.fx.undo(guess);
    this.oneShots.undo(guess);
  }

  /** The drawing of a death takes the place of its enemy as it was last seen, on the same frame that takes it away. */
  showDeath(kind: EnemyKind, x: number, y: number): void {
    const { show, clip } = ENEMY_CARDS[kind].death;
    show?.(this.scene.fx, x, y, kind);
    if (!clip) return;
    const { feet, lift, flip } = this.enemies.last(kind, x, y);
    this.oneShots.add(this.assets.clip(clip), feet.x, feet.y, { flip, lift });
  }

  /** That enemy has just come into the game. It must be drawn in the next frame. */
  enemyBorn(id: number): void {
    this.enemies.born(id);
  }

  /** A blow landed on an enemy of that kind, there. */
  enemyStruck(kind: EnemyKind, x: number, y: number): void {
    this.enemies.struck(kind, x, y);
  }

  /** Beds that were not there open, from that one on. */
  bedsOpen(first: number): void {
    this.farm.open(first);
  }

  playerStruck(id: number): void {
    this.players.struck(id);
  }

  get stage(): Scene['stage'] {
    return this.scene.stage;
  }
  set stage(stage: Scene['stage']) {
    this.scene.stage = stage;
  }
  quake(strength: number): void {
    this.scene.fx.jolt(strength);
  }
  hurtShake(): void {
    this.scene.fx.jolt(4);
  }
}
