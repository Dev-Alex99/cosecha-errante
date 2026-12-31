import { TextureSource, type Sprite } from 'pixi.js';
import { expect, it } from 'vitest';
import { Crop, PLOTS, Stage, WAY, type PlotView } from '@ce/shared';
import { CROP_CARDS } from '../src/entities/index.ts';
import { LAG, SLEEP } from '../src/entities/vigil.ts';
import { createStance } from '../src/render/clips.ts';
import { Figure } from '../src/render/figure.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { Vigil } from '../src/render/vigil.ts';
import { packedClips } from './packed.ts';

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
const far = (i: number): number => Math.hypot(PLOTS[i].x - WAY.from.x, PLOTS[i].y - WAY.from.y);
const byLag = [...PLOTS.keys()].toSorted((i, j) => far(i) - far(j));
const [NEAR, FAR] = [byLag[0], byLag.at(-1)!];

function watch({ calm = false, arrived = true } = {}) {
  const lights: number[] = [],
    motes: number[] = [];
  const scene = {
    assets: { clip: (name: string) => (arrived ? clips.get(name)! : { ...clips.get(name)!, layers: {} }) },
    layers: new Layers(),
    lights: { add: (_x: number, _y: number, _light: unknown, _size = 1, part = 1) => void lights.push(part) },
    fx: { add: () => void motes.push(1) },
    calm,
    time: 50,
  } as unknown as Scene;
  const vigil = new Vigil(scene);
  const plants = PLOTS.map(
    () => new Figure(scene.layers, clips.get(CROP_CARDS[Crop.Corn].asleep)!.layers.body![0]!.texture),
  );
  /** What is seen of that plot after those seconds: which of its pictures, how tall and with how much light, or null. */
  const see = (i: number, seconds: number, waits: boolean, stage: number = Stage.Ripe) => {
    const plot = { stage, crop: Crop.Corn, waits } as PlotView;
    let isDrawn = false;
    const tall = new Set<number>();
    for (let n = 0; n <= Math.round(seconds * 60); n++) {
      if (n > 0) scene.time += 1 / 60;
      lights.length = 0;
      isDrawn = vigil.draw(i, plot, plants[i], 0, 0, createStance());
      tall.add(plants[i].body.scale.y);
    }
    const frame = clips
      .get(CROP_CARDS[Crop.Corn].asleep)!
      .layers.body!.findIndex((one) => one?.texture === (plants[i].body as Sprite).texture);
    return isDrawn ? { frame, tall, light: lights[0] ?? 0, tint: plants[i].body.tint } : null;
  };
  return { see, motes };
}

it('una planta que vela la bestia da cabezadas, se duerme y respira con una luz que va y viene', () => {
  const { see, motes } = watch();
  expect(see(NEAR, 1, false)).toBeNull();
  const nods = see(NEAR, LAG[NEAR] + SLEEP.nods / 2, true)!;
  expect(nods.frame).toBe(0);
  expect(motes).toEqual([]);
  const sleeps = see(NEAR, SLEEP.breath.every * 2, true)!;
  expect(sleeps.frame).toBe(1);
  expect(sleeps.light).toBeGreaterThan(nods.light);
  // Warmer the deeper it sleeps.
  expect(sleeps.tint).toBe(SLEEP.tint(1));
  expect(sleeps.tint & 255).toBeLessThan(nods.tint & 255);
  expect(Math.max(...sleeps.tall)).toBeGreaterThan(1);
  expect(Math.min(...sleeps.tall)).toBeLessThan(1);
  expect(motes.length).toBeGreaterThan(0);
});

it('al volver alguien se despereza y vuelve a ser como las demás, y la de más lejos, después', () => {
  const { see } = watch();
  for (const i of [NEAR, FAR]) expect(see(i, 0, true)!.frame).toBe(1);
  expect(LAG[FAR]).toBeGreaterThan(LAG[NEAR] + 0.3);
  const soon = LAG[NEAR] + 0.1;
  // Awake, it has no light of its own any more.
  expect(see(NEAR, soon, false)).toMatchObject({ frame: 2, light: 0 });
  // It has not got there yet: it starts counting now, and it is still asleep after the same time.
  expect(see(FAR, soon, false)!.frame).toBe(1);
  expect(see(FAR, LAG[FAR] - soon + 0.1, false)!.frame).toBe(2);
  expect(see(FAR, SLEEP.stretches, false)).toBeNull();
});

it('quien sale y vuelve antes de que se duerma no la ve desperezarse', () => {
  const { see } = watch();
  see(FAR, 0.1, false);
  expect(see(FAR, LAG[FAR] / 2, true)).toBeNull();
  expect(see(FAR, 0, false)).toBeNull();
  // Nor later, when its turn to stretch would have come.
  expect(see(FAR, LAG[FAR] + 0.1, false)).toBeNull();
});

it('lo que crece no se duerme, ni nada mientras no han llegado sus dibujos', () => {
  expect(watch().see(NEAR, 1, true, Stage.Growing)).toBeNull();
  expect(watch({ arrived: false }).see(NEAR, 1, true)).toBeNull();
});

it('para quien quiere menos movimiento, solo cambia de postura', () => {
  const { see, motes } = watch({ calm: true });
  const { frame, tall, light } = see(NEAR, SLEEP.breath.every, true)!;
  expect([frame, tall.size, motes.length]).toEqual([1, 1, 0]);
  expect(light).toBeGreaterThan(0);
  expect(see(NEAR, LAG[NEAR] + 0.2, false)).toMatchObject({ frame: 2, tall: new Set([1]) });
});
