import { RAMPS } from '../art/palette.ts';
import { Application, Container } from 'pixi.js';
import { ARENA_RX, ARENA_RY, ENEMIES, Leg, Phase, type EnemyKind, type ShellStats } from '@ce/shared';
import { buildAssets, type Assets } from '../art/atlas.ts';
import { PACKS } from '../art/drawing.ts';
import { loadPack } from '../art/packs.ts';
import { Later } from '../download.ts';
import { clipFor, type Act, type Spot } from '../entities/card.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import { aimOf } from '../entities/aim.ts';
import { NEW_LAND } from '../entities/beast.ts';
import { skyOf } from '../entities/pass.ts';
import { WAKING } from '../entities/waking.ts';
import { play, surround } from '../sound/audio.ts';
import { Beast } from './beast.ts';
import { Outing, WHOLE, farScale } from './camera.ts';
import type * as BossPart from '../parts/boss.ts';
import type * as LandsPart from '../parts/lands.ts';
import type * as PassPart from '../parts/pass.ts';
import type * as WakingPart from '../parts/waking.ts';
import type { Countries } from './countries.ts';
import { Enemies } from './enemies.ts';
import { Farm } from './farm.ts';
import { Lanterns } from './lanterns.ts';
import { cheerPlace, gameScale, lastSeen, menuCenter, menuScale, type Rect } from './framing.ts';
import { Fx, rnd } from './fx.ts';
import { Layers, type Scene } from './layers.ts';
import { Lights } from './lights.ts';
import { meadowGround } from './meadow.ts';
import type { FrameData } from './moment.ts';
import { OneShots } from './one-shots.ts';
import { Players } from './players.ts';
import { Scenery } from './scenery.ts';
import { Shots } from './shots.ts';
import type { Works } from './works.ts';
import type { Sight } from '../veil.ts';

const [FIRST, ...LATER] = PACKS;

/** The drawings without which there is no game did not arrive. */
export class MissingArt extends Error {}

