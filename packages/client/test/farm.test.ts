import { Texture, TextureSource } from 'pixi.js';
import { expect, it } from 'vitest';
import { Crop, type PickupView, type Snapshot } from '@ce/shared';
import { clipsOf } from '../src/art/atlas.ts';
import { Farm } from '../src/render/farm.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';

const clips = clipsOf(new TextureSource({ width: 2048, height: 2048 }));
const assets = { sprite: () => new Texture(), clip: (name: string) => clips.get(name) };

// One that is drawn frame by frame, and one that is still an image.
it.each([Crop.Corn, Crop.Chili])(
  'lo que hay en el suelo parpadea solo cuando está a punto de desaparecer (%i)',
  (crop) => {
    const scene = { assets, layers: new Layers(), time: 0 } as unknown as Scene;
    const farm = new Farm(scene);
    /** In how many of the frames of a second it is seen. */
    const seen = (life: number): number => {
      const pickup: PickupView = { id: 1, crop, x: 0, y: 0, life };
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
  },
);

it('lo que cae al suelo se ve al llegar la pantalla, y lo que alguien recoge, hasta entonces', () => {
  const scene = { assets, layers: new Layers(), time: 0 } as unknown as Scene;
  const farm = new Farm(scene);
  const loot = (...ids: number[]): Snapshot => {
    const pickups = new Map(ids.map((id) => [id, { id, crop: Crop.Corn, x: id * 10, y: 0, life: 1 }]));
    return { tick: 0, pickups } as Partial<Snapshot> as Snapshot;
  };
  const seen = (a: Snapshot, b: Snapshot, t: number): number[] => {
    farm.drawPickups({ a, b: { ...b, tick: 2 }, t } as FrameData);
    // Its body and its spark are in the same place.
    const places = scene.layers.bodies.children.filter((body) => body.visible).map((body) => body.x);
    return [...new Set(places)].toSorted((x, y) => x - y);
  };
  expect(seen(loot(1, 2), loot(2, 3), 0.25)).toEqual([10, 20]);
  expect(seen(loot(1, 2), loot(2, 3), 1)).toEqual([20, 30]);
  expect(seen(loot(2), loot(2), 1)).toEqual([20]);
});
