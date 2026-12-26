import { Application, Container, TilingSprite } from 'pixi.js';
import { ARENA_RX, ARENA_RY } from '@ce/shared';
import { buildAssets, type Assets } from '../art/atlas.ts';
import type { Act } from '../entities/card.ts';
import { Beast } from './beast.ts';
import { Enemies } from './enemies.ts';
import { Farm } from './farm.ts';
import { Fx, rnd } from './fx.ts';
import { Layers, type Scene } from './layers.ts';
import { Lights } from './lights.ts';
import type { FrameData } from './moment.ts';
import { Players } from './players.ts';
import { Shots } from './shots.ts';

/** The screen: which part of the world it shows, and in what order everything is drawn. */
export class View {
  readonly app = new Application();
  assets!: Assets;
  private scale = 3;
  private inMenu = true;
  private camX = -160;
  private camY = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly root = new Container();
  private readonly layers = new Layers();
  private scene!: Scene;
  private beast!: Beast;
  private farm!: Farm;
  private players!: Players;
  private enemies!: Enemies;
  private shots!: Shots;

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({
      // As a list there is no fallback: Pixi's canvas renderer paints the lights wrong and reports no error.
      preference: ['webgl'],
      background: '#5f7550',
      antialias: false,
      resizeTo: window,
      resolution: Math.min(devicePixelRatio, 2),
      autoDensity: true,
      autoStart: false,
      powerPreference: 'high-performance',
    });
    host.append(this.app.canvas);
    this.assets = buildAssets();
    this.build();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  private build(): void {
    const { assets, layers } = this;
    const ground = new TilingSprite({ texture: assets.ground, width: 100, height: 100 });
    this.app.stage.addChild(this.root);
    this.root.addChild(ground, layers.world);
    this.scene = {
      assets,
      layers,
      lights: new Lights(assets, layers),
      fx: new Fx(assets, layers.fx),
      time: 0,
      frame: 0,
    };
    this.farm = new Farm(this.scene);
    this.beast = new Beast(this.scene, ground);
    this.players = new Players(this.scene);
    this.enemies = new Enemies(this.scene);
    this.shots = new Shots(this.scene);
  }

  private resize(): void {
    const dpr = this.app.renderer.resolution;
    // Escala entera en píxeles físicos: el pixel art no se deforma.
    // En el menú se aleja para que se vea la bestia entera.
    this.scale = this.inMenu
      ? Math.min(innerWidth / 1150, innerHeight / 520)
      : Math.max(1, Math.round((innerHeight * dpr) / 330)) / dpr;
    this.root.scale.set(this.scale);
  }

  screenToWorld(x: number, y: number): { x: number; y: number } {
    const { world } = this.layers;
    return { x: (x - world.x * this.scale) / this.scale, y: (y - world.y * this.scale) / this.scale };
  }

  /** Dibuja un cuadro. Sin datos (menú) solo camina la bestia. */
  render(dt: number, f: FrameData | null): void {
    const { scene } = this,
      { lights, fx } = scene;
    scene.time += dt;
    scene.frame++;
    if (this.inMenu !== !f) {
      this.inMenu = !f;
      this.resize();
    }
    const w = innerWidth / this.scale,
      h = innerHeight / this.scale;
    this.moveCamera(dt, f, w, h);
    lights.begin(dt, f?.b.night ?? false, this.camX, this.camY, w, h);
    this.beast.draw(dt, f ? f.b.walk : 1, this.camY, w, h);
    if (f) {
      this.farm.drawPlots(f);
      this.players.draw(f);
      this.enemies.draw(f);
      this.shots.draw(f);
      this.farm.drawPickups(f);
    }
    lights.end();
    fx.step(dt);
    this.app.render();
  }

  /** It follows the player and looks a little towards where they aim, without leaving the beast. */
  private moveCamera(dt: number, f: FrameData | null, w: number, h: number): void {
    const { fx } = this.scene;
    let tx = -w * 0.17,
      ty = 0;
    if (f) {
      tx = f.x + Math.cos(f.aim) * 16;
      ty = f.y + Math.sin(f.aim) * 10;
      const mx = Math.max(0, ARENA_RX + 70 - w / 2),
        my = Math.max(0, ARENA_RY + 48 - h / 2);
      tx = Math.max(-mx, Math.min(mx, tx));
      ty = Math.max(-my, Math.min(my, ty));
    }
    const k = 1 - Math.exp(-dt * 7);
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    fx.shake = Math.max(0, fx.shake - dt * 22);
    const sx = this.calm ? 0 : rnd(-1, 1) * fx.shake,
      sy = this.calm ? 0 : rnd(-1, 1) * fx.shake;
    this.layers.world.position.set(this.snap(w / 2 - this.camX + sx), this.snap(h / 2 - this.camY + sy));
  }

  private snap(n: number): number {
    return Math.round(n * this.scale) / this.scale;
  }

  /** What is seen of something that happens there. */
  show({ show }: Act, x: number, y: number, a: number): void {
    show?.(this.scene.fx, x, y, a);
  }

  hurtShake(): void {
    this.scene.fx.jolt(4);
  }
}
