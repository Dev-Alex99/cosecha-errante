import { TextureSource, Texture, type Container, type Sprite } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import {
  CROPS,
  Crop,
  Ev,
  PLOTS,
  Stage,
  TICK_RATE,
  Upgrade,
  World,
  computeStats,
  decodeSnapshot,
  encodeSnapshot,
  type CropKind,
  type GameEvent,
  type PlotView,
} from '@ce/shared';
import type { ClipName } from '../src/art/atlas.ts';
import { lengthOf } from '../src/art/timeline.ts';
import { CROP_CARDS } from '../src/entities/index.ts';
import {
  BEATS,
  JUST_IN_TIME,
  SAVED,
  WAKING,
  actOf,
  beatsGone,
  mostUrgent,
  petalsOf,
  rescueOf,
  ticksLeft,
} from '../src/entities/waking.ts';
import { Farm } from '../src/render/farm.ts';
import { signPlace } from '../src/render/framing.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { packedClips } from './packed.ts';

const SECOND = TICK_RATE;
const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
const PATIENCE = computeStats([Upgrade.Patience]).patience;
/** A plant that wakes up after those ticks. */
const restless = (left: number, crop: CropKind = Crop.Corn, patient = false): PlotView => ({
  stage: Stage.Restless,
  crop,
  progress: 1 - left / (CROPS[crop].restless * (patient ? PATIENCE : 1)),
  patient,
});
const empty: PlotView = { stage: Stage.Empty, crop: Crop.Corn, progress: 0, patient: false };

describe('cuánto le queda a una planta inquieta', () => {
  it.each([false, true])('es lo que tarda de verdad en despertar (con paciencia: %s)', (patient) => {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    w.plots[0] = { stage: Stage.Restless, crop: Crop.Chili, t: 0, patience: patient ? PATIENCE : 1 };
    const said: number[] = [];
    while (w.plots[0].stage === Stage.Restless) {
      said.push(ticksLeft(decodeSnapshot(encodeSnapshot(w)).plots[0]));
      w.step();
    }
    expect(said[0]).toBe(CROPS[Crop.Chili].restless * (patient ? PATIENCE : 1));
    said.forEach((left, i) => expect(Math.abs(left - (said.length - i))).toBeLessThan(1.6));
  });

  it('no se cuenta de ninguna otra', () => {
    for (const stage of [Stage.Empty, Stage.Dry, Stage.Growing, Stage.Ripe])
      expect(ticksLeft({ ...restless(9), stage })).toBe(Infinity);
  });

  it('la más urgente es la que antes despierta, no la que lleva más tiempo', () => {
    const halfway = restless(4 * SECOND, Crop.Corn, true);
    expect(mostUrgent([empty, halfway, restless(3 * SECOND), restless(5 * SECOND)])).toBe(2);
    expect(mostUrgent([empty, empty])).toBe(-1);
  });
});

describe('la escena', () => {
  it('hace una cosa detrás de otra, y todas terminan al despertar', () => {
    const acts = Array.from({ length: 6 * SECOND }, (_, i) => actOf(6 * SECOND - i));
    expect(acts.filter((act, i) => act !== acts[i - 1])).toEqual(['restless', 'rises', 'bursts', 'gathers']);
    // Whoever has patience only has a longer start.
    expect(actOf(9 * SECOND)).toBe('restless');
    expect(acts.filter((act) => act === 'gathers')).toHaveLength(20);
  });

  it('late cada vez más deprisa, y calla mientras toma aire', () => {
    const waits = BEATS.slice(1).map((at, i) => BEATS[i] - at);
    waits.forEach((wait, i) => expect(wait).toBeLessThanOrEqual((waits[i - 1] ?? Infinity) + 1e-9));
    expect(waits.at(-1)).toBeLessThan(waits[0] / 2);
    expect(actOf(BEATS.at(-1)!)).toBe('bursts');
    // The first one comes with the start, with patience and without it.
    expect(BEATS).toContain(6 * SECOND);
    expect(BEATS[0]).toBe(9 * SECOND);
    expect([9.5, 9, 6, 0].map((s) => beatsGone(s * SECOND))).toEqual([0, 1, 4, BEATS.length]);
  });

  it('un pétalo es un segundo', () => {
    expect([9, 6, 5.5, 5.01, 1, 0.5, 0].map((s) => petalsOf(s * SECOND))).toEqual([9, 6, 6, 5, 1, 1, 0]);
    for (const [name, petals] of [
      [WAKING.dial, 6],
      [WAKING.patientDial, 9],
    ] as const)
      expect(clips.get(name)!.timeline.ends).toHaveLength(petals + 1);
  });

  it('el último gesto de cada cultivo dura lo que se dice que dura', () => {
    for (const { waking } of Object.values(CROP_CARDS)) {
      const { timeline } = clips.get(waking.gathers.clip)!;
      expect(actOf(timeline.blow)).toBe('bursts');
      expect(actOf(timeline.blow - 1)).toBe('gathers');
      // Its cycles have no end, so none of them can leave it still.
      expect([waking.rises, waking.bursts].map(({ clip }) => clips.get(clip)!.timeline.loop)).toEqual([true, true]);
    }
  });
});

