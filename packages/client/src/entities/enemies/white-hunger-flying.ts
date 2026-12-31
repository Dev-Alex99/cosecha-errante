import { HUNGER_BLOWS } from '@ce/shared';
import { RAMPS, colour } from '../../art/palette.ts';
import { rnd, type Fx } from '../../render/fx.ts';
import type { Flash } from '../../render/lights.ts';

// What flies off the White Hunger: snow, ice, and what it has eaten.

const FLAKE = colour(RAMPS.snow[4]),
  SHADE = colour(RAMPS.snow[0]),
  SHARD = colour(RAMPS.ice[3]),
  DEEP = colour(RAMPS.ice[1]),
  GOLD = colour(RAMPS.corn[3]),
  PETAL = colour(RAMPS.locustWing[2]);
const LANDS: Flash = { radius: 130, color: 0xc4ecff, night: 1, halo: 0.12, up: 0, seconds: 0.35 };
const FALLS: Flash = { radius: 230, color: 0xffe9a8, night: 1, halo: 0.6, up: 40, seconds: 2.4 };

/** Half of the snow is as dark as its mane: over the white of the day, the rest is not seen. */
const snow = (): number => (Math.random() < 0.5 ? FLAKE : SHADE);
/** The wind never leaves its mane, and before a blow all of the snow around comes to it. */
export function gale(fx: Fx, x: number, y: number, strain: number): void {
  const away = { vx: rnd(-90, -40), vy: rnd(-22, 10), g: 16, life: rnd(0.6, 1.1), from: rnd(0.4, 0.8), to: 0.15 };
  fx.add('px', x + rnd(-20, 24), y - rnd(44, 86), { ...away, alpha: 0.9, tint: snow() });
  // Its breath.
  fx.add('px', x + 46, y - 56, { vx: 16, vy: -8, g: -6, life: 0.8, from: 0.5, to: 1.4, alpha: 0.3, tint: FLAKE });
  if (Math.random() >= strain) return;
  const turn = rnd(0, Math.PI * 2),
    [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const comes = { vx: -cos * 120, vy: -sin * 80, life: 0.45, from: rnd(0.4, 0.8), to: 0.2 };
  fx.add('px', x + cos * 66, y - 30 + sin * 44, { ...comes, tint: Math.random() < 0.6 ? SHARD : snow() });
}
/** What turns around it while it is snow. */
export function storm(fx: Fx, x: number, y: number): void {
  for (let i = 0; i < 2; i++) {
    const side = Math.random() < 0.5 ? 1 : -1;
    const turns = {
      vx: side * rnd(60, 110),
      vy: rnd(-34, 6),
      g: -10,
      life: rnd(0.4, 0.8),
      from: rnd(0.4, 0.9),
      to: 0.15,
    };
    fx.add('px', x - side * rnd(10, 34), y - rnd(2, 62), { ...turns, tint: snow() });
  }
}
export const shards = (fx: Fx, x: number, y: number): void => fx.puff(x, y - 46, SHARD, 3, 60, 100);
/** What it had eaten wants to get out. */
export const grains = (fx: Fx, x: number, y: number): void => fx.puff(x - 4, y - 42, GOLD, 1, 34, -50);
/** And what it is eating goes into its mouth, from wherever it was. */
export function feeds(fx: Fx, x: number, y: number): void {
  const [dx, dy] = [rnd(30, 74), rnd(-34, 40)];
  fx.add('px', x + 42 + dx, y - 74 + dy, { vx: -dx * 2.2, vy: -dy * 2.2, life: 0.45, from: 1, to: 0.4, tint: GOLD });
}

/** On each step. */
export function steps(fx: Fx, x: number, y: number): void {
  fx.jolt(1);
  fx.puff(x + 12, y + 2, SHARD, 3, 34, 70);
  fx.puff(x - 28, y + 2, FLAKE, 2, 26, 30);
}
/** All of its weight on its hooves. */
export function lands(fx: Fx, x: number, y: number): void {
  fx.jolt(8);
  fx.flash(x, y, LANDS);
  const MANY = 13;
  for (let i = 0; i < MANY; i++) {
    const turn = (i / MANY) * Math.PI * 2,
      [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    fx.puff(x + cos * HUNGER_BLOWS.slam * 0.92, y + sin * HUNGER_BLOWS.slam * 0.92, i % 3 ? FLAKE : SHARD, 2, 46, 110);
    // Splinters that jump out of what breaks, dark ones too.
    const jump = { vx: cos * 48, vy: rnd(-170, -80), g: 440, life: rnd(0.45, 0.7), from: rnd(0.5, 1.4), to: 0.4 };
    fx.add('px', x + cos * rnd(10, 44), y + 10 + sin * rnd(6, 26), { ...jump, tint: i % 2 ? SHARD : DEEP });
  }
}
/** Its light, its ice and the first petals. */
export function dies(fx: Fx, x: number, y: number): void {
  fx.jolt(6);
  fx.flash(x, y, FALLS);
  fx.puff(x, y - 46, SHARD, 26, 150, 160);
  for (let i = 0; i < 34; i++) {
    const drifts = {
      vx: rnd(-34, 34),
      vy: rnd(-52, -14),
      g: 20,
      life: rnd(1.6, 3.4),
      from: rnd(0.5, 0.9),
      to: 0.4,
    };
    fx.add('px', x + rnd(-30, 30), y - rnd(20, 60), { ...drifts, tint: i % 3 ? PETAL : GOLD });
  }
}
