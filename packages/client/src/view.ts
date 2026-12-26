import { Application, Container, Sprite, TilingSprite } from 'pixi.js';
import {
  ARENA_RX,
  ARENA_RY,
  CHILI_CONE,
  ENEMIES,
  EnemyKind,
  Ev,
  MOUTH,
  PLOTS,
  SLAM_RADIUS,
  Shot,
  Stage,
  type GameEvent,
  type PlayerView,
  type Snapshot,
} from '@ce/shared';
import { ART_A, NIGHT_MODE, Night, POSTS, directionA, spikeTextures } from './night.ts';
import { Particles, lerp, rnd } from './particles.ts';
import { PLAYER_COLORS, SHELL_H, SHELL_W, buildAssets, type Assets } from './art.ts';

interface Actor {
  body: Sprite;
  shadow: Sprite;
  /** SPIKE: only in ?luz=fina. */
  cast: Sprite | null;
  bar: Sprite;
  ring: Sprite;
  seen: number;
  lastX: number;
  flip: number;
}
interface Prop {
  s: Sprite;
  speed: number;
}

export interface Ghost {
  kind: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface FrameData {
  a: Snapshot;
  b: Snapshot;
  /** 0..1 entre a y b */
  t: number;
  me: number;
  x: number;
  y: number;
  aim: number;
  ghosts: readonly Ghost[];
  hintPlot: number;
}

const ENEMY_SPRITE = ['tick', 'wasp', 'locust', 'corn', 'chili', 'pumpkin'];
const SHOT_SPRITE = ['pebble', 'kernel', 'bomb', 'spit', 'kernel'];
const NEW_NIGHT = NIGHT_MODE !== 'hoy';
/** Shimmer test: a light that breathes. */
const PULSE = new URLSearchParams(location.search).has('pulso');
const colorNumber = (h: string): number => parseInt(h.slice(1), 16);

export class View {
  readonly app = new Application();
  assets!: Assets;
  private scale = 3;
  private inMenu = true;
  private camX = -160;
  private camY = 0;
  private shake = 0;
  private time = 0;
  private walkPhase = 0;
  private dark = 0;
  private frameId = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  private readonly root = new Container();
  private readonly world = new Container();
  private readonly shadows = new Container();
  private readonly bodies = new Container({ sortableChildren: true });
  private readonly shotLayer = new Container();
  private readonly fxLayer = new Container();
  private readonly lights = new Container();
  private readonly overlay = new Container();
  private readonly floor = new Container();
  /** Warnings and rings: above the light and under the characters. */
  private readonly marks = new Container();
  private readonly nights = new Night();
  private spike!: ReturnType<typeof spikeTextures>;
  /** What stands on the floor this frame and takes its light from around its feet. */
  private readonly standing: { s: Sprite; x: number; y: number; base: number }[] = [];
  private ground!: TilingSprite;
  private night!: Sprite;
  private head!: Sprite;
  private heart!: Sprite;
  private readonly legs: Sprite[] = [];
  private readonly props: Prop[] = [];
  private readonly soils: Sprite[] = [];
  private readonly plants: Sprite[] = [];
  private readonly glows: Sprite[] = [];
  private arrow!: Sprite;
  private marker!: Sprite;
  private readonly players = new Map<number, Actor>();
  private readonly enemies = new Map<number, Actor>();
  private readonly shots: Sprite[] = [];
  private readonly pickups: Sprite[] = [];
  private readonly particles = new Particles(this.fxLayer, (name) => this.assets.sprite(name));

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
    this.assets = ART_A ? await directionA(buildAssets()) : buildAssets();
    this.build();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  private sprite(name: string, parent: Container, ax = 0.5, ay = 0.5): Sprite {
    const s = new Sprite(this.assets.sprite(name));
    s.anchor.set(ax, ay);
    parent.addChild(s);
    return s;
  }