describe('quien llega a tiempo', () => {
  const at = ({ x, y }: { x: number; y: number }, type: number = Ev.Harvest): GameEvent =>
    ({ type, x, y, a: Crop.Corn, target: 0 }) as GameEvent;

  it('la salva, y al final se celebra más', () => {
    const plots = [restless(5 * SECOND), restless(SECOND), { ...empty, stage: Stage.Ripe }];
    expect(rescueOf(plots, at(PLOTS[0]))).toBe(SAVED);
    expect(rescueOf(plots, at(PLOTS[1]))).toBe(JUST_IN_TIME);
    expect(rescueOf(plots, at(PLOTS[2]))).toBeNull();
  });

  it('no es quien la pierde: ni si despierta ni si se la comen', () => {
    for (const type of [Ev.Awaken, Ev.Eaten]) expect(rescueOf([restless(SECOND)], at(PLOTS[0], type))).toBeNull();
    // Another game may have fewer plots.
    expect(rescueOf([], at(PLOTS[0]))).toBeNull();
  });

  it('todo se ilumina, y solo en el último momento tiembla la cámara', () => {
    const shown = ({ show }: typeof SAVED): string[] => {
      const what: string[] = [];
      show!(new Proxy({}, { get: (_, name: string) => () => void what.push(name) }) as never, 0, 0, 0);
      return what;
    };
    expect([shown(SAVED), shown(JUST_IN_TIME)]).toEqual([['flash'], ['jolt', 'flash']]);
  });

  it('en el último momento, su flor es mayor que la otra', () => {
    const wide = (name: ClipName): number =>
      Math.max(...clips.get(name)!.layers.body!.map((frame) => frame?.texture.width ?? 0));
    expect(wide(JUST_IN_TIME.clip as ClipName)).toBeGreaterThan(1.3 * wide(SAVED.clip as ClipName));
  });
});

describe('dónde va su flor', () => {
  const window = { left: -190, top: -180, width: 640, height: 360 };
  const place = (x: number, y: number, rect = window) => {
    const out = { x: 0, y: 0, arrow: 9 };
    signPlace(rect, x, y, out);
    return out;
  };

  it('encima de la planta si se ve, y nunca fuera de la pantalla', () => {
    expect(place(104, 74)).toMatchObject({ x: 104, arrow: -1 });
    expect(place(104, 74).y).toBeLessThan(74 - 30);
    // The bed at the top: there is no room over it.
    expect(place(-4, -150)).toEqual({ x: -4, y: -165, arrow: -1 });
    expect(place(-188, 0)).toMatchObject({ x: -175, arrow: -1 });
  });

  it('en el borde si no se ve, con la flecha hacia ella y sin tocar las esquinas', () => {
    expect(place(-400, 0)).toMatchObject({ y: 0, arrow: 4 });
    expect(place(130, 900).arrow).toBe(2);
    expect(place(130, -900).arrow).toBe(6);
    expect(place(900, 0)).toMatchObject({ y: 0, arrow: 0 });
    expect(place(130, 900).y).toBeCloseTo(180 - 27);
    expect(place(130, -900).y).toBeCloseTo(-180 + 27);
    for (const [x, y, arrow] of [
      [1000, 870, 1],
      [-740, 870, 3],
      [-740, -870, 5],
      [1000, -870, 7],
    ]) {
      const at = place(x, y);
      expect(at.arrow).toBe(arrow);
      // What the interface takes of each corner, with the narrowest window.
      expect(Math.min(Math.abs(at.x - window.left), Math.abs(at.x - window.left - window.width))).toBeGreaterThan(60);
      expect(Math.min(Math.abs(at.y - window.top), Math.abs(at.y - window.top - window.height))).toBeGreaterThan(40);
    }
  });
});

