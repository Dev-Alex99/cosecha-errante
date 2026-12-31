import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BARN,
  Btn,
  Crop,
  LANTERNS,
  PLOTS,
  Stage,
  World,
  computeShell,
  decodeSnapshot,
  encodeSnapshot,
  runState,
  type RunState,
  storeOf,
} from '@ce/shared';
import { TextureSource, Texture } from 'pixi.js';
import { changesBetween } from '../src/changes.ts';
import { ICE, ICE_LIGHT, freezes, lanternLit, lanternOut, thaws } from '../src/entities/ice.ts';
import { Farm } from '../src/render/farm.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { soilsOf } from '../src/render/soils.ts';
import { RunNews } from '../src/run-news.ts';
import { ROUND, press, standing } from './far-away.ts';
import { packedClips } from './packed.ts';
import { table } from './table.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {}, silence() {}, setScene() {}, listenFrom() {}, prepare() {} }));
beforeEach(() => vi.stubGlobal('document', { hidden: false }));

const saying = (more: Partial<RunState>): RunState => ({ ...runState(new World(1), 0), ...more });

it('una parcela se hiela y se suelta a la vista, donde está', () => {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const see = () => decodeSnapshot(encodeSnapshot(w));
  const before = see();
  w.plots[2].frozen = true;
  const iced = see();
  expect(changesBetween(before, iced)).toEqual([{ act: freezes, ...PLOTS[2], a: 0 }]);
  expect(changesBetween(iced, iced)).toEqual([]);
  expect(changesBetween(iced, before)).toEqual([{ act: thaws, ...PLOTS[2], a: 0 }]);
});

describe('deshelar', () => {
  it('se ve al pulsar, y la planta sigue como estaba y donde estaba', () => {
    const far = standing((w) => Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Chili, frozen: true }));
    const { world, drawn, pass } = far;
    const { stock } = world,
      before = stock[Crop.Chili];
    press(far, Btn.Interact);
    expect(drawn.at(-1)!.plots[0]).toMatchObject({ frozen: false, stage: Stage.Ripe, crop: Crop.Chili });
    pass(ROUND);
    expect(new Set(drawn.map(({ plots }) => plots[0].frozen))).toEqual(new Set([false]));
    expect(world.plots[0]).toMatchObject({ frozen: false, stage: Stage.Ripe });
    expect(stock[Crop.Chili]).toBe(before);
  });
});

describe('los faroles', () => {
  const at = (i: number, act: unknown) => ({ act, ...LANTERNS[i] });
  it('se apagan y se encienden una vez, donde están', () => {
    const news = new RunNews(),
      out: (readonly number[])[] = [];
    const cast = { dim: (dimmed: readonly number[]) => void out.push(dimmed) };
    expect(news.lanterns(saying({}), cast)).toEqual([]);
    expect(news.lanterns(saying({ dimmed: [3, 5] }), cast)).toEqual([at(3, lanternOut), at(5, lanternOut)]);
    expect(news.lanterns(saying({ dimmed: [3, 5] }), cast)).toEqual([]);
    expect(news.lanterns(saying({ dimmed: [5] }), cast)).toEqual([at(3, lanternLit)]);
    expect(out).toEqual([[], [3, 5], [3, 5], [5]]);
  });

  it('a quien entra no se le cuenta que ya estaban apagados, ni se apaga uno que no existe', () => {
    const news = new RunNews(),
      out: (readonly number[])[] = [];
    const cast = { dim: (dimmed: readonly number[]) => void out.push(dimmed) };
    expect(news.lanterns(saying({ dimmed: [1, 99] }), cast)).toEqual([]);
    expect(out).toEqual([[1]]);
    news.clear();
    expect(news.lanterns(saying({ dimmed: [2] }), cast)).toEqual([]);
  });
});

it('lo que hay bajo el hielo del almacén ocupa sitio desde que llega la noticia', () => {
  const { game } = table();
  game.welcome(0, 2);
  game.updateRun(saying({ iced: storeOf(2, 0, 1) }));
  expect(game.shell).toEqual({ ...computeShell([]), barn: BARN - 3 });
  game.updateRun(saying({}));
  expect(game.shell).toEqual(computeShell([]));
});

describe('el hielo de una parcela', () => {
  const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
  const assets = {
    sprite: () => new Texture(),
    clip: (name: string) => clips.get(name),
    trails: [4, 5, 6].map((bed) => ({ x: bed, y: 0, steps: [new Texture(), new Texture()] })),
  };
  function watch() {
    const lit: unknown[] = [];
    const scene = {
      assets,
      layers: new Layers(),
      lights: { add: (_x: number, _y: number, light: unknown) => void lit.push(light) },
      time: 50,
    } as unknown as Scene;
    const farm = new Farm(scene, { forest: 0, cardAt: () => undefined, tread() {} }, soilsOf(scene));
    const seen = (frozen: boolean, later: number) => {
      scene.time += later;
      lit.length = 0;
      const plots = [
        { stage: Stage.Growing, crop: Crop.Corn, progress: 0.5, patient: false, compost: false, wild: false, frozen },
      ];
      const news = { tick: 0, content: true };
      farm.drawPlots({ a: news, b: news, t: 1, plots, hintPlot: -1 } as unknown as FrameData);
      const shown = new Set(
        scene.layers.bodies.children.filter((one) => one.visible).map((one) => Reflect.get(one, 'texture') as unknown),
      );
      return Object.entries({ grows: ICE.grows, block: 'rime.block', melts: ICE.melts })
        .filter(([, name]) => clips.get(name)!.layers.body!.some((one) => one && shown.has(one.texture)))
        .map(([part]) => part);
    };
    return { seen, lit };
  }

  it('se cierra, se queda y se rompe, y solo brilla mientras está', () => {
    const { seen, lit } = watch();
    expect(seen(false, 0)).toEqual([]);
    expect(lit).not.toContain(ICE_LIGHT);
    expect(seen(true, 1)).toContain('grows');
    expect(lit).toContain(ICE_LIGHT);
    expect(seen(true, 5)).toContain('block');
    expect(seen(false, 1)).toContain('melts');
    expect(lit).not.toContain(ICE_LIGHT);
    expect(seen(false, 5)).toEqual([]);
  });

  it('quien entra lo ve ya cerrado', () => {
    expect(watch().seen(true, 0)).toContain('block');
  });
});