  private build(): void {
    const A = this.assets;
    this.app.stage.addChild(this.root);
    this.ground = new TilingSprite({ texture: A.ground, width: 100, height: 100 });
    this.root.addChild(this.ground, this.world, this.overlay);

    this.spike = spikeTextures(SLAM_RADIUS);
    const floor = NEW_NIGHT ? this.floor : this.world;
    if (NEW_NIGHT) this.world.addChild(this.floor);
    const scenery = new Container();
    floor.addChild(scenery);
    for (let i = 0; i < 34; i++) {
      const s = this.sprite(i % 3 ? 'tree' : 'rock', scenery, 0.5, 1);
      s.position.set(rnd(-620, 620), rnd(-330, 330));
      s.tint = 0xa9b8a0;
      this.props.push({ s, speed: 1 });
    }
    for (const [x, y] of [
      [-190, -1],
      [180, -1],
      [-190, 1],
      [180, 1],
    ]) {
      const leg = new Sprite(A.leg);
      leg.anchor.set(0.5);
      leg.position.set(x, y * (ARENA_RY + 26));
      floor.addChild(leg);
      this.legs.push(leg);
    }
    this.head = new Sprite(A.head);
    this.head.anchor.set(0, 0.5);
    const tail = new Sprite(A.leg);
    tail.anchor.set(0.5);
    tail.scale.set(0.8, 0.4);
    tail.position.set(-ARENA_RX - 34, 0);
    const shell = new Sprite(A.shell);
    shell.position.set(-SHELL_W / 2, -(SHELL_H - 24) / 2);
    if (ART_A) shell.position.set(-330, -203);
    floor.addChild(this.head, tail, shell);

    const soilLayer = new Container();
    if (NEW_NIGHT) {
      floor.addChild(soilLayer, this.shadows);
      this.world.addChild(this.nights.layer, this.marks, this.bodies, this.shotLayer);
      for (const [x, y] of POSTS) {
        const post = new Sprite(this.spike.post);
        post.anchor.set(0.3, 1);
        post.position.set(x, y);
        post.zIndex = y;
        this.bodies.addChild(post);
      }
    } else floor.addChild(soilLayer, this.shadows, this.bodies, this.shotLayer);
    for (const p of PLOTS) {
      const soil = this.sprite('soilDry', soilLayer);
      soil.position.set(p.x, p.y);
      this.soils.push(soil);
      soil.visible = !ART_A;
      const plant = this.sprite('sprout0', this.bodies, 0.5, 1);
      plant.position.set(p.x, p.y + 6);
      plant.zIndex = p.y + 5;
      plant.visible = false;
      this.plants.push(plant);
    }
    this.marker = this.sprite('ring', NEW_NIGHT ? this.marks : soilLayer);
    this.marker.scale.set(0.28);
    this.heart = this.sprite('heart', this.bodies, 0.5, 0.8);
    this.heart.zIndex = 4;
    this.arrow = this.sprite('arrow', this.shotLayer);

    this.night = this.sprite('px', this.world);
    this.night.tint = 0x17103f;
    this.lights.blendMode = 'add';
    this.world.addChild(this.lights, this.fxLayer);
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
    return { x: (x - this.world.x * this.scale) / this.scale, y: (y - this.world.y * this.scale) / this.scale };
  }

  /** Dibuja un cuadro. Sin datos (menú) solo camina la bestia. */
  render(dt: number, f: FrameData | null): void {
    this.time += dt;
    this.frameId++;
    if (this.inMenu !== !f) {
      this.inMenu = !f;
      this.resize();
    }
    const w = innerWidth / this.scale,
      h = innerHeight / this.scale;
    const walk = f ? f.b.walk : 1;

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
    this.shake = Math.max(0, this.shake - dt * 22);
    const sx = this.calm ? 0 : rnd(-1, 1) * this.shake,
      sy = this.calm ? 0 : rnd(-1, 1) * this.shake;
    const snap = (n: number): number => Math.round(n * this.scale) / this.scale;
    this.world.position.set(snap(w / 2 - this.camX + sx), snap(h / 2 - this.camY + sy));

    this.stepBeast(dt, walk, w, h);
    this.dark += ((f?.b.night ? 0.56 : 0) - this.dark) * (1 - Math.exp(-dt * 1.6));
    this.night.position.set(this.camX, this.camY);
    this.night.width = w + 40;
    this.night.height = h + 40;
    this.night.alpha = NEW_NIGHT ? 0 : this.dark;
    this.standing.length = 0;
    this.nights.begin(dt, f?.b.night ?? false);

    let glow = 0;
    const light = (x: number, y: number, size: number, tint: number, alpha: number): void => {
      if (NEW_NIGHT || alpha < 0.02) return;
      const s = this.glows[glow] ?? (this.glows[glow] = this.sprite('glow', this.lights));
      glow++;
      s.visible = true;
      s.position.set(x, y);
      s.scale.set(size / 64);
      s.tint = tint;
      s.alpha = alpha;
    };
    const beat = 1 + Math.max(0, Math.sin(this.time * 4)) ** 6 * 0.09;
    this.heart.scale.set(beat, 2 - beat);
    light(0, -4, 78 * beat, 0xff6a50, 0.12 + this.dark * 0.7);

    if (NEW_NIGHT) {
      this.nights.add(0, -8, PULSE ? 150 * (1 + Math.sin(this.time * 4) * 0.06) : 150, 0xff9678, 1);
      for (const [x, y] of POSTS) this.nights.add(x + 4, y - 18, 74, 0xffcd78, 0.95);
      this.standing.push({ s: this.heart, x: 0, y: 4, base: 0xffffff });
    }
    if (f) this.drawGame(f, light);
    else {
      this.arrow.visible = false;
      this.marker.visible = false;
    }

    for (let i = glow; i < this.glows.length; i++) this.glows[i].visible = false;
    this.particles.step(dt);
    if (NEW_NIGHT) this.lightNight(w, h);
    this.app.render();
  }