/** The screen: which part of the world it shows, and in what order everything is drawn. */
export class View {
  readonly app = new Application();
  assets!: Assets;
  private scale = 3;
  /** What it would be without moving away, and from the furthest. */
  private readonly scales = { near: 3, far: 3 };
  private readonly outing = new Outing();
  /** Where the last frame was drawn from. The same object every time. */
  readonly sight: Sight = { x: 0, y: 0, scale: 3 };
  /** The same, as the part of the world that it is. */
  private readonly window: Rect = { left: 0, top: 0, width: 0, height: 0 };
  private shown = { width: 0, height: 0, ratio: 0, inMenu: true };
  /** The part of the world on the screen. The same object every time. */
  private readonly frame = { x: -160, y: 0, width: 0, height: 0 };
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly root = new Container();
  private readonly layers = new Layers();
  private scene!: Scene;
  /** The biomes, which are asked for when the beast gets to each one. Null until their code arrives. */
  countries: Countries | null = null;
  private scenery!: Scenery;
  private beast!: Beast;
  private farm!: Farm;
  private lanterns!: Lanterns;
  /** Null until its part of the code arrives: a game starts with nothing built. */
  private works: Works | null = null;
  /** The last that is known of it, for when they arrive. */
  private shell: ShellStats | null = null;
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
    this.build();
  }

  private build(): void {
    const { assets, layers } = this;
    const { renderer } = this.app;
    const ground = meadowGround(assets);
    this.app.stage.addChild(this.root);
    this.root.addChild(ground, layers.world);
    const lights = new Lights(assets, layers, renderer);
    this.scene = {
      assets,
      layers,
      lights,
      fx: new Fx(assets, layers.fx, lights),
      calm: this.calm,
      time: 0,
      frame: 0,
    };
    this.scene.fx.calm = this.calm;
    this.scenery = new Scenery(this.scene, ground);
    this.farm = new Farm(this.scene, this.scenery);
    this.beast = new Beast(this.scene, this.scenery);
    this.lanterns = new Lanterns(this.scene);
    this.players = new Players(this.scene, this.scenery);
    this.enemies = new Enemies(this.scene);
    this.shots = new Shots(this.scene);
    this.oneShots = new OneShots(this.scene);
  }

  addLands({ Lands, Works }: typeof LandsPart): void {
    this.countries = Lands.open(this.scene, this.scenery, this.app.renderer);
    this.works = new Works(this.scene);
    if (this.shell) this.works.build(this.shell, false);
  }
  addWaking({ Waking }: typeof WakingPart): void {
    this.farm.surround(new Waking(this.scene));
  }
  addBosses({ Bosses }: typeof BossPart): void {
    this.enemies.bosses = new Bosses(this.scene);
  }
  addPass({ Pass }: typeof PassPart): void {
    this.beast.pass = new Pass(this.scene, this.beast.mountains, this.calm);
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
    if (this.fits(inMenu)) return;
    this.shown = { width: innerWidth, height: innerHeight, ratio: devicePixelRatio, inMenu };
    const resolution = Math.min(devicePixelRatio, 2);
    this.app.renderer.resize(innerWidth, innerHeight, resolution);
    const { scales } = this;
    scales.near = inMenu ? menuScale(innerWidth, innerHeight) : gameScale(innerWidth, innerHeight, resolution);
    scales.far = inMenu ? scales.near : farScale(innerWidth, innerHeight, resolution);
  }

  /** `away`: how far the camera is, from 0 to 1. */
  private zoom(away: number): void {
    const { near, far } = this.scales;
    this.scale = near * (far / near) ** away;
    this.root.scale.set(this.scale);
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
    this.fit(!f);
    const away = this.outing.step(dt, f !== null && this.scenery.crosses);
    this.zoom(away);
    const w = innerWidth / this.scale,
      h = innerHeight / this.scale;
    this.moveCamera(dt, f, w, h, away);
    lights.begin(dt, f?.b.night ?? false, skyOf(f?.b ?? null, this.scenery.last) ?? this.scenery.sky);
    this.frame.width = w;
    this.frame.height = h;
    this.beast.draw(dt, f, this.frame);
    surround(f && this.scenery.ambienceAt(f.x));
    if (this.scenery.begins) {
      play(NEW_LAND.sound);
      if (!this.calm) this.outing.start();
    }
    this.lanterns.draw();
    this.works?.draw(f);
    if (f) {
      this.farm.drawPlots(f);
      this.players.draw(f);
      this.enemies.draw(f);
      this.shots.draw(f);
    }
    this.oneShots.draw();
    const { x, y } = this.layers.world;
    const { window } = this;
    window.left = -x;
    window.top = -y;
    window.width = w;
    window.height = h;
    if (f) this.farm.waking?.drawSigns(f, window);
    lights.end(-x, -y, w, h);
    this.sight.x = -x;
    this.sight.y = -y;
    this.sight.scale = this.scale;
    // After the light, so that the night does not hide what there is to pick up.
    if (f) this.farm.drawPickups(f);
    fx.step(dt);
    this.layers.crowd.sort();
    this.layers.low.sort();
    this.app.render();
  }

  /** It follows the player and looks a little towards where they aim, without leaving the beast. */
  private moveCamera(dt: number, f: FrameData | null, w: number, h: number, away: number): void {
    const { fx } = this.scene;
    let tx = menuCenter(w),
      ty = 0,
      follows = 7;
    if (f) {
      tx = f.x + Math.cos(f.aim) * 16;
      ty = f.y + Math.sin(f.aim) * 10;
      const { left, right } = lastSeen(f.x),
        my = Math.max(0, ARENA_RY + 48 - h / 2);
      tx = Math.max(Math.min(0, left + w / 2), Math.min(Math.max(0, right - w / 2), tx));
      ty = Math.max(-my, Math.min(my, ty));
      tx += (WHOLE.x - tx) * away;
      ty -= ty * away;
      // First at the one that falls. Then the sun comes up ahead of the beast, and everybody looks at it.
      if (f.b.phase === Phase.Won && f.b.leg === Leg.LastNight && !this.calm) {
        const fallen = this.enemies.bosses?.fallen();
        tx = fallen ? fallen.x : Math.max(0, lastSeen(ARENA_RX).right - w / 2);
        ty = fallen ? fallen.y : 0;
        follows = fallen ? 3 : 1.6;
      }
    }
    const k = 1 - Math.exp(-dt * follows);
    this.frame.x += (tx - this.frame.x) * k;
    this.frame.y += (ty - this.frame.y) * k;
    fx.shake = Math.max(0, fx.shake - dt * 22);
    const sx = this.calm ? 0 : rnd(-1, 1) * fx.shake,
      sy = this.calm ? 0 : rnd(-1, 1) * fx.shake;
    this.layers.world.position.set(this.snap(w / 2 - this.frame.x + sx), this.snap(h / 2 - this.frame.y + sy));
  }

  private snap(n: number): number {
    return Math.round(n * this.scale) / this.scale;
  }

  /** What is seen of something that happens there. */
  show(act: Act & { spots?: readonly Spot[] }, x: number, y: number, a: number, guess = 0): void {
    const { fx } = this.scene,
      { show, beast, spots, ring } = act,
      clip = clipFor(act, a);
    fx.guess = guess;
    show?.(fx, x, y, a);
    fx.guess = 0;
    if (ring && !this.calm) this.oneShots.add(this.assets.clip(ring), x, y, { guess });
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

  /** This player got there just in time. It comes out of the ground and goes over the plant, and over them if they are behind. */
  cheer(plot: { x: number; y: number }, y: number): void {
    const at = cheerPlace(this.window, plot.x, Math.min(plot.y, y)),
      feet = plot.y + 1;
    this.oneShots.add(this.assets.clip(WAKING.cheer), at.x, feet, { lift: feet - at.y });
  }

  /**
   * Takes away what is left of what was shown for that input: the server says that it did not happen. Without a number,
   * all that plays once: what comes next is another game.
   */
  undo(guess?: number): void {
    this.scene.fx.undo(guess);
    this.oneShots.undo(guess);
  }

  /** The drawing of a death takes the place of its enemy as it was last seen, on the same frame that takes it away. */
  showDeath(kind: EnemyKind, x: number, y: number): void {
    const { show, clip } = ENEMY_CARDS[kind].death;
    show?.(this.scene.fx, x, y, kind);
    if (!clip) return;
    const { feet, lift, flip } = this.enemies.last(kind, x, y);
    const boss = ENEMIES[kind].family === 'boss';
    if (boss) this.enemies.bosses?.falls(feet.x, feet.y);
    // She turns to the light, which comes from ahead.
    this.oneShots.add(this.assets.clip(clip), feet.x, feet.y, { flip: boss ? 1 : flip, lift });
  }

  /** That enemy has just come into the game. It must be drawn in the next frame. */
  enemyBorn(id: number): void {
    this.enemies.born(id);
  }

  /** A blow landed on an enemy of that kind, there. */
  enemyStruck(kind: EnemyKind, x: number, y: number): void {
    this.enemies.struck(kind, x, y);
  }

  /** What the team has for the shell. `now`: it has just been chosen, and everybody sees how it is built. */
  raise(shell: ShellStats, now: boolean): void {
    this.shell = shell;
    this.works?.build(shell, now);
  }

  /** Beds that were not there open, from that one on. */
  bedsOpen(first: number): void {
    this.farm.open(first);
  }

  playerStruck(id: number): void {
    this.players.struck(id);
  }

  hurtShake(): void {
    this.scene.fx.jolt(4);
  }
}
