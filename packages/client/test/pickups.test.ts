import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { expect, it } from 'vitest';
import { Crop, type PickupView, type Snapshot } from '@ce/shared';
import { HEART_DEPTH } from '../src/entities/beast.ts';
import { Farm } from '../src/render/farm.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { soilsOf } from '../src/render/soils.ts';
import { packedClips } from './packed.ts';

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
const assets = { sprite: () => new Texture(), clip: (name: string) => clips.get(name), trails: [] };
const land = { forest: 0, cardAt: () => undefined, tread: () => {} };

// One that is drawn frame by frame, and one that is still an image.
it.each([Crop.Corn, Crop.Chili])(
  'lo que hay en el suelo parpadea solo cuando está a punto de desaparecer (%i)',
  (crop) => {
    const scene = { assets, layers: new Layers(), time: 0 } as unknown as Scene;
    const farm = new Farm(scene, land, soilsOf(scene));
    /** In how many of the frames of a second it is seen. */
    const seen = (going: number): number => {
      const pickup: PickupView = { id: 1, crop, x: 0, y: 0, units: 1, going, stays: false };
      const snapshot = { pickups: new Map([[1, pickup]]) } as Partial<Snapshot> as Snapshot;
      return Array.from({ length: 60 }, (_, frame) => {
        scene.time = frame / 60;
        farm.drawPickups({ a: snapshot, b: snapshot, t: 1 } as FrameData);
        return scene.layers.bodies.children.some((body) => body.visible);
      }).filter(Boolean).length;
    };
    expect(seen(0)).toBe(60);
    expect(seen(1)).toBeGreaterThan(15);
    expect(seen(1)).toBeLessThan(45);
  },
);

it('lo que cae detrás del corazón se dibuja delante de él, y lo demás, donde está', () => {
  const scene = { assets, layers: new Layers(), time: 0 } as unknown as Scene;
  const farm = new Farm(scene, land, soilsOf(scene));
  const before = (x: number, y: number): boolean => {
    const pickups = new Map([[1, { id: 1, crop: Crop.Corn, x, y, units: 5, going: 0 }]]);
    const snapshot = { pickups } as Partial<Snapshot> as Snapshot;
    farm.drawPickups({ a: snapshot, b: snapshot, t: 1 } as FrameData);
    return scene.layers.crowd.all.filter(({ sprite }) => sprite.visible).every(({ depth }) => depth > HEART_DEPTH);
  };
  expect(before(2, -12)).toBe(true);
  expect(before(-20, -40)).toBe(true);
  expect(before(0, 20)).toBe(true);
  for (const [x, y] of [
    [40, -12],
    [-40, -12],
    [2, -60],
  ])
    expect(before(x, y)).toBe(false);
});

it('un montón crece con lo que tiene sin mover lo que ya se veía, y solo parpadea lo que está a punto de irse', () => {
  const scene = { assets, layers: new Layers(), time: 0 } as unknown as Scene;
  const farm = new Farm(scene, land, soilsOf(scene));
  /** Where there is fruit, in the frames of a second in which there is the least. */
  const seen = (units: number, going = 0): string[] => {
    const pickups = new Map([[1, { id: 1, crop: Crop.Corn, x: 0, y: 0, units, going }]]);
    const snapshot = { pickups } as Partial<Snapshot> as Snapshot;
    const frames = Array.from({ length: 60 }, (_, frame) => {
      scene.time = frame / 60;
      farm.drawPickups({ a: snapshot, b: snapshot, t: 1 } as FrameData);
      const bodies = scene.layers.bodies.children.filter((body) => body.visible);
      return [...new Set(bodies.map((body) => `${body.x} ${body.y}`))];
    });
    return frames.toSorted((a, b) => a.length - b.length)[0];
  };
  const sizes = [1, 2, 3, 4, 5, 6, 8, 12, 20, 31].map((units) => seen(units));
  for (const [i, heap] of sizes.slice(1).entries()) {
    expect(heap.length).toBeGreaterThanOrEqual(sizes[i].length);
    expect(heap).toEqual(expect.arrayContaining(sizes[i]));
  }
  expect(sizes.map((heap) => heap.length)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10, 10]);
  expect(seen(5, 2)).toEqual(sizes[2]);
  expect(seen(5, 5)).toEqual([]);
  // Of those that are not drawn one by one, at least one blinks.
  expect(seen(31, 1)).toHaveLength(9);
});