  private lightNight(w: number, h: number): void {
    const n = this.nights;
    for (const { s, x, y, base } of this.standing) s.tint = n.tintAt(x, y, base);
    if (NIGHT_MODE === 'barata') {
      const [r, g, b] = n.ambient;
      this.ground.tint = this.floor.tint = [r, g, b];
    }
    if (NIGHT_MODE === 'fina')
      for (const map of [this.players, this.enemies])
        for (const a of map.values()) {
          a.cast ??= this.sprite('shadow', this.shadows, 0.12, 0.5);
          n.cast(a.cast, a.shadow);
        }
    n.finish(this.app.renderer, -this.world.x, -this.world.y, w, h);
  }

  private stepBeast(dt: number, walk: number, w: number, h: number): void {
    this.walkPhase += dt * walk * 1.7;
    const v = walk * 34 * dt;
    this.ground.width = w + 2;
    this.ground.height = h + 2;
    this.ground.tilePosition.set(this.ground.tilePosition.x - v, 0);
    this.ground.tilePosition.y = -this.camY;
    this.legs.forEach((leg, i) => {
      const p = this.walkPhase + (i === 0 || i === 3 ? 0 : Math.PI);
      leg.x = (i % 2 ? 180 : -190) + Math.cos(p) * 24;
      leg.scale.set(1 + Math.max(0, Math.sin(p)) * 0.07);
    });
    this.head.position.set(ARENA_RX - 4 + Math.sin(this.walkPhase * 2) * 3, Math.sin(this.walkPhase) * 4);
    for (const p of this.props) {
      p.s.x -= v;
      if (p.s.x < -620) {
        p.s.x += 1240;
        p.s.y = rnd(-330, 330);
      }
    }
  }

  private actor(map: Map<number, Actor>, id: number, texture: string): Actor {
    let a = map.get(id);
    if (!a) {
      a = {
        body: this.sprite(texture, this.bodies, 0.5, 1),
        shadow: this.sprite('shadow', this.shadows),
        bar: this.sprite('px', this.fxLayer, 0, 0.5),
        ring: this.sprite('ring', NEW_NIGHT ? this.marks : this.shadows),
        cast: null,
        seen: 0,
        lastX: 0,
        flip: 1,
      };
      a.shadow.alpha = 0.35;
      a.ring.visible = false;
      a.bar.visible = false;
      map.set(id, a);
    }
    a.seen = this.frameId;
    return a;
  }

  private sweep(map: Map<number, Actor>): void {
    for (const [id, a] of map) {
      if (a.seen === this.frameId) continue;
      a.body.destroy();
      a.shadow.destroy();
      a.cast?.destroy();
      a.bar.destroy();
      a.ring.destroy();
      map.delete(id);
    }
  }

