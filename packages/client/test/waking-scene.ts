import { Container, TextureSource, Texture, type Sprite } from 'pixi.js';
import {
  CROPS,
  Crop,
  Phase,
  Stage,
  TICK_RATE,
  Upgrade,
  computeStats,
  type CropKind,
  type EnemyView,
  type PlayerView,
  type PlotView,
  type Snapshot,
} from '@ce/shared';
import type { ClipName } from '../src/art/atlas.ts';
import { Farm } from '../src/render/farm.ts';
import { soilsOf } from '../src/render/soils.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Waking } from '../src/render/waking.ts';
import { packedClips } from './packed.ts';

export const SECOND = TICK_RATE;
export const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
export const PATIENCE = computeStats([Upgrade.Patience]).patience;
/** A plant that wakes up after those ticks. */
export const restless = (left: number, crop: CropKind = Crop.Corn, patient = false): PlotView => ({
  stage: Stage.Restless,
  crop,
  progress: 1 - left / (CROPS[crop].restless * (patient ? PATIENCE : 1)),
  patient,
  compost: false,
  wild: false,
  frozen: false,
  waits: false,
});
export const empty: PlotView = {
  stage: Stage.Empty,
  crop: Crop.Corn,
  progress: 0,
  patient: false,
  compost: false,
  wild: false,
  frozen: false,
  waits: false,
};

export interface Around {
  phase?: Snapshot['phase'];
  me?: { x: number; y: number };
  players?: Partial<PlayerView>[];
  enemies?: Partial<EnemyView>[];
}

export function watch({ calm = false } = {}) {
  const lights: { x: number; size: number }[] = [],
    thrown: string[] = [];
  const layers = new Layers();
  const scene = {
    assets: { sprite: () => new Texture(), clip: (name: ClipName) => clips.get(name), trails: [] },
    layers,
    lights: { add: (x: number, _y: number, _light: unknown, size: number) => void lights.push({ x, size }) },
    fx: { add: (name: string) => void thrown.push(name) },
    calm,
    time: 50,
  } as unknown as Scene;
  const farm = new Farm(scene, { forest: 0, tread() {}, cardAt: () => undefined }, soilsOf(scene));
  const waking = new Waking(scene);
  farm.surround(waking);
  const all = function* (from: Container): Generator<Sprite> {
    for (const child of from.children) {
      if (!child.visible) continue;
      if ('texture' in child) yield child as Sprite;
      yield* all(child as Container);
    }
  };
  /** Where each clip of that name is seen, from left to right. */
  const seen = (name: ClipName): { x: number; frame: number }[] => {
    const { body, team, glow } = clips.get(name)!.layers,
      frames = (body ?? team ?? glow)!;
    return [...all(layers.world)]
      .map(({ texture, x }) => ({ x, frame: frames.findIndex((frame) => frame?.texture === texture) }))
      .filter(({ frame }) => frame >= 0)
      .toSorted((one, two) => one.x - two.x);
  };
  const window = { left: -320, top: -180, width: 640, height: 360 };
  return {
    farm,
    waking,
    lights,
    thrown,
    seen,
    layers,
    window,
    /** One frame, those seconds after the page opened. */
    draw: (
      seconds: number,
      plots: PlotView[],
      { phase = Phase.Playing, me = { x: 999, y: 0 }, players = [], enemies = [] }: Around = {},
    ): void => {
      lights.length = 0;
      scene.time = 50 + seconds;
      const news = { tick: 0, content: false, phase, players, enemies: new Map(enemies.entries()) };
      const f = { a: news, b: news, t: 1, plots, hintPlot: -1, me: 0, ...me } as unknown as FrameData;
      farm.drawPlots(f);
      waking.drawSigns(f, window);
    },
  };
}
/** Draws every frame from one moment to another of a plant that wakes up after `whole` seconds. */
export function run(on: ReturnType<typeof watch>, from: number, to: number, plots: (left: number) => PlotView[]): void {
  for (let s = from; s <= to; s += 1 / 30) on.draw(s, plots((6 - s) * SECOND));
}
