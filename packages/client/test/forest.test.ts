import type { Sprite } from 'pixi.js';
import { expect, it } from 'vitest';
import { Biome, Leg, Phase, World, decodeSnapshot, encodeSnapshot } from '@ce/shared';
import { Beast } from '../src/render/beast.ts';
import type { FrameData } from '../src/render/moment.ts';
import { FLOWERS } from '../src/entities/land.ts';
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
      beast.draw(1 / 30, { a: s, b: s, t: 1, biome: Biome.Ice } as FrameData, FRAME);
    }
    return (scene.layers.land.children as Sprite[]).filter((one) => one.visible && open.has(one.texture)).length;
  };
  expect(flowers({ leg: Leg.LastNight })).toBe(0);
  expect(flowers({ leg: Leg.Return })).toBeGreaterThan(10);
  expect(flowers({ leg: Leg.Return, phase: Phase.Lost })).toBe(0);
});