  private drawGame(
    f: FrameData,
    light: (x: number, y: number, size: number, tint: number, alpha: number) => void,
  ): void {
    const { a, b, t } = f,
      T = this.time;

    for (let i = 0; i < PLOTS.length; i++) {
      const p = b.plots[i],
        plant = this.plants[i];
      this.soils[i].texture = this.assets.sprite(p.stage >= Stage.Growing ? 'soilWet' : 'soilDry');
      plant.visible = p.stage !== Stage.Empty;
      if (!plant.visible) continue;
      const ripe = p.stage >= Stage.Ripe;
      plant.texture = this.assets.sprite(
        ripe ? `ripe${p.crop}` : p.stage === Stage.Growing && p.progress > 0.45 ? 'sprout1' : 'sprout0',
      );
      const angry = p.stage === Stage.Restless;
      plant.x = PLOTS[i].x + (angry ? Math.sin(T * 45 + i) * (1 + p.progress * 1.5) : 0);
      plant.rotation = angry ? Math.sin(T * 30 + i) * 0.16 : Math.sin(T * 1.8 + i) * 0.04;
      plant.scale.set(1, ripe ? 1 + Math.sin(T * 4 + i) * 0.06 : 1);
      plant.tint = angry && Math.sin(T * 16) > 0 ? 0xff7d6b : 0xffffff;
      if (NEW_NIGHT) this.standing.push({ s: plant, x: PLOTS[i].x, y: PLOTS[i].y, base: plant.tint });
      if (ripe) light(PLOTS[i].x, PLOTS[i].y - 4, angry ? 26 : 18, angry ? 0xff4030 : 0xffe28a, angry ? 0.5 : 0.22);
    }
    this.marker.visible = f.hintPlot >= 0;
    if (f.hintPlot >= 0) {
      this.marker.position.set(PLOTS[f.hintPlot].x, PLOTS[f.hintPlot].y);
      this.marker.alpha = 0.55 + Math.sin(T * 6) * 0.25;
    }

    for (const p of b.players) {
      const o = a.players.find((q) => q.id === p.id) ?? p;
      const mine = p.id === f.me;
      this.drawPlayer(p, mine ? f.x : lerp(o.x, p.x, t), mine ? f.y : lerp(o.y, p.y, t), mine ? f.aim : p.aim, light);
    }
    this.sweep(this.players);

    const me = b.players.find((p) => p.id === f.me);
    this.arrow.visible = !!me && !me.downed;
    this.arrow.position.set(f.x + Math.cos(f.aim) * 17, f.y - 5 + Math.sin(f.aim) * 17);
    this.arrow.rotation = f.aim;

    for (const e of b.enemies.values()) {
      const o = a.enemies.get(e.id) ?? e;
      const x = lerp(o.x, e.x, t),
        y = lerp(o.y, e.y, t);
      const s = this.actor(this.enemies, e.id, ENEMY_SPRITE[e.kind]);
      const flying = e.kind === EnemyKind.Wasp,
        lift = flying ? 13 + Math.sin(T * 5 + e.id) * 2 : 0;
      if (Math.abs(x - s.lastX) > 0.15) s.flip = x < s.lastX ? -1 : 1;
      s.lastX = x;
      const jitter = e.windup ? Math.sin(T * 60) * 1.3 : 0;
      const hop = Math.sin(T * 11 + e.id);
      s.body.position.set(x + jitter, y + 5 - lift);
      s.body.zIndex = y;
      s.body.scale.set(s.flip * (e.windup ? 1.12 : 1 - hop * 0.05), e.windup ? 0.88 : 1 + hop * 0.06);
      s.body.rotation = e.charging ? s.flip * 0.4 : hop * 0.05;
      s.body.tint = e.hurt ? 0xff8a80 : e.windup ? 0xffd0a0 : 0xffffff;
      s.shadow.position.set(x, y + 5);
      s.shadow.scale.set(ENEMIES[e.kind].radius / 9);
      s.bar.visible = e.hp < 1;
      s.bar.position.set(x - 8, y - s.body.height - lift + 1);
      s.bar.scale.set((16 * e.hp) / 4, 0.5);
      s.bar.tint = 0xe5483f;
      s.ring.visible = e.kind === EnemyKind.Pumpkin && e.windup;
      if (s.ring.visible) {
        s.ring.position.set(x, y);
        s.ring.scale.set(SLAM_RADIUS / 50);
        s.ring.tint = 0xff4030;
      }
      if (NEW_NIGHT) {
        this.standing.push({ s: s.body, x, y, base: s.body.tint });
        if (e.kind === EnemyKind.Chili) this.nights.add(x, y - 6, 52, 0xff8c46, 0.7);
        else if (e.kind >= EnemyKind.Corn) this.nights.add(x, y - 6, 46, 0xffbe5a, 0.6);
        if (e.burning) this.nights.add(x, y, 40, 0xff8030, 0.8);
        if (s.ring.visible) {
          s.ring.texture = this.spike.slam;
          s.ring.scale.set(1);
          s.ring.tint = 0xffffff;
        }
      }
      if (e.burning) {
        light(x, y - 5, 30, 0xff8030, 0.5);
        if (Math.random() < 0.25) this.particles.puff(x, y - 6, 0xffa030, 1, 16);
      } else if (e.kind >= EnemyKind.Corn) light(x, y - 6, 28, 0xff5040, this.dark * 0.7);
    }
    this.sweep(this.enemies);

    let n = 0;
    const shot = (kind: number, x: number, y: number, life: number): void => {
      const s = this.shots[n] ?? (this.shots[n] = this.sprite('pebble', this.shotLayer));
      n++;
      s.visible = true;
      s.texture = this.assets.sprite(SHOT_SPRITE[kind]);
      s.position.set(x, y - 5 - (kind === Shot.Bomb ? Math.sin((Math.min(16, life) / 16) * Math.PI) * 26 : 0));
      s.rotation = kind === Shot.Bomb ? T * 9 : 0;
      s.tint = kind === Shot.EnemyKernel ? 0xff9070 : 0xffffff;
      if (NEW_NIGHT && kind >= Shot.Spit) this.nights.add(x, y, 20, 0xff6e6e, 0.6);
      if (kind >= Shot.Spit) light(x, y - 5, 14, kind === Shot.Spit ? 0x9dff60 : 0xff7050, 0.5);
    };
    for (const s of b.shots.values()) {
      // Los disparos propios ya se ven como «fantasmas» predichos, sin esperar a la red.
      if (s.owner === f.me && s.kind <= Shot.Kernel) continue;
      const o = a.shots.get(s.id) ?? s;
      shot(s.kind, lerp(o.x, s.x, t), lerp(o.y, s.y, t), s.life);
    }
    for (const g of f.ghosts) shot(g.kind, g.x, g.y, g.life);
    for (let i = n; i < this.shots.length; i++) this.shots[i].visible = false;

    n = 0;
    for (const p of b.pickups.values()) {
      const s = this.pickups[n] ?? (this.pickups[n] = this.sprite('ripe0', this.bodies, 0.5, 1));
      n++;
      const o = a.pickups.get(p.id) ?? p;
      s.visible = true;
      s.texture = this.assets.sprite(`ripe${p.crop}`);
      s.position.set(lerp(o.x, p.x, t), lerp(o.y, p.y, t) + 3 - Math.abs(Math.sin(T * 4 + p.id)) * 4);
      s.scale.set(0.8);
      s.zIndex = p.y;
    }
    for (let i = n; i < this.pickups.length; i++) this.pickups[i].visible = false;
  }

