import { describe, expect, it } from 'vitest';
import { BUILDINGS, Building, GameHost, HILL, Leg, NIGHT_TICKS, PLAYER, STOP, WAY, sec } from '../src/index.ts';
import { clampToArena, clampToStop, createMover, stepMover } from '../src/movement.ts';
import { computeStats } from '../src/stats.ts';
import { endStop } from './stop.ts';
import type { Point } from './ground.ts';
import { wayTo } from './walk.ts';

const { Granary } = Building;
const DOOR = BUILDINGS[Granary].at;

describe('the way between the beast and the village', () => {
  it('leads under the head of the beast, only while it lies there, and whoever was away comes back to the shell', () => {
    const host = new GameHost(1, () => 7);
    host.join();
    host.command(0, { t: 'start' });
    host.step();
    Object.assign(host.world, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 1, enemies: [], food: 60 });
    host.step();
    const w = host.world,
      me = w.players.get(0)!.mover;
    const walk = (to: Point, seconds: number): void => {
      for (let i = 0; i < sec(seconds); i++) {
        const next = wayTo(me, to);
        const d = Math.hypot(next.x - me.x, next.y - me.y) || 1;
        const [mx, my] = [((next.x - me.x) / d) * 127, ((next.y - me.y) / d) * 127];
        host.input(0, { seq: w.tick + 1, mx, my, ax: 0, ay: 0, buttons: 0, crop: 0 });
        host.step();
      }
    };
    walk({ x: 400, y: WAY.from.y }, 5);
    expect(me.x).toBeLessThan(300);
    Object.assign(w, { clock: STOP.arrives, choice: [], leg: Leg.Village });
    walk(DOOR, 6);
    expect(Math.hypot(me.x - DOOR.x, me.y - DOOR.y)).toBeLessThan(10);
    endStop(w);
    host.step();
    const { x, y } = me;
    clampToArena(me, PLAYER.radius);
    expect(me).toMatchObject({ x, y });
  });

  it('whoever runs into a building stops at the side they came from', () => {
    const { walls } = BUILDINGS[Granary];
    if (!walls) throw new Error('the granary has no walls');
    const { left, right, top, bottom } = walls,
      r = PLAYER.radius;
    const pushed = (x: number, y: number): Point => {
      const p = { x, y };
      clampToStop(p, r);
      return p;
    };
    const y = (top + bottom) / 2;
    expect(pushed(left + 2, y)).toEqual({ x: left - r, y });
    expect(pushed(right - 2, y)).toEqual({ x: right + r, y });
    expect(pushed(DOOR.x, top + 2)).toEqual({ x: DOOR.x, y: top - r });
    expect(pushed(DOOR.x, bottom - 2)).toEqual({ x: DOOR.x, y: bottom + r });
  });

  it('nobody goes through a wall, nor leaves the hill or the way', () => {
    const inside = (x: number, y: number): boolean => {
      const p = { x, y };
      clampToStop(p, PLAYER.radius);
      return Math.hypot(p.x - x, p.y - y) < 1e-9;
    };
    expect(inside(0, 100)).toBe(true);
    expect(inside(DOOR.x, DOOR.y)).toBe(true);
    expect(inside(HILL.x, HILL.y + 120)).toBe(true);
    expect(inside((WAY.from.x + WAY.to.x) / 2, (WAY.from.y + WAY.to.y) / 2)).toBe(true);
    expect(inside(400, 120)).toBe(false);
    const middles = Object.values(BUILDINGS).flatMap(({ walls }) =>
      walls ? [inside((walls.left + walls.right) / 2, (walls.top + walls.bottom) / 2)] : [],
    );
    expect(new Set(middles)).toEqual(new Set([false]));
    // From wherever they are pushed, they end up somewhere they can be.
    for (let i = 0; i < 4000; i++) {
      const p = { x: -400 + ((i * 37) % 1500), y: -300 + ((i * 91) % 600) };
      clampToStop(p, PLAYER.radius);
      const { x, y } = p;
      clampToStop(p, PLAYER.radius);
      expect(Math.hypot(p.x - x, p.y - y)).toBeLessThan(0.02);
    }
  });

  it('whoever keeps walking to the right finds it from most of the shell, and to the left, from most of the village', () => {
    const stats = computeStats([]);
    /** Where they are after walking that way for so long, with nothing else pressed. */
    const after = (x: number, y: number, mx: number, seconds: number): Point => {
      const m = createMover(x, y);
      for (let i = 0; i < sec(seconds); i++)
        stepMover(m, { seq: i, mx, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 }, stats, false, true);
      return m;
    };
    for (let y = -60; y <= 150; y += 5) {
      expect(after(200, y, 127, 5.5).x).toBeGreaterThan(WAY.to.x);
      expect(after(HILL.x - 160, HILL.y + y * 0.6, -127, 5).x).toBeLessThan(WAY.from.x);
    }
    // On the other side of the shell there is nothing.
    expect(after(-200, 20, -127, 5).x).toBeGreaterThan(-300);
  });
});
