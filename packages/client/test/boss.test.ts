import { expect, it } from 'vitest';
import { EnemyKind, type EnemyView } from '@ce/shared';
import './all-cards.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { createStance } from '../src/render/clips.ts';
import type { Actor } from '../src/render/actors.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Bosses, LOOKS_AT_HER } from '../src/render/boss.ts';
import type { Scene } from '../src/render/layers.ts';

it('a la que cae se la mira a ella, entera, y después al sol', () => {
  const scene = { time: 0 } as Scene;
  const bosses = new Bosses(scene);
  expect(bosses.fallen()).toBeNull();
  scene.time = 10;
  bosses.falls(EnemyKind.NestQueen, -120, 40);
  const { x, y } = bosses.fallen()!;
  expect(x).toBe(-120);
  // All of her, and not her feet, is in the middle.
  expect(40 - y).toBeGreaterThan(50);
  expect(40 - y).toBeLessThan(100);
  scene.time += LOOKS_AT_HER + 0.01;
  expect(bosses.fallen()).toBeNull();
});

it('sobre su cabeza no hay barra si su vida ya se ve arriba; con dos, la del segundo sí', () => {
  const scene = { time: 0, layers: { fx: { addChild() {} } } } as unknown as Scene;
  const bosses = new Bosses(scene);
  const barOf = (id: number): boolean => {
    const sprite = { position: { set() {} }, scale: { set() {} }, visible: true };
    const actor = { figure: { height: 60, strain() {} }, bar: { ...sprite }, frame: { ...sprite }, x: 0, y: 0 };
    const e = { id, kind: EnemyKind.EmberColossus, hp: 0.5, x: 0, y: 0 } as EnemyView;
    const f = { b: { players: [], clock: 0 } } as unknown as FrameData;
    bosses.draw(f, actor as unknown as Actor, e, 'walk', 0, 0, createStance());
    return actor.bar.visible && actor.frame.visible;
  };
  expect(barOf(1)).toBe(true);
  bosses.reign = { id: 1 };
  expect([barOf(1), barOf(2)]).toEqual([false, true]);
});

it('cuando la noche ya debería haber acabado se la ve tensa y enrojecida, haga lo que haga', () => {
  const drawn = (clock: number): { shakes: number; reddest: number; lights: number } => {
    const lit: unknown[] = [];
    const scene = {
      time: 0,
      fx: { puff() {}, add() {} },
      lights: { add: (...light: unknown[]) => void lit.push(light) },
      layers: { fx: { addChild() {} } },
    } as unknown as Scene;
    const bosses = new Bosses(scene);
    let shakes = 0,
      reddest = 255;
    const sprite = { position: { set() {} }, scale: { set() {} } };
    const actor = {
      figure: {
        height: 60,
        strain(side: number, _taller: number, tint: number) {
          shakes = Math.max(shakes, Math.abs(side));
          reddest = Math.min(reddest, tint & 0xff);
        },
      },
      bar: { ...sprite },
      frame: { ...sprite },
      x: 0,
      y: 0,
    } as unknown as Actor;
    const e = { id: 1, kind: EnemyKind.LastQueen, hp: 1, x: 0, y: 0 } as EnemyView;
    const f = { b: { players: [], clock } } as unknown as FrameData;
    for (let i = 0; i < 90; i++) {
      scene.time = i / 30;
      bosses.draw(f, actor, e, 'eat', 0, 0, createStance());
    }
    return { shakes, reddest, lights: lit.length };
  };
  expect(ENEMY_CARDS[EnemyKind.LastQueen].vigour).toBeDefined();
  const [calm, rages] = [drawn(0.99), drawn(1)];
  expect(calm).toMatchObject({ shakes: 0, lights: 0 });
  expect(rages.shakes).toBeGreaterThan(0);
  expect(rages.lights).toBeGreaterThan(80);
  expect(rages.reddest).toBeLessThan(calm.reddest - 25);
});