describe('lo que se dibuja', () => {
  function watch({ calm = false } = {}) {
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
    const farm = new Farm(scene);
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
      lights,
      thrown,
      seen,
      layers,
      window,
      /** One frame, those seconds after the page opened. */
      draw: (seconds: number, plots: PlotView[]): void => {
        lights.length = 0;
        scene.time = 50 + seconds;
        const news = { tick: 0, content: false };
        farm.drawPlots({ a: news, b: news, t: 1, plots, hintPlot: -1 } as unknown as FrameData);
        farm.waking.drawSigns(plots, window);
      },
    };
  }
  /** Draws every frame from one moment to another of a plant that wakes up after `whole` seconds. */
  function run(on: ReturnType<typeof watch>, from: number, to: number, plots: (left: number) => PlotView[]): void {
    for (let s = from; s <= to; s += 1 / 30) on.draw(s, plots((6 - s) * SECOND));
  }

  it('la planta deja de temblar en su sitio: se levanta, empuja y toma aire', () => {
    const { draw, seen } = watch();
    const { clips: usual, waking } = CROP_CARDS[Crop.Pumpkin];
    const shown = (left: number): string[] => {
      draw(0, [restless(left * SECOND, Crop.Pumpkin)]);
      return [usual.restless, waking.rises, waking.bursts, waking.gathers]
        .map(({ clip }) => clip)
        .filter((clip) => seen(clip).length > 0);
    };
    expect(shown(5)).toEqual([usual.restless.clip]);
    expect(shown(3)).toEqual([waking.rises.clip]);
    expect(shown(1.5)).toEqual([waking.bursts.clip]);
    expect(shown(0.3)).toEqual([waking.gathers.clip]);
  });

  it('la tierra se abre más y más, y se cierra cuando ya no está', () => {
    const { draw, seen } = watch();
    const open = [5.9, 4.5, 3, 1.5, 0.2].map((left) => {
      draw(0, [restless(left * SECOND)]);
      return seen(WAKING.cracks)[0]?.frame ?? 0;
    });
    // Until they shine there is only a drawing under the light.
    expect(open).toEqual(open.toSorted((a, b) => a - b));
    expect(open.at(-1)).toBe(clips.get(WAKING.cracks)!.timeline.ends.length - 1);
    draw(0, [empty]);
    expect(seen(WAKING.cracks)).toEqual([]);
    expect(seen(WAKING.dial)).toEqual([]);
  });

  it('las raíces de la primera llegan al corazón cuando despierta, y se van si alguien la salva', () => {
    const on = watch();
    const parts = (): number => on.seen(WAKING.root).length + on.seen(WAKING.tip).length;
    const ends = (): number => Math.min(...on.seen(WAKING.tip).map(({ x }) => Math.abs(x)));
    run(on, 0, 2, (left) => [restless(left)]);
    const [few, far] = [parts(), ends()];
    expect(on.seen(WAKING.tip)).toHaveLength(1);
    run(on, 2, 5.8, (left) => [restless(left)]);
    expect(parts()).toBeGreaterThan(few + 1);
    expect(ends()).toBeLessThan(far / 2);
    on.draw(5.85, [empty]);
    expect(parts()).toBeGreaterThan(few);
    for (let s = 5.85; s < 6.6; s += 1 / 30) on.draw(s, [empty]);
    expect(parts()).toBe(0);
  });

  it('con varias, solo la primera tiene raíces y ondas, su flor va encima y las demás alumbran menos', () => {
    const on = watch();
    const plots = (left: number): PlotView[] => [restless(left + 20), restless(left, Crop.Chili), restless(left + 40)];
    run(on, 1, 1.9, plots);
    on.draw(2.05, plots(3.95 * SECOND));
    expect(on.seen(WAKING.tip)).toHaveLength(1);
    expect(on.seen(WAKING.wave).map(({ x }) => x)).toEqual([PLOTS[1].x]);
    expect(on.seen(WAKING.dial).map(({ x }) => x)).toEqual([0, 1, 2].map((i) => PLOTS[i].x));
    const sizes = on.lights.toSorted((a, b) => b.size - a.size);
    expect(sizes[0].x).toBe(PLOTS[1].x);
    expect(sizes[1].size).toBeLessThan(0.75 * sizes[0].size);
    // Only what the first one does is told petal by petal.
    run(on, 3, 5.9, (left) => [restless(left + 60), restless(left)]);
    expect(on.thrown).toHaveLength(4);
    const last = on.layers.signs.children.filter(({ visible }) => visible).at(-1)!;
    expect((last.children as Sprite[]).find(({ visible }) => visible)!.x).toBe(PLOTS[1].x);
  });

  it('fuera de la pantalla queda una flor por bancal, la de la primera, con su flecha', () => {
    const on = watch();
    Object.assign(on.window, { left: 40, width: 300 });
    on.draw(0, [restless(90), restless(60), restless(60), restless(150)]);
    expect(on.seen(WAKING.dial)).toHaveLength(2);
    expect(on.seen(WAKING.arrow)).toHaveLength(1);
    expect(on.seen(CROP_CARDS[Crop.Corn].waking.face)).not.toEqual([]);
  });

  it('se le cae un pétalo cada segundo, y con menos movimiento nada salta ni cruza el suelo', () => {
    const [usual, still] = [watch(), watch({ calm: true })];
    for (const on of [usual, still]) run(on, 0, 5.9, (left) => [restless(left)]);
    expect(usual.thrown).toEqual(Array.from({ length: 5 }, () => 'waking.petal'));
    expect(still.thrown).toEqual([]);
    const moves = (on: ReturnType<typeof watch>): Set<number> => {
      const places = new Set<number>();
      for (let s = 2; s < 3; s += 1 / 30) {
        on.draw(s, [restless((6 - s) * SECOND)]);
        const dial = [...on.layers.signs.children].findLast(({ visible }) => visible)!;
        places.add((dial.children as Sprite[]).find(({ visible }) => visible)!.y);
      }
      return places;
    };
    expect(moves(still).size).toBe(1);
    expect(moves(usual).size).toBeGreaterThan(1);
    still.draw(3.4, [restless(2.6 * SECOND)]);
    expect(still.seen(WAKING.wave)).toEqual([]);
    // What says how much is left is there all the same.
    expect(still.seen(WAKING.dial)).not.toEqual([]);
    expect(still.seen(WAKING.tip)).not.toEqual([]);
    expect(still.seen(WAKING.cracks)).not.toEqual([]);
  });

  it('su cara se despierta con ella: dormida, entornada y con los ojos abiertos', () => {
    const { draw, seen } = watch();
    const faces = [5, 4.2, 4, 2.3, 2.1, 0.2].map((left) => {
      draw(0, [restless(left * SECOND)]);
      return seen(CROP_CARDS[Crop.Corn].waking.face)[0].frame;
    });
    expect(faces).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('al volver a verla en la pantalla ya no hace falta la flecha', () => {
    const on = watch();
    Object.assign(on.window, { left: 40, width: 300 });
    on.draw(0, [restless(90)]);
    expect(on.seen(WAKING.arrow)).toHaveLength(1);
    Object.assign(on.window, { left: -320, width: 640 });
    on.draw(0.1, [restless(87)]);
    expect(on.seen(WAKING.arrow)).toEqual([]);
  });

  it('una planta nueva no pierde los pétalos que le quedaban a la de antes', () => {
    const on = watch();
    on.draw(0, [restless(9 * SECOND, Crop.Corn, true)]);
    on.draw(0.1, [empty]);
    on.draw(0.2, [restless(6 * SECOND)]);
    expect(on.thrown).toEqual([]);
  });

  it('con menos movimiento la planta y las raíces se quedan quietas en cada postura', () => {
    const { rises } = CROP_CARDS[Crop.Corn].waking;
    const poses = (calm: boolean): number[] => {
      const on = watch({ calm });
      const plants = new Set<number>(),
        roots = new Set<number>();
      for (let s = 0; s < 1; s += 1 / 30) {
        on.draw(s, [restless(4 * SECOND)]);
        plants.add(on.seen(rises.clip)[0].frame);
        if (s > 0.5) roots.add(on.seen(WAKING.tip)[0].frame);
      }
      return [plants.size, roots.size];
    };
    expect(poses(true)).toEqual([1, 1]);
    for (const many of poses(false)) expect(many).toBeGreaterThan(1);
  });

  it('con menos movimiento, solo se queda quieta la que va a despertar', () => {
    const on = watch({ calm: true });
    const ripe: PlotView = { ...empty, stage: Stage.Ripe };
    const frames = new Set<number>();
    for (let s = 0; s < 2; s += 1 / 30) {
      on.draw(s, [restless(4 * SECOND, Crop.Chili), ripe]);
      frames.add(on.seen(CROP_CARDS[Crop.Corn].clips.ripe.clip)[0].frame);
    }
    expect(frames.size).toBeGreaterThan(1);
  });

  it('cada raíz asoma antes de levantarse', () => {
    const on = watch();
    const born = new Map<number, number>();
    for (let s = 0; s < 3; s += 1 / 30) {
      on.draw(s, [restless((6 - s) * SECOND)]);
      for (const { x, frame } of [...on.seen(WAKING.tip), ...on.seen(WAKING.root)])
        if (!born.has(x)) born.set(x, frame);
    }
    expect(born.size).toBeGreaterThan(3);
    expect(new Set(born.values())).toEqual(new Set([0]));
  });

  it('la que vuelve a plantarse en el mismo sitio late desde el principio', () => {
    const on = watch();
    on.draw(0, [restless(6 * SECOND)]);
    on.draw(5, [empty]);
    on.draw(10, [restless(6 * SECOND)]);
    on.draw(10.1, [restless(5.9 * SECOND)]);
    expect(on.seen(WAKING.wave)).toHaveLength(1);
  });

  it('su luz crece con la prisa, y la recoge al tomar aire', () => {
    const { draw, lights } = watch();
    const size = (left: number): number => {
      draw(0, [empty]);
      draw(1, [restless(left * SECOND)]);
      draw(2, [restless(left * SECOND)]);
      return lights[0].size;
    };
    const [early, late, last] = [size(4.5), size(0.9), size(0.1)];
    expect(late).toBeGreaterThan(1.3 * early);
    expect(last).toBeLessThan(late / 2);
  });

  it('el último gesto va por lo que queda, y no por lo que lleva en la pantalla', () => {
    const { draw, seen } = watch();
    const { gathers } = CROP_CARDS[Crop.Chili].waking;
    const frame = (left: number): number => {
      draw(0, [restless(left * SECOND, Crop.Chili)]);
      return seen(gathers.clip)[0].frame;
    };
    expect(frame(0.05)).toBeGreaterThan(frame(0.65));
  });

  it('si dos toman aire a la vez, solo le vuelve a la primera; con menos movimiento, a ninguna', () => {
    const both = [restless(0.4 * SECOND), restless(0.3 * SECOND)];
    const [usual, still] = [watch(), watch({ calm: true })];
    for (const on of [usual, still]) on.draw(0, both);
    expect(usual.seen(WAKING.wave).map(({ x }) => x)).toEqual([PLOTS[1].x]);
    expect(still.seen(WAKING.wave)).toEqual([]);
  });

  it('el aire que toma vuelve a ella justo a tiempo', () => {
    const { draw, seen } = watch();
    draw(0, [restless(0.8 * SECOND)]);
    const frames = [0.65, 0.4, 0.15, 0.01].map((left, i) => {
      draw(0.2 * (i + 1), [restless(left * SECOND)]);
      return seen(WAKING.wave)[0]?.frame ?? -1;
    });
    expect(frames).toEqual(frames.toSorted((a, b) => b - a));
    expect(frames[0]).toBeGreaterThan(5);
    expect(frames.at(-1)).toBe(0);
    expect(lengthOf(clips.get(WAKING.wave)!.timeline)).toBeLessThan(BEATS.at(-2)! - BEATS.at(-1)! + 6);
  });
});
