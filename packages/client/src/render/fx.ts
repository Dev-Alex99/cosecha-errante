import type { Container, Sprite } from 'pixi.js';
import type { Assets, ClipName, SpriteName } from '../art/atlas.ts';
import { addSprite, crisp } from './layers.ts';
import type { Flash, Lights } from './lights.ts';
import { lerp } from './moment.ts';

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
  /** It does not fade, because something takes its place where it ends. */
  whole: boolean;
  /** See `Fx.guess`. */
  guess: number;
}

const MAX_PARTICLES = 420;
export const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** What flies off and fades, and how much the screen shakes. */
export class Fx {
  /** In pixels of the world. */
  shake = 0;
  /** The input that what comes next is for, while nobody knows whether the server agrees. 0 if there is nothing to know. */
  guess = 0;
  /** See `Scene.calm`. */
  calm = false;
  private readonly particles: Particle[] = [];
  /** Those of the drawings, which are crisp, and the rest. */
  private readonly spare = { drawn: [] as Sprite[], made: [] as Sprite[] };
  private readonly assets: Assets;
  private readonly layer: Container;
  private readonly lights: Lights;

  constructor(assets: Assets, layer: Container, lights: Lights) {
    this.assets = assets;
    this.layer = layer;
    this.lights = lights;
  }

  /** Lights up the floor for a moment, at night. */
  flash(x: number, y: number, flash: Flash): void {
    this.lights.flash(x, y, flash, this.guess);
  }

  /** The same, for what comes without a warning: whoever has asked for less movement does not see it. */
  sudden(x: number, y: number, flash: Flash): void {
    if (!this.calm) this.flash(x, y, flash);
  }

  jolt(strength: number): void {
    this.shake = Math.max(this.shake, strength);
  }

  add(
    name: SpriteName | ClipName,
    x: number,
    y: number,
    o: Partial<Omit<Particle, 's' | 'guess'>> & { tint?: number },
  ): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    const texture = this.assets.sprite(name);
    // The name of a clip says its entity too.
    const s = name.includes('.')
      ? (this.spare.drawn.pop() ?? crisp(addSprite(this.layer, texture)))
      : (this.spare.made.pop() ?? addSprite(this.layer, texture));
    s.texture = texture;
    s.visible = true;
    s.position.set(x, y);
    s.tint = o.tint ?? 0xffffff;
    s.rotation = 0;
    const { guess } = this,
      { vx = 0, vy = 0, g = 0, life = 0.4, max = life, from = 1, to = 1, alpha = 1, whole = false } = o;
    // All of them with the same shape: with one for each way of asking, every number that changes leaves garbage.
    const p: Particle = { s, vx, vy, g, life, max, from, to, alpha, whole, guess };
    s.scale.set(p.from);
    s.alpha = p.alpha;
    this.particles.push(p);
  }

  /** It never happened: all that came of it goes away. Without a number, everything does. */
  undo(guess?: number): void {
    for (const p of this.particles) if ((guess ?? p.guess) === p.guess) p.life = 0;
    this.lights.undo(guess);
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

  number(x: number, y: number, n: number, tint = n >= 25 ? 0xffd34d : 0xffffff): void {
    const text = String(n);
    const vx = rnd(-10, 10);
    Array.from(text).forEach((c, i) =>
      this.add(`d${Number(c)}`, x + (i - (text.length - 1) / 2) * 5, y - 14, { vx, vy: -46, g: 90, tint, life: 0.55 }),
    );
  }

  step(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.s.visible = false;
        this.spare[p.s.roundPixels ? 'drawn' : 'made'].push(p.s);
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      p.vy += p.g * dt;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      const k = p.life / p.max;
      p.s.scale.set(lerp(p.to, p.from, k));
      p.s.alpha = p.whole ? p.alpha : p.alpha * Math.min(1, k * 2);
    }
  }
}
