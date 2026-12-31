import { ARENA_RX, ARENA_RY } from '@ce/shared';
import { RAMPS, colour } from '../art/palette.ts';
import { rnd } from './fx.ts';
import type { Scene } from './layers.ts';
import type { Flash } from './lights.ts';

/** What happens over the whole shell when the last one falls, in seconds since then. Its clip bursts in the first one. */
const TIMES = { bursts: 1.13, waves: 1.6, petals: [1.2, 7] } as const;
const FLASH: Flash = { radius: 620, color: 0xffe2b0, night: 1, halo: 0.5, up: 30, seconds: 1.6 };
const TINTS = [RAMPS.locustWing[2], RAMPS.linen[4], RAMPS.straw[4], RAMPS.corn[4], RAMPS.heart[4], RAMPS.leaf[4]].map(
  (hex) => colour(hex),
);
/** In the wave that crosses the shell: what springs up in each frame, and how far it gets. */
const WAVE = { each: 7, far: 2 * ARENA_RX } as const;
const PETALS_EVERY = 0.03;

/** All that she had eaten along the way comes back out of her, and the shell blooms from where she fell to its edges. */
export class Farewell {
  private readonly at = { x: 0, y: 0 };
  /** Seconds since she fell, or -1. */
  private since = -1;
  private petal = 0;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  start(x: number, y: number): void {
    this.at.x = x;
    this.at.y = y;
    this.since = 0;
    this.petal = 0;
  }

  step(dt: number): void {
    if (this.since < 0) return;
    const { fx, calm } = this.scene,
      { x, y } = this.at,
      before = this.since,
      now = (this.since += dt);
    if (before < TIMES.bursts && now >= TIMES.bursts) {
      fx.jolt(11);
      fx.flash(x, y, FLASH);
      for (const tint of TINTS) fx.puff(x, y - 44, tint, 14, 260, 40);
    }
    if (calm) return;
    const part = (now - TIMES.bursts) / TIMES.waves;
    if (part > 0 && part < 1) this.bloom(part * WAVE.far);
    const [from, to] = TIMES.petals;
    if (now > from && now < to)
      for (this.petal -= dt; this.petal <= 0; this.petal += PETALS_EVERY) this.rise(now - from);
    if (now > to) this.since = -1;
  }

  /** Flowers at that distance from her, wherever there is shell. */
  private bloom(far: number): void {
    const { fx } = this.scene;
    for (let i = 0; i < WAVE.each; i++) {
      const angle = Math.random() * Math.PI * 2,
        x = this.at.x + Math.cos(angle) * far,
        y = this.at.y + Math.sin(angle) * far * (ARENA_RY / ARENA_RX);
      if ((x / ARENA_RX) ** 2 + (y / ARENA_RY) ** 2 > 0.92) continue;
      const tint = this.tint();
      for (let petal = 0; petal < 3; petal++)
        fx.add('px', x, y, {
          vx: rnd(-26, 26),
          vy: rnd(-70, -30),
          g: 60,
          life: rnd(0.8, 1.4),
          from: 1.3,
          to: 0.5,
          tint,
        });
    }
  }

  /** What still comes out of her goes round as it rises. */
  private rise(seconds: number): void {
    const angle = seconds * 5 + rnd(-0.5, 0.5),
      wide = 14 + seconds * 10;
    this.scene.fx.add('px', this.at.x + Math.cos(angle) * wide, this.at.y - 10 + Math.sin(angle) * wide * 0.4, {
      vx: -Math.sin(angle) * 50,
      vy: rnd(-70, -40),
      g: -8,
      life: rnd(1.2, 2),
      from: rnd(0.9, 1.6),
      to: 0.4,
      tint: this.tint(),
    });
  }

  private tint(): number {
    return TINTS[Math.floor(Math.random() * TINTS.length)];
  }
}