  private drawPlayer(
    p: PlayerView,
    x: number,
    y: number,
    aim: number,
    light: (x: number, y: number, s: number, t: number, a: number) => void,
  ): void {
    const s = this.actor(this.players, p.id, `player${p.id}`),
      T = this.time;
    const waddle = p.moving && !p.downed ? Math.sin(T * 15) : 0;
    s.body.position.set(x, y + 6 - Math.abs(waddle) * 2);
    s.body.zIndex = y;
    s.body.rotation = p.downed ? Math.PI / 2 : waddle * 0.09;
    const dash = p.dashT > 0;
    s.body.scale.set((Math.cos(aim) < 0 ? -1 : 1) * (dash ? 1.25 : 1), dash ? 0.8 : 1);
    s.body.alpha = p.invuln && !dash && Math.sin(T * 40) > 0 ? 0.45 : 1;
    s.shadow.position.set(x, y + 6);
    s.ring.visible = true;
    s.ring.position.set(x, y + 5);
    s.ring.scale.set(0.2 + (p.downed ? 0.12 + p.revive * 0.2 : 0), 0.1 + (p.downed ? 0.06 + p.revive * 0.1 : 0));
    s.ring.tint = p.downed ? 0xffffff : colorNumber(PLAYER_COLORS[p.id]);
    s.bar.visible = p.hp < 100 && !p.downed;
    s.bar.position.set(x - 8, y - 15);
    s.bar.scale.set((16 * p.hp) / 400, 0.5);
    s.bar.tint = 0x7cc254;
    if (dash && this.frameId % 2 === 0) this.particles.puff(x, y + 4, 0xe8dcc0, 1, 8);
    if (NEW_NIGHT) {
      this.standing.push({ s: s.body, x, y, base: 0xffffff });
      this.nights.add(x, y, 88, 0xffe2aa, 0.95);
    }
    light(x, y - 4, 62, 0xffd9a0, this.dark * 0.75);
  }

