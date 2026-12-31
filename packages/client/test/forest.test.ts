import type { Sprite } from 'pixi.js';
import { expect, it } from 'vitest';
import {
  ARENA_RX,
  Biome,
  Leg,
  Phase,
  TICK_RATE,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type BiomeId,
} from '@ce/shared';
import { Beast } from '../src/render/beast.ts';
import type { FrameData } from '../src/render/moment.ts';
import { FLOWERS, FOREST } from '../src/entities/land.ts';
import { FRAME, walking } from './walk.ts';

it('con la Reina que vuelve florece el caparazón aunque la bestia no esté contenta, y con nadie más', () => {
  const { scene, scenery } = walking();
  const beast = new Beast(scene, scenery);
  const open = new Set(
    FLOWERS.flatMap(([, { clip }]) => scene.assets.clip(clip).layers.body!.flatMap((frame) => frame?.texture ?? [])),
  );
  /** How many clumps are seen after three seconds like that. */
  const flowers = (change: object): number => {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    Object.assign(w, { night: true, food: 40, content: false, clock: 200 }, change);
    const s = decodeSnapshot(encodeSnapshot(w));
    for (let i = 0; i < 90; i++) {
      scene.time += 1 / 30;
      beast.draw(1 / 30, { a: s, b: s, t: 1, biome: Biome.Ice, comes: [] } as unknown as FrameData, FRAME);
    }
    return (scene.layers.land.children as Sprite[]).filter((one) => one.visible && open.has(one.texture)).length;
  };
  expect(flowers({ leg: Leg.LastNight })).toBe(0);
  expect(flowers({ leg: Leg.Return })).toBeGreaterThan(10);
  expect(flowers({ leg: Leg.Return, phase: Phase.Lost })).toBe(0);
});

/** The shell while she comes back over that biome, frame by frame. */
function returning(biome: BiomeId, isReady?: (biome: BiomeId) => boolean) {
  const { scene, scenery, surfaces, asked } = walking(isReady);
  const petals: number[] = [];
  scene.fx.add = (_name, x, y) => void petals.push(Math.hypot(x, y));
  const go = (leg: Leg, seconds: number, unseen = false): void => {
    const s = { tick: 0, players: [], leg, phase: Phase.Playing };
    for (let i = 0; i < seconds * TICK_RATE; i++) {
      scene.time += 1 / TICK_RATE;
      scenery.draw(
        1 / TICK_RATE,
        { biome, a: s, b: s, t: 1, comes: [] } as unknown as FrameData,
        0,
        unseen,
        FRAME,
        Infinity,
      );
    }
  };
  return { scene, surfaces, asked, petals, go };
}

it('el bosque sale del corazón y cubre el caparazón en menos de dos segundos, y se queda hasta que ella cae', () => {
  const { surfaces, asked, petals, go } = returning(Biome.Volcano);
  go(Leg.LastNight, 1, true);
  // It is asked for before it is needed.
  expect(asked.want).toEqual([Biome.Volcano, Biome.Forest]);
  expect([surfaces.forest, surfaces.kinds]).toEqual([0, [Biome.Volcano, Biome.Volcano]]);
  go(Leg.Return, FOREST.from / TICK_RATE - 0.1);
  expect([surfaces.forest, petals]).toEqual([0, []]);
  go(Leg.Return, 0.6);
  const half = surfaces.forest;
  expect(half).toBeCloseTo(FOREST.speed * 0.5, -1.5);
  expect(surfaces.kinds).toEqual([Biome.Volcano, Biome.Forest]);
  // At its edge.
  expect(Math.max(...petals)).toBeCloseTo(half, 0);
  go(Leg.Return, 1.5);
  expect(surfaces.forest).toBeGreaterThan(ARENA_RX);
  go(Leg.Return, 30);
  const [all, few] = [surfaces.forest, petals.length];
  go(Leg.Return, 5);
  expect([surfaces.forest, petals.length]).toEqual([all, few]);
  go(Leg.LastNight, 0.1);
  expect([surfaces.forest, surfaces.kinds]).toEqual([0, [Biome.Volcano, Biome.Volcano]]);
});

it('quien llega después lo encuentra entero, y si sus dibujos tardan, sale del corazón cuando llegan', () => {
  const late = returning(Biome.Ice);
  late.go(Leg.Return, 0.1, true);
  expect(late.surfaces.forest).toBeGreaterThan(ARENA_RX);
  expect(late.petals).toEqual([]);
  let ready = false;
  const slow = returning(Biome.Ice, (biome) => ready || biome === Biome.Ice);
  slow.go(Leg.LastNight, 1, true);
  slow.go(Leg.Return, 6);
  expect(slow.surfaces.forest).toBe(0);
  ready = true;
  slow.go(Leg.Return, 0.5);
  expect(slow.surfaces.forest).toBeCloseTo(FOREST.speed * 0.5, -1.5);
});

it('quien entra después y espera a sus dibujos, o vuelve a mirar a mitad, lo encuentra entero', () => {
  /** With the pictures of the forest there only at the end: whether somebody was looking before, and then. */
  const whole = (sees: boolean, unseen: boolean): boolean => {
    let ready = false;
    const { surfaces, go } = returning(Biome.Ice, (biome) => ready || biome === Biome.Ice);
    if (sees) go(Leg.LastNight, 1, true);
    go(Leg.Return, 6, true);
    ready = true;
    go(Leg.Return, 0.1, unseen);
    return surfaces.forest > ARENA_RX;
  };
  expect([whole(false, false), whole(true, true), whole(true, false)]).toEqual([true, true, false]);
});

it('sobre el bosque no sale otro, y por el camino no se pide el que viene hasta saberlo', () => {
  const { surfaces, asked, petals, go } = returning(Biome.Forest);
  go(Leg.Road, 1, true);
  expect(asked.want).toEqual([Biome.Forest]);
  go(Leg.LastNight, 1);
  go(Leg.Return, 3);
  expect([surfaces.forest, petals]).toEqual([0, []]);
});

it('quien quiere menos movimiento ve el bosque sin pétalos por el aire', () => {
  const { scene, surfaces, petals, go } = returning(Biome.Ice);
  scene.calm = true;
  go(Leg.LastNight, 1, true);
  go(Leg.Return, 2);
  expect(surfaces.forest).toBeGreaterThan(0);
  expect(petals).toEqual([]);
});

it('si la pantalla se para un momento, el borde sigue donde brotan los bancales', () => {
  const { scene, surfaces, go } = returning(Biome.Volcano);
  go(Leg.LastNight, 1, true);
  go(Leg.Return, FOREST.from / TICK_RATE + 0.3);
  const before = surfaces.forest;
  scene.time += 0.5;
  go(Leg.Return, 1 / TICK_RATE);
  expect(surfaces.forest - before).toBeGreaterThan(FOREST.speed * 0.5);
});
