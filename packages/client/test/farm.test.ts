import { Texture } from 'pixi.js';
import { expect, it } from 'vitest';
import { Crop, type PickupView, type Snapshot } from '@ce/shared';
import { Farm } from '../src/render/farm.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';

it('lo que hay en el suelo parpadea solo cuando está a punto de desaparecer', () => {
  const scene = { assets: { sprite: () => new Texture() }, layers: new Layers(), time: 0 } as unknown as Scene;
  const farm = new Farm(scene);
  /** In how many of the frames of a second it is seen. */
  const seen = (life: number): number => {
    const pickup: PickupView = { id: 1, crop: Crop.Corn, x: 0, y: 0, life };
    const snapshot = { pickups: new Map([[1, pickup]]) } as Partial<Snapshot> as Snapshot;
    return Array.from({ length: 60 }, (_, frame) => {
      scene.time = frame / 60;
      farm.drawPickups({ a: snapshot, b: snapshot, t: 1 } as FrameData);
      return scene.layers.bodies.children.some((body) => body.visible);
    }).filter(Boolean).length;
  };
  expect(seen(1)).toBe(60);
  expect(seen(0.3)).toBe(60);
  expect(seen(0.1)).toBeGreaterThan(15);
  expect(seen(0.1)).toBeLessThan(45);
});