it('lo que cae al suelo se ve al llegar la pantalla, y lo que alguien recoge, hasta entonces', () => {
  const scene = { assets, layers: new Layers(), time: 0 } as unknown as Scene;
  const farm = new Farm(scene, land, soilsOf(scene));
  const loot = (...ids: number[]): Snapshot => {
    const pickups = new Map(ids.map((id) => [id, { id, crop: Crop.Corn, x: id * 10, y: 0, units: 1, going: 0 }]));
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

it('lo que dejó un jefe no bota ni parpadea, y su corona se abre una vez, al caer', () => {
  const scene = { assets, layers: new Layers(), time: 0 } as unknown as Scene;
  const farm = new Farm(scene, land, soilsOf(scene));
  const empty = { tick: 0, pickups: new Map() } as Partial<Snapshot> as Snapshot;
  const withOne = (stays: boolean): Snapshot => {
    const pickup: PickupView = { id: 1, crop: Crop.Corn, x: 0, y: 60, units: 1, going: 0, stays };
    return { tick: 2, pickups: new Map([[1, pickup]]) } as Partial<Snapshot> as Snapshot;
  };
  /** The different images in the frames of two seconds, from that one. */
  const images = (a: Snapshot, b: Snapshot, from: number): number => {
    const seen = new Set<string>();
    for (let frame = 0; frame < 120; frame++) {
      scene.time = from + frame / 60;
      farm.drawPickups({ a, b, t: 1 } as FrameData);
      const bodies = scene.layers.bodies.children.filter((body) => body.visible) as Sprite[];
      seen.add(bodies.map(({ texture }) => texture.uid).join());
    }
    return seen.size;
  };
  expect(images(withOne(false), withOne(false), 0)).toBeGreaterThan(1);
  farm.drawPickups({ a: empty, b: empty, t: 1 } as FrameData);
  expect(images(empty, withOne(true), 5)).toBeGreaterThan(3);
  expect(images(withOne(true), withOne(true), 7)).toBe(1);
  // Whoever comes in later finds it open.
  farm.drawPickups({ a: empty, b: empty, t: 1 } as FrameData);
  expect(images(withOne(true), withOne(true), 20)).toBe(1);
});

it('la corona va detrás de lo que rodea, desaparece con ello, y todo lo que dejó un jefe está en la misma postura', () => {
  const scene = { assets, layers: new Layers(), time: 0.4 } as unknown as Scene;
  const farm = new Farm(scene, land, soilsOf(scene));
  const wreath = new Set(clips.get('wreath.opens')!.layers.body!.map((frame) => frame?.texture.uid));
  /** Of each thing that is seen, whether it is a wreath, its image and its depth. */
  const seen = (...ids: number[]) => {
    const pickups = new Map(
      ids.map((id) => [id, { id, crop: Crop.Corn, x: id * 40, y: 60, units: 1, going: 0, stays: true }]),
    );
    const snapshot = { pickups } as Partial<Snapshot> as Snapshot;
    farm.drawPickups({ a: snapshot, b: snapshot, t: 1 } as FrameData);
    return scene.layers.crowd.all
      .filter(({ sprite }) => sprite.visible)
      .map(({ sprite, depth }) => ({ around: wreath.has(sprite.texture.uid), image: sprite.texture.uid, depth }));
  };
  const all = seen(1, 2, 3);
  const [around, fruit] = [true, false].map((is) => all.filter((one) => one.around === is));
  expect([around.length, new Set(fruit.map(({ image }) => image)).size]).toEqual([3, 1]);
  expect(Math.max(...around.map(({ depth }) => depth))).toBeLessThan(Math.min(...fruit.map(({ depth }) => depth)));
  expect(seen(2).filter((one) => one.around)).toHaveLength(1);
  expect(seen()).toEqual([]);
});
