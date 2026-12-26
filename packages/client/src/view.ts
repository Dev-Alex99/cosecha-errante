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
  SHOTS,
  Shot,
  Stage,
  type CropKind,
  type Flight,
  type GameEvent,
  type PlayerView,
  type ShotKind,
  type Snapshot,
} from '@ce/shared';
import { PLAYER_COLORS, SHELL_H, SHELL_W, buildAssets, type Assets } from './art.ts';
import { SHOT_LOOK, enemyLook, type SpriteName } from './looks.ts';
import { stateAt } from './moment.ts';

interface Particle {
  s: Sprite;
  vx: number;
  vy: number;
  g: number;
  life: number;
  max: number;
  from: number;
  to: number;
  alpha: number;
}
interface Actor {
  body: Sprite;
  shadow: Sprite;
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

export interface Ghost extends Flight {
  kind: ShotKind;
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

const MAX_PARTICLES = 420;
const colorNumber = (h: string): number => parseInt(h.slice(1), 16);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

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
  private readonly particles: Particle[] = [];
  private readonly spare: Sprite[] = [];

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

  private sprite(name: SpriteName, parent: Container, ax = 0.5, ay = 0.5): Sprite {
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

    const scenery = new Container();
    this.world.addChild(scenery);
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
      this.world.addChild(leg);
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
    this.world.addChild(this.head, tail, shell);

    const soilLayer = new Container();
    this.world.addChild(soilLayer, this.shadows, this.bodies, this.shotLayer);
    for (const p of PLOTS) {
      const soil = this.sprite('soilDry', soilLayer);
      soil.position.set(p.x, p.y);
      this.soils.push(soil);
      const plant = this.sprite('sprout0', this.bodies, 0.5, 1);
      plant.position.set(p.x, p.y + 6);
      plant.zIndex = p.y + 5;
      plant.visible = false;
      this.plants.push(plant);
    }
    this.marker = this.sprite('ring', soilLayer);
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
    this.night.alpha = this.dark;

    let glow = 0;
    const light = (x: number, y: number, size: number, tint: number, alpha: number): void => {
      if (alpha < 0.02) return;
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

    if (f) this.drawGame(f, light);
    else {
      this.arrow.visible = false;
      this.marker.visible = false;
    }

    for (let i = glow; i < this.glows.length; i++) this.glows[i].visible = false;
    this.stepParticles(dt);
    this.app.render();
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

  private actor(map: Map<number, Actor>, id: number, texture: SpriteName): Actor {
    let a = map.get(id);
    if (!a) {
      a = {
        body: this.sprite(texture, this.bodies, 0.5, 1),
        shadow: this.sprite('shadow', this.shadows),
        bar: this.sprite('px', this.fxLayer, 0, 0.5),
        ring: this.sprite('ring', this.shadows),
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
      const { sprite, pose, ring } = enemyLook(e.kind, stateAt(f, e).state);
      const s = this.actor(this.enemies, e.id, sprite);
      s.body.texture = this.assets.sprite(sprite);
      const warns = pose === 'warn';
      const def = ENEMIES[e.kind],
        lift = def.flies ? 13 + Math.sin(T * 5 + e.id) * 2 : 0;
      if (Math.abs(x - s.lastX) > 0.15) s.flip = x < s.lastX ? -1 : 1;
      s.lastX = x;
      const jitter = warns ? Math.sin(T * 60) * 1.3 : 0;
      const hop = Math.sin(T * 11 + e.id);
      s.body.position.set(x + jitter, y + 5 - lift);
      s.body.zIndex = y;
      s.body.scale.set(s.flip * (warns ? 1.12 : 1 - hop * 0.05), warns ? 0.88 : 1 + hop * 0.06);
      s.body.rotation = pose === 'lunge' ? s.flip * 0.4 : hop * 0.05;
      s.body.tint = e.hurt ? 0xff8a80 : warns ? 0xffd0a0 : 0xffffff;
      s.shadow.position.set(x, y + 5);
      s.shadow.scale.set(def.radius / 9);
      s.bar.visible = e.hp < 1;
      s.bar.position.set(x - 8, y - s.body.height - lift + 1);
      s.bar.scale.set((16 * e.hp) / 4, 0.5);
      s.bar.tint = 0xe5483f;
      s.ring.visible = ring !== undefined;
      if (ring !== undefined) {
        s.ring.position.set(x, y);
        s.ring.scale.set(ring / 50);
        s.ring.tint = 0xff4030;
      }
      if (e.burning) {
        light(x, y - 5, 30, 0xff8030, 0.5);
        if (Math.random() < 0.25) this.puff(x, y - 6, 0xffa030, 1, 16);
      } else if (def.family === 'awakened') light(x, y - 6, 28, 0xff5040, this.dark * 0.7);
    }
    this.sweep(this.enemies);

    let n = 0;
    const shot = (kind: ShotKind, x: number, y: number, life: number): void => {
      const s = this.shots[n] ?? (this.shots[n] = this.sprite('pebble', this.shotLayer));
      n++;
      s.visible = true;
      const { sprite, tint = 0xffffff, light: glow } = SHOT_LOOK[kind];
      s.texture = this.assets.sprite(sprite);
      s.position.set(x, y - 5 - (kind === Shot.Bomb ? Math.sin((Math.min(16, life) / 16) * Math.PI) * 26 : 0));
      s.rotation = kind === Shot.Bomb ? T * 9 : 0;
      s.tint = tint;
      if (glow !== undefined) light(x, y - 5, 14, glow, 0.5);
    };
    for (const s of b.shots.values()) {
      // Los disparos propios ya se ven como «fantasmas» predichos, sin esperar a la red.
      if (s.owner === f.me && SHOTS[s.kind].predicted) continue;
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
    s.body.alpha = p.absent ? 0.35 : p.invuln && !dash && Math.sin(T * 40) > 0 ? 0.45 : 1;
    s.shadow.position.set(x, y + 6);
    s.ring.visible = true;
    s.ring.position.set(x, y + 5);
    s.ring.scale.set(0.2 + (p.downed ? 0.12 + p.revive * 0.2 : 0), 0.1 + (p.downed ? 0.06 + p.revive * 0.1 : 0));
    s.ring.tint = p.downed ? 0xffffff : colorNumber(PLAYER_COLORS[p.id]);
    s.bar.visible = p.hp < 100 && !p.downed;
    s.bar.position.set(x - 8, y - 15);
    s.bar.scale.set((16 * p.hp) / 400, 0.5);
    s.bar.tint = 0x7cc254;
    if (dash && this.frameId % 2 === 0) this.puff(x, y + 4, 0xe8dcc0, 1, 8);
    light(x, y - 4, 62, 0xffd9a0, this.dark * 0.75);
  }

  // --------------------------------------------------------------- partículas

  private add(name: SpriteName, x: number, y: number, o: Partial<Omit<Particle, 's'>> & { tint?: number }): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    const s = this.spare.pop() ?? this.sprite('px', this.fxLayer);
    s.texture = this.assets.sprite(name);
    s.visible = true;
    s.position.set(x, y);
    s.tint = o.tint ?? 0xffffff;
    s.rotation = 0;
    const p: Particle = { s, vx: 0, vy: 0, g: 0, max: o.life ?? 0.4, from: 1, to: 1, alpha: 1, life: 0.4, ...o };
    s.scale.set(p.from);
    s.alpha = p.alpha;
    this.particles.push(p);
  }

  private stepParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.s.visible = false;
        this.spare.push(p.s);
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      p.vy += p.g * dt;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      const k = p.life / p.max;
      p.s.scale.set(lerp(p.to, p.from, k));
      p.s.alpha = p.alpha * Math.min(1, k * 2);
    }
  }

  puff(x: number, y: number, tint: number, count: number, speed: number, g = -20): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2,
        v = rnd(0.3, 1) * speed;
      this.add('px', x, y, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        g,
        tint,
        life: rnd(0.25, 0.6),
        from: rnd(0.4, 1),
        to: 0.1,
      });
    }
  }

  private number(x: number, y: number, n: number): void {
    const text = String(n),
      tint = n >= 25 ? 0xffd34d : 0xffffff;
    const vx = rnd(-10, 10);
    Array.from(text).forEach((c, i) =>
      this.add(`d${Number(c)}`, x + (i - (text.length - 1) / 2) * 5, y - 14, { vx, vy: -46, g: 90, tint, life: 0.55 }),
    );
  }

  effect(e: GameEvent): void {
    const { x, y, a } = e;
    switch (e.type) {
      case Ev.Hit:
        this.number(x, y, a);
        this.puff(x, y - 5, 0xfff0c0, 3, 60);
        break;
      case Ev.Kill:
        this.puff(x, y - 5, ENEMIES[a as EnemyKind].family === 'awakened' ? 0xf0a040 : 0x8a559f, 12, 85);
        this.add('ring', x, y - 4, { from: 0.05, to: 0.4, life: 0.22 });
        break;
      case Ev.Boom:
        this.shake = 6;
        this.add('glow', x, y, { from: 0.9, to: 0.3, life: 0.3, tint: 0xffc060 });
        this.add('ring', x, y, { from: 0.2, to: 1, life: 0.28, tint: 0xffe0a0 });
        this.puff(x, y, 0xf28c38, 18, 130);
        this.puff(x, y, 0x6b4433, 10, 70);
        break;
      case Ev.Flame: {
        const dir = (a / 255) * Math.PI * 2 - Math.PI;
        for (let i = 0; i < 34; i++) {
          const r = dir + rnd(-1, 1) * CHILI_CONE.halfAngle,
            v = rnd(0.35, 1) * CHILI_CONE.range * 2.6;
          this.add('px', x, y - 5, {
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
        this.puff(x, y, 0x7b4e33, 6, 34, 60);
        break;
      case Ev.Water:
        this.puff(x, y - 6, 0x6fc7d1, 10, 40, 120);
        break;
      case Ev.Harvest:
        this.puff(x, y - 6, 0x9ce070, 8, 55);
        this.add(`ripe${a as CropKind}`, x, y - 8, { vy: -38, life: 0.5, from: 1, to: 0.8 });
        break;
      case Ev.Feed:
        this.add(`ripe${a as CropKind}`, MOUTH.x + 26, 0, { vx: 90, life: 0.4, from: 1, to: 0.4 });
        this.puff(x + 20, y, 0xffe28a, 5, 40);
        break;
      case Ev.Awaken:
        this.shake = 4;
        this.puff(x, y, 0x7b4e33, 16, 90, 90);
        this.add('ring', x, y, { from: 0.1, to: 0.8, life: 0.4, tint: 0xff5040 });
        break;
      case Ev.PlayerHurt:
        this.puff(x, y - 6, 0xe5483f, 8, 70);
        break;
      case Ev.Down:
        this.puff(x, y, 0xffffff, 14, 60);
        break;
      case Ev.Revive:
        this.add('ring', x, y, { from: 0.1, to: 0.7, life: 0.4, tint: 0x9ce070 });
        break;
      case Ev.HeartHurt:
        this.shake = Math.max(this.shake, 3);
        this.puff(0, -8, 0xe5483f, 8, 70);
        break;
      case Ev.Eaten:
        this.puff(x, y - 4, 0x74b84c, 12, 60, 60);
        break;
      case Ev.Slam:
        this.shake = 6;
        this.add('ring', x, y, { from: 0.3, to: 1, life: 0.25, tint: 0xffa060 });
        this.puff(x, y, 0xb8925f, 16, 110);
        break;
      case Ev.Pickup:
        this.puff(x, y - 4, 0xffe28a, 4, 30);
        break;
    }
  }

  hurtShake(): void {
    this.shake = Math.max(this.shake, 4);
  }
}