  effect(e: GameEvent): void {
    const { x, y, a } = e;
    if (e.type === Ev.Boom || e.type === Ev.Slam) this.nights.flash(x, y, 90, 0xffdc96, 0.35);
    else if (e.type === Ev.Flame) this.nights.flash(x, y, 90, 0xff9a50, 0.3);
    switch (e.type) {
      case Ev.Hit:
        this.particles.number(x, y, a);
        this.particles.puff(x, y - 5, 0xfff0c0, 3, 60);
        break;
      case Ev.Kill:
        this.particles.puff(x, y - 5, a >= EnemyKind.Corn ? 0xf0a040 : 0x8a559f, 12, 85);
        this.particles.add('ring', x, y - 4, { from: 0.05, to: 0.4, life: 0.22 });
        break;
      case Ev.Boom:
        this.shake = 6;
        this.particles.add('glow', x, y, { from: 0.9, to: 0.3, life: 0.3, tint: 0xffc060 });
        this.particles.add('ring', x, y, { from: 0.2, to: 1, life: 0.28, tint: 0xffe0a0 });
        this.particles.puff(x, y, 0xf28c38, 18, 130);
        this.particles.puff(x, y, 0x6b4433, 10, 70);
        break;
      case Ev.Flame: {
        const dir = (a / 255) * Math.PI * 2 - Math.PI;
        for (let i = 0; i < 34; i++) {
          const r = dir + rnd(-1, 1) * CHILI_CONE.halfAngle,
            v = rnd(0.35, 1) * CHILI_CONE.range * 2.6;
          this.particles.add('px', x, y - 5, {
            vx: Math.cos(r) * v,
            vy: Math.sin(r) * v,
            life: rnd(0.2, 0.38),
            from: rnd(0.8, 1.6),
            to: rnd(1.4, 3),
            tint: [0xffe070, 0xff9a30, 0xe5483f][i % 3],
            alpha: 0.9,
          });
        }
        this.shake = Math.max(this.shake, 2);
        break;
      }
      case Ev.Plant:
        this.particles.puff(x, y, 0x7b4e33, 6, 34, 60);
        break;
      case Ev.Water:
        this.particles.puff(x, y - 6, 0x6fc7d1, 10, 40, 120);
        break;
      case Ev.Harvest:
        this.particles.puff(x, y - 6, 0x9ce070, 8, 55);
        this.particles.add(`ripe${a}`, x, y - 8, { vy: -38, life: 0.5, from: 1, to: 0.8 });
        break;
      case Ev.Feed:
        this.particles.add(`ripe${a}`, MOUTH.x + 26, 0, { vx: 90, life: 0.4, from: 1, to: 0.4 });
        this.particles.puff(x + 20, y, 0xffe28a, 5, 40);
        break;
      case Ev.Awaken:
        this.shake = 4;
        this.particles.puff(x, y, 0x7b4e33, 16, 90, 90);
        this.particles.add('ring', x, y, { from: 0.1, to: 0.8, life: 0.4, tint: 0xff5040 });
        break;
      case Ev.PlayerHurt:
        this.particles.puff(x, y - 6, 0xe5483f, 8, 70);
        break;
      case Ev.Down:
        this.particles.puff(x, y, 0xffffff, 14, 60);
        break;
      case Ev.Revive:
        this.particles.add('ring', x, y, { from: 0.1, to: 0.7, life: 0.4, tint: 0x9ce070 });
        break;
      case Ev.HeartHurt:
        this.shake = Math.max(this.shake, 3);
        this.particles.puff(0, -8, 0xe5483f, 8, 70);
        break;
      case Ev.Eaten:
        this.particles.puff(x, y - 4, 0x74b84c, 12, 60, 60);
        break;
      case Ev.Slam:
        this.shake = 6;
        this.particles.add('ring', x, y, { from: 0.3, to: 1, life: 0.25, tint: 0xffa060 });
        this.particles.puff(x, y, 0xb8925f, 16, 110);
        break;
      case Ev.Pickup:
        this.particles.puff(x, y - 4, 0xffe28a, 4, 30);
        break;
    }
  }

  hurtShake(): void {
    this.shake = Math.max(this.shake, 4);
  }
}
