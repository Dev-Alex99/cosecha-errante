import { Sprite, type Container, type Texture } from 'pixi.js';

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

const MAX_PARTICLES = 420;
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export class Particles {
  private readonly alive: Particle[] = [];
  private readonly spare: Sprite[] = [];
  private readonly layer: Container;
  private readonly texture: (name: string) => Texture;

  constructor(layer: Container, texture: (name: string) => Texture) {
    this.layer = layer;
    this.texture = texture;
  }

  private sprite(): Sprite {
    const s = new Sprite(this.texture('px'));
    s.anchor.set(0.5, 0.5);
    this.layer.addChild(s);
    return s;
  }

  add(name: string, x: number, y: number, o: Partial<Omit<Particle, 's'>> & { tint?: number }): void {
    if (this.alive.length >= MAX_PARTICLES) return;
    const s = this.spare.pop() ?? this.sprite();
    s.texture = this.texture(name);
    s.visible = true;
    s.position.set(x, y);
    s.tint = o.tint ?? 0xffffff;
    s.rotation = 0;
    const p: Particle = { s, vx: 0, vy: 0, g: 0, max: o.life ?? 0.4, from: 1, to: 1, alpha: 1, life: 0.4, ...o };
    s.scale.set(p.from);
    s.alpha = p.alpha;
    this.alive.push(p);
  }

  step(dt: number): void {
    for (let i = this.alive.length - 1; i >= 0; i--) {
      const p = this.alive[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.s.visible = false;
        this.spare.push(p.s);
        this.alive[i] = this.alive[this.alive.length - 1];
        this.alive.pop();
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

  number(x: number, y: number, n: number): void {
    const text = String(n),
      tint = n >= 25 ? 0xffd34d : 0xffffff;
    const vx = rnd(-10, 10);
    Array.from(text).forEach((c, i) =>
      this.add(`d${c}`, x + (i - (text.length - 1) / 2) * 5, y - 14, { vx, vy: -46, g: 90, tint, life: 0.55 }),
    );
  }
}
