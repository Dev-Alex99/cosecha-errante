import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { Crop, Leg, PLOTS, Stage, TICK_RATE, type PickupView, type PlotView, type Snapshot } from '@ce/shared';
import { lengthOf } from '../src/art/timeline.ts';
import { BED, BED_EVERY, FOREST, RICH, SOIL, forestAt } from '../src/entities/land.ts';
import { CROP_CARDS } from '../src/entities/index.ts';
import { CRADLE } from '../src/entities/upgrades/patience.ts';
import { Farm } from '../src/render/farm.ts';
import { Vigil } from '../src/render/vigil.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { soilsOf } from '../src/render/soils.ts';
import { packedClips } from './packed.ts';

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
/** Of the path to each bed that opens, two steps. */
const trails = [4, 5, 6].map((bed) => ({ x: bed, y: 0, steps: [new Texture(), new Texture()] }));
const assets = { sprite: () => new Texture(), clip: (name: string) => clips.get(name), trails };

/** The meadow, where the paths of the beds are pictures of their own. */
const trodden: number[] = [];
const land = { forest: 0, cardAt: () => undefined, tread: (bed: number, steps: number) => void (trodden[bed] = steps) };

// One that is drawn frame by frame, and one that is still an image.
it.each([Crop.Corn, Crop.Chili])(
  'lo que hay en el suelo parpadea solo cuando está a punto de desaparecer (%i)',
  (crop) => {
    const scene = { assets, layers: new Layers(), time: 0 } as unknown as Scene;
    const farm = new Farm(scene, land, soilsOf(scene));
    /** In how many of the frames of a second it is seen. */
    const seen = (going: number): number => {
      const pickup: PickupView = { id: 1, crop, x: 0, y: 0, units: 1, going };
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

it('una planta que va a despertar se ve también sin lo que la rodea, que llega después', () => {
  const scene = { assets, layers: new Layers(), lights: { add() {} }, time: 50 } as unknown as Scene;
  const farm = new Farm(scene, land, soilsOf(scene));
  const news = { tick: 0, content: false };
  const plots: PlotView[] = [
    {
      stage: Stage.Restless,
      crop: Crop.Corn,
      progress: 0.5,
      patient: false,
      compost: false,
      frozen: false,
      waits: false,
    },
  ];
  farm.drawPlots({ a: news, b: news, t: 1, plots, hintPlot: -1 } as unknown as FrameData);
  const own = new Set(clips.get('corn.restless')!.layers.body!.map((one) => one?.texture));
  const drawn = (scene.layers.bodies.children as Sprite[]).filter((sprite) => sprite.visible);
  expect(drawn.some(({ texture }) => own.has(texture))).toBe(true);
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

describe('la cesta de lo que riega quien tiene paciencia', () => {
  const lights: unknown[] = [];
  const scene = (): Scene =>
    ({
      assets,
      layers: new Layers(),
      lights: { add: (_x: number, _y: number, light: unknown) => void lights.push(light) },
      time: 50,
    }) as unknown as Scene;
  const plot = (stage: number, patient: boolean): PlotView => ({
    stage,
    crop: Crop.Corn,
    progress: 0,
    patient,
    compost: false,
    frozen: false,
    waits: false,
  });
  /** Which of its clips is seen those ticks after the page opened, in the first plot. */
  function watch() {
    const s = scene(),
      farm = new Farm(s, land, soilsOf(s));
    const names = [CRADLE.woven, CRADLE.still, CRADLE.holds, CRADLE.opens];
    // What shines is what tells one from another: they share the wicker.
    const owned = names.map((name) => {
      const { glow } = clips.get(name)!.layers;
      return [name, new Set(glow!.map((frame) => frame?.texture))] as const;
    });
    return (ticks: number, view: PlotView): string[] => {
      s.time = 50 + ticks / TICK_RATE;
      const news = { tick: 0, content: false };
      farm.drawPlots({ a: news, b: news, t: 1, plots: [view], hintPlot: -1 } as unknown as FrameData);
      const drawn = (s.layers.bodies.children as Sprite[]).filter((sprite) => sprite.visible);
      return owned.filter(([, own]) => drawn.some(({ texture }) => own.has(texture))).map(([name]) => name);
    };
  }

  it('se teje al regar, aguanta cuando la planta se inquieta y se abre con ella', () => {
    const see = watch();
    expect(see(0, plot(Stage.Dry, false))).toEqual([]);
    expect(see(1, plot(Stage.Growing, true))).toEqual([]);
    expect(see(5, plot(Stage.Growing, true))).toEqual([CRADLE.woven]);
    expect(see(30, plot(Stage.Growing, true))).toEqual([CRADLE.still]);
    expect(see(60, plot(Stage.Ripe, true))).toEqual([CRADLE.still]);
    expect(see(90, plot(Stage.Restless, true))).toEqual([CRADLE.holds]);
    see(120, plot(Stage.Empty, false));
    expect(see(122, plot(Stage.Empty, false))).toEqual([CRADLE.opens]);
    expect(see(150, plot(Stage.Empty, false))).toEqual([]);
  });

  it('alumbra un poco mientras aguanta, y lo que regó otro no', () => {
    const see = watch();
    lights.length = 0;
    see(0, plot(Stage.Growing, false));
    expect(lights).not.toContain(CRADLE.light);
    see(1, plot(Stage.Growing, true));
    expect(lights).toContain(CRADLE.light);
  });

  it('se va con su bancal si en otra partida hay menos', () => {
    const s = scene(),
      farm = new Farm(s, land, soilsOf(s)),
      news = { tick: 0, content: false };
    const see = (plots: PlotView[]): number => {
      farm.drawPlots({ a: news, b: news, t: 1, plots, hintPlot: -1 } as unknown as FrameData);
      return s.layers.bodies.children.filter((sprite) => sprite.visible).length;
    };
    expect(see([plot(Stage.Growing, true)])).toBeGreaterThan(0);
    expect(see([])).toBe(0);
  });

  it('no sale en lo que regó otro', () => {
    const see = watch();
    for (const stage of Object.values(Stage)) expect(see(stage * 5, plot(stage, false))).toEqual([]);
  });

  it('está hecha para quien llega después, y si el servidor no riega desaparece sin más', () => {
    const see = watch();
    expect(see(0, plot(Stage.Growing, true))).toEqual([CRADLE.still]);
    expect(see(1, plot(Stage.Dry, false))).toEqual([]);
  });
});

describe('el bosque que vuelve con la Reina', () => {
  const EMPTY: PlotView = {
    stage: Stage.Empty,
    crop: Crop.Corn,
    progress: 0.8,
    patient: false,
    compost: false,
    frozen: false,
    waits: false,
  };
  const grown = { ...EMPTY, stage: Stage.Growing };
  /** How far the forest has got by then. */
  const reach = (ticks: number): number => (Math.max(0, ticks - FOREST.from) * FOREST.speed) / TICK_RATE;
  /** Which plots have a plant those ticks later, and which of them is still a sprout. */
  function watch() {
    const scene = { assets, layers: new Layers(), lights: { add() {} }, time: 50 } as unknown as Scene;
    const farm = new Farm(scene, land, soilsOf(scene));
    const { sprout } = CROP_CARDS[Crop.Corn].clips;
    const young = new Set(clips.get(sprout.clip)!.layers.body!.map((frame) => frame?.texture));
    return (ticks: number, leg: Leg, plots: readonly PlotView[]) => {
      scene.time = 50 + ticks / TICK_RATE;
      land.forest = leg === Leg.Return ? reach(ticks) : 0;
      farm.drawPlots({ a: { tick: 0 }, b: { tick: 0, leg }, t: 1, plots, hintPlot: -1 } as unknown as FrameData);
      const shown = (scene.layers.bodies.children as Sprite[]).filter((s) => s.visible);
      return plots.map((_, i) => {
        const here = shown.filter(({ x, y }) => x === PLOTS[i].x && Math.abs(y - PLOTS[i].y) < 12);
        return here.length === 0 ? 'nada' : here.some(({ texture }) => young.has(texture)) ? 'brote' : 'alta';
      });
    };
  }

  it('sale del corazón: cada bancal vacío brota cuando le llega, y lo que ya había no se va', () => {
    const see = watch(),
      empty = PLOTS.map((_, i) => (i === 0 ? grown : EMPTY)),
      full = PLOTS.map(() => grown);
    expect(see(0, Leg.LastNight, empty).filter((one) => one !== 'nada')).toEqual(['alta']);
    for (const ticks of [1, 20, 41, 51, 61, 71, 81])
      expect(see(ticks, Leg.Return, full), `a los ${ticks} ticks`).toEqual(
        PLOTS.map((_, i) => {
          const since = ticks - forestAt(i);
          return i === 0 ? 'alta' : since < 0 ? 'nada' : since < FOREST.sprouts ? 'brote' : 'alta';
        }),
      );
  });

  it('donde hay menos bancales, brotan solo los que están abiertos', () => {
    const see = watch(),
      few = PLOTS.slice(0, 6);
    see(
      0,
      Leg.LastNight,
      few.map(() => EMPTY),
    );
    const seen = see(
      90,
      Leg.Return,
      few.map(() => grown),
    );
    expect(seen).toEqual(few.map(() => 'alta'));
  });

  it('la tierra se moja cuando le llega, y seca es la que falta por regar', () => {
    const wet = new Texture(),
      sprite = (name: string): Texture => (name === SOIL.wet ? wet : Texture.EMPTY);
    const scene = { assets: { ...assets, sprite }, layers: new Layers(), lights: { add() {} }, time: 50 };
    const soils = soilsOf(scene as unknown as Scene),
      farm = new Farm(scene as unknown as Scene, land, soils);
    const isWet = (forest: number, leg: Leg, stage: number): boolean => {
      land.forest = forest;
      const plots = [{ ...EMPTY, stage }];
      farm.drawPlots({ a: { tick: 0 }, b: { tick: 0, leg }, t: 1, plots, hintPlot: -1 } as unknown as FrameData);
      return soils[0].texture === wet;
    };
    expect(isWet(0, Leg.Road, Stage.Dry)).toBe(false);
    expect(isWet(0, Leg.Road, Stage.Ripe)).toBe(true);
    expect(isWet(0, Leg.LastNight, Stage.Empty)).toBe(false);
    expect(isWet(0, Leg.Return, Stage.Growing)).toBe(false);
    expect(isWet(reach(90), Leg.Return, Stage.Growing)).toBe(true);
  });

  it('quien llega después lo encuentra crecido', () => {
    expect(
      new Set(
        watch()(
          1,
          Leg.Return,
          PLOTS.map(() => grown),
        ),
      ),
    ).toEqual(new Set(['alta']));
  });
});

describe('un bancal que se abre', () => {
  const EMPTY: PlotView = {
    stage: Stage.Empty,
    crop: Crop.Corn,
    progress: 0,
    patient: false,
    compost: false,
    frozen: false,
    waits: false,
  };
  function scenery() {
    const scene = { assets, layers: new Layers(), lights: { add() {} }, time: 50 } as unknown as Scene;
    const farm = new Farm(scene, land, soilsOf(scene));
    const { soil, bodies } = scene.layers;
    const at = (s: Sprite, { x, y }: { x: number; y: number }): boolean => s.x === x && s.y === y;
    return {
      farm,
      /** What is seen those ticks later with that many plots: paths, plots with their earth and what grows around. */
      see: (ticks: number, plots: readonly PlotView[]) => {
        scene.time = 50 + ticks / TICK_RATE;
        farm.drawPlots({ a: {}, b: {}, t: 1, plots, hintPlot: -1 } as unknown as FrameData);
        const shown = (soil.children as Sprite[]).filter((s) => s.visible);
        return {
          paths: trails.map(({ steps }) => steps.findIndex((step) => shown.some((s) => s.texture === step))),
          soils: PLOTS.flatMap((plot, i) => (shown.some((s) => at(s, plot)) ? [i] : [])),
          hems: shown.filter((s) => s.anchor.y > 0.6).length,
          /** Which way each one looks. */
          turned: shown.filter((s) => s.anchor.y > 0.6).map((s) => Math.sign(s.scale.x)),
          at: shown.filter((s) => trails.some(({ steps }) => steps.includes(s.texture))).map(({ x }) => x),
          breaking: bodies.children.filter((s) => s.visible).length,
        };
      },
    };
  }
  const many = (count: number): PlotView[] => Array.from({ length: count }, () => ({ ...EMPTY }));
  const upTo = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
  const BREAKS = clips.get(BED.breaks)!.timeline.blow;

  it('in the menu there is as much earth as when a game starts for one, and it does not jump on going into it', () => {
    const soils = soilsOf({ assets, layers: new Layers() } as unknown as Scene);
    expect(soils.flatMap(({ visible }, i) => (visible ? [i] : []))).toEqual(upTo(12));
  });

  it('no está hasta que hace falta, y quien llega después lo encuentra ya hecho', () => {
    const { see } = scenery();
    expect(see(0, many(12))).toMatchObject({ paths: [-1, -1, -1], soils: upTo(12), hems: 0, breaking: 0 });
    expect(see(1, many(18))).toMatchObject({ paths: [1, 1, -1], soils: upTo(18), hems: 4, breaking: 0 });
    // Each path in its place, and what grows at both ends does not look the same way.
    expect(see(1, many(18))).toMatchObject({ at: [4, 5], turned: [1, -1, 1, -1] });
    // Another game, with fewer.
    expect(see(2, many(12))).toMatchObject({ paths: [-1, -1, -1], soils: upTo(12), hems: 0 });
  });

  it('primero el camino, después la tierra de cada parcela y al final lo que brota', () => {
    const { farm, see } = scenery();
    farm.open(4);
    const now = (ticks: number) => see(ticks, many(18));
    expect(now(0.1)).toMatchObject({ paths: [0, -1, -1], soils: upTo(12), hems: 0, breaking: 0 });
    expect(now(BED.trail - 0.5).paths[0]).toBe(1);
    // The earth swells before it opens.
    expect(now(BED.after[0] + BREAKS - 0.5)).toMatchObject({ soils: upTo(12) });
    expect(now(BED.after[0] + BREAKS - 0.5).breaking).toBeGreaterThan(0);
    expect(now(BED.after[0] + BREAKS + 0.1).soils).toEqual(upTo(13));
    expect(now(BED.after[2] + BREAKS + 0.1).soils).toEqual(expect.arrayContaining(upTo(15)));
    expect(now(90)).toMatchObject({ paths: [1, 1, -1], soils: upTo(18), hems: 4, breaking: 0 });
  });

  it('acaba cuando dice, y ni un momento antes', () => {
    const { farm, see } = scenery();
    farm.open(4);
    const last = BED.hems.at(-1)!.after,
      grown = clips.get(BED.hem)!.timeline;
    expect(BED.lasts).toBe(last + lengthOf(grown));
    expect(see(BED.lasts, many(15))).toMatchObject({ paths: [1, -1, -1], soils: upTo(15), hems: 2, breaking: 0 });
  });

  it('el segundo espera su turno, y lo que ya se ha plantado se ve en su tierra', () => {
    const { farm, see } = scenery();
    farm.open(4);
    expect(see(BED_EVERY - 0.5, many(18)).paths).toEqual([expect.any(Number), -1, -1]);
    expect(see(BED_EVERY + 0.5, many(18)).paths[1]).toBe(0);
    const plots = many(18);
    plots[17] = { ...EMPTY, stage: Stage.Dry };
    expect(see(0.5, plots).soils).toContain(17);
  });

  it('una travesía con menos que empieza a mitad de abrirse no deja nada a medias', () => {
    const { farm, see } = scenery();
    farm.open(4);
    const halfway = BED.after[0] + BREAKS - 0.5;
    expect(see(halfway, many(18)).breaking).toBeGreaterThan(0);
    expect(see(halfway, many(12))).toMatchObject({ paths: [-1, -1, -1], hems: 0, breaking: 0 });
    const plots = many(18);
    plots[17] = { ...EMPTY, stage: Stage.Ripe };
    expect(see(200, plots).breaking).toBeGreaterThan(0);
    expect(see(200, many(12)).breaking).toBe(0);
  });
});

it('lo que crece suelta hojas mientras la bestia está contenta, y lo demás no', () => {
  const scene = { assets, layers: new Layers(), lights: { add() {} }, time: 0 } as unknown as Scene;
  const farm = new Farm(scene, land, soilsOf(scene));
  const leaves = new Set(clips.get('bloom.vigor')!.layers.glow!.flatMap((frame) => frame?.texture ?? []));
  const STAGES: number[] = [Stage.Growing, Stage.Ripe, Stage.Dry, Stage.Growing];
  const plots = PLOTS.map((_, i) => ({
    stage: STAGES[i] ?? Stage.Empty,
    crop: Crop.Corn,
    progress: 0.5,
    patient: false,
    compost: false,
    frozen: false,
    waits: false,
  }));
  const news = (content: boolean, tick: number): Snapshot => ({ content, tick }) as Partial<Snapshot> as Snapshot;
  /** Over which plots some are seen in that frame. */
  const over = (frame: number, a: boolean, b: boolean, t = 1): number[] => {
    scene.time = frame / 30;
    farm.drawPlots({ a: news(a, 0), b: news(b, 2), t, plots, hintPlot: -1 } as Partial<FrameData> as FrameData);
    return (scene.layers.bodies.children as Sprite[])
      .filter((body) => body.visible && leaves.has(body.texture))
      .map((body) => PLOTS.findIndex(({ x, y }) => x === body.x && y + 6 === body.y));
  };
  const FRAMES = Array.from({ length: 200 }, (_, frame) => frame);
  /** And in a few seconds. */
  const seen = (a: boolean, b: boolean, t = 1): number[] =>
    [...new Set(FRAMES.flatMap((frame) => over(frame, a, b, t)))].toSorted((x, y) => x - y);
  expect(seen(true, true)).toEqual([0, 3]);
  expect(seen(false, true)).toEqual([0, 3]);
  // Until it is harvested.
  plots[0].stage = Stage.Empty;
  expect(seen(true, true)).toEqual([3]);
  expect(seen(false, false)).toEqual([]);
  // When the screen gets there.
  expect(seen(false, true, 0.2)).toEqual([]);
  // A new game with fewer plots leaves none in the air.
  const frame = FRAMES.find((one) => over(one, true, true).includes(3))!;
  expect(over(frame, true, true)).toEqual([3]);
  plots.length = 3;
  expect(over(frame, true, true)).toEqual([]);
});

it('la tierra con abono se ve bajo lo que crece con él, y en ningún otro sitio', () => {
  const scene = { assets, layers: new Layers(), lights: { add() {} }, time: 0 } as unknown as Scene;
  const farm = new Farm(scene, land, soilsOf(scene));
  const earth = new Set(Object.values(clips.get(RICH.clip)!.layers).flatMap((frames) => frames.map((f) => f?.texture)));
  const plots = PLOTS.slice(0, 3).map((_, i) => ({
    stage: Stage.Growing,
    crop: Crop.Corn,
    progress: 0.5,
    patient: false,
    compost: i === 1,
    frozen: false,
    waits: false,
  }));
  const news = { tick: 0, content: false };
  const under = (): number[] => {
    farm.drawPlots({ a: news, b: news, t: 1, plots, hintPlot: -1 } as unknown as FrameData);
    return (scene.layers.bodies.children as Sprite[])
      .filter((body) => body.visible && earth.has(body.texture))
      .map(({ x, y }) => PLOTS.findIndex((plot) => plot.x === x && plot.y + 6 === y));
  };
  expect(new Set(under())).toEqual(new Set([1]));
  plots[1].compost = false;
  expect(under()).toEqual([]);
  // Nor does any stay from a game with more plots.
  plots[2].compost = true;
  expect(new Set(under())).toEqual(new Set([2]));
  plots.length = 2;
  expect(under()).toEqual([]);
});

it('lo maduro que vela la bestia se ve dormido y sin su luz, y bajo el hielo, como estaba', () => {
  const lights: unknown[] = [];
  const scene = {
    assets,
    layers: new Layers(),
    lights: { add: (_x: number, _y: number, light: unknown) => void lights.push(light) },
    fx: { add() {} },
    time: 50,
  } as unknown as Scene;
  const farm = new Farm(scene, land, soilsOf(scene));
  const see = (waits: boolean, frozen = false, stage: number = Stage.Ripe) => {
    const news = { tick: 0, content: false };
    const plot = { stage, crop: Crop.Corn, progress: 0.5, patient: false, compost: false, frozen, waits };
    lights.length = 0;
    farm.drawPlots({ a: news, b: news, t: 1, plots: [plot], hintPlot: -1 } as unknown as FrameData);
    const seen = new Set((scene.layers.bodies.children as Sprite[]).flatMap((s) => (s.visible ? [s.texture] : [])));
    const isAsleep = clips.get(CROP_CARDS[Crop.Corn].asleep)!.layers.body!.some((one) => one && seen.has(one.texture));
    return { isAsleep, shines: lights.includes(CROP_CARDS[Crop.Corn].lights.ripe) };
  };
  // Until its part of the code arrives it looks as always.
  expect(see(true)).toEqual({ isAsleep: false, shines: true });
  // Also what was about to wake up: it waits as the rest.
  expect(see(true, false, Stage.Restless)).toEqual({ isAsleep: false, shines: true });
  farm.vigil = new Vigil(scene);
  expect(see(true, true)).toEqual({ isAsleep: false, shines: true });
  expect(see(true)).toEqual({ isAsleep: true, shines: false });
  // Whatever it does while it wakes up goes before stretching.
  farm.waking = {
    clipOf: () => CROP_CARDS[Crop.Corn].clips.restless,
    left: [9],
    draw() {},
  } as unknown as Farm['waking'];
  expect(see(false, false, Stage.Restless).isAsleep).toBe(false);
});
