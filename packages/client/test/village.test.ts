import { Sprite, Texture, TextureSource } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BUILDINGS,
  Biome,
  Btn,
  Building,
  Crop,
  Ev,
  Leg,
  RUINS,
  STOP,
  runState,
  withRelic,
  type CropKind,
  type Village as Rebuilt,
  storeOf,
} from '@ce/shared';
import { doorText, readyText } from '../src/doors.ts';
import { BUILDING_CARDS, WANTS } from '../src/entities/buildings.ts';
import { INN } from '../src/entities/inn.ts';
import { cardOf } from '../src/entities/events.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { Village } from '../src/render/village.ts';
import { packedClips } from './packed.ts';
import { table } from './table.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {}, silence() {}, setScene() {}, prepare() {}, listenFrom() {} }));
beforeEach(() => vi.stubGlobal('document', { hidden: false }));

const { Granary, Seedhouse } = Building;
const { at: DOOR } = BUILDING_CARDS[Granary];
const having = (level: number, given: number[] = [], relic = false): Rebuilt => ({
  ...RUINS,
  works: { [Granary]: { level, given, relic } },
});
/** All that can be rebuilt. */
const ALL: Rebuilt = {
  ...RUINS,
  works: Object.fromEntries(
    Object.entries(BUILDINGS).map(([id, { levels }]) => [id, { level: levels.length, given: [], relic: false }]),
  ),
};

describe('ante la puerta de una obra', () => {
  const at = (village: Rebuilt, crop: CropKind = Crop.Corn, stock = storeOf(1, 1, 1)): string =>
    doorText(village, Granary, crop, stock);

  it('dice qué hará la tecla, y nada más', () => {
    expect(at(RUINS)).toBe('E · Entregar maíz');
    expect(at(withRelic(RUINS, Biome.Forest))).toBe('E · Entregar la reliquia');
  });

  it('no ofrece lo que no se puede hacer', () => {
    // There is none of it in the store, or it already has enough.
    expect(at(RUINS, Crop.Corn, [0, 1, 1])).toBe('No queda maíz');
    expect(at(having(0, [3]), Crop.Corn)).toBe('Granero: ya no le falta maíz');
    expect(at(RUINS, Crop.Onion, [1, 1, 1, 1])).toBe('Granero: no pide cebolla');
    expect(at(having(3))).toBe('Granero terminado: +3 de almacén en cada viaje');
    const seen = { ...RUINS, works: { [Building.Lookout]: { level: 1, given: [], relic: false } } };
    expect(doorText(seen, Building.Lookout, Crop.Corn, [1, 1, 1])).toBe(
      'Mirador terminado: desde el primer pueblo se elige adónde ir',
    );
    const inn = { ...RUINS, works: { [Building.Inn]: { level: 2, given: [], relic: false } } };
    expect(doorText(inn, Building.Inn, Crop.Corn, [1, 1, 1])).toMatch(/^Posada terminada: en la sala/);
    const forge = { ...RUINS, works: { [Building.Workshop]: { level: 2, given: [], relic: false } } };
    expect(doorText(forge, Building.Workshop, Crop.Corn, [1, 1, 1])).toBe(
      'Taller terminado: cada quien lleva una sola de sus mejoras',
    );
    const sown = { ...RUINS, works: { [Seedhouse]: { level: 1, given: [], relic: false } } };
    expect(doorText(sown, Seedhouse, Crop.Corn, [1, 1, 1])).toBe(
      'Semillero terminado: antes de zarpar se elige qué semillas llevar',
    );
  });
});

it('seguir el viaje dice cuántos lo piden, y a quien está solo no le habla de nadie más', () => {
  expect([readyText(false, 0, 1, false), readyText(true, 1, 1, false)]).toEqual([
    'R · Seguir el viaje',
    'R · Quedarse',
  ]);
  expect(readyText(false, 2, 4, false)).toBe('R · Seguir el viaje (2 de 4)');
  expect(readyText(true, 3, 4, false)).toBe('R · Quedarse (3 de 4)');
});

it('mientras se vota, a quien ya está listo le dice qué falta para que la bestia se levante', () => {
  expect(readyText(false, 0, 1, true)).toBe('R · Seguir el viaje');
  expect(readyText(true, 1, 1, true)).toBe('R · Quedarse: falta votar');
  expect(readyText(true, 3, 4, true)).toBe('R · Quedarse (3 de 4): falta votar');
});

describe('quien entrega', () => {
  /** At the door of the granary, with the news of the run as the link brings them. */
  function atTheDoor(village: Rebuilt = RUINS) {
    const t = table();
    t.game.welcome(0, 2);
    const deliver = (steps: number): void => {
      for (let i = 0; i < steps; i++) {
        t.game.updateRun(runState(t.host.world, 0));
        t.deliver(1);
      }
    };
    const { x, y } = DOOR;
    Object.assign(t.host.world, {
      village,
      leg: Leg.Village,
      clock: STOP.arrives,
      enemies: [],
      food: 60,
      stock: storeOf(4, 4, 4),
    });
    Object.assign(t.host.world.players.get(0)!.mover, { x, y: y + 12 });
    deliver(20);
    return { ...t, deliver };
  }

  it('lo ve en cuanto pulsa, y el servidor hace lo mismo', () => {
    const { host, controls, deliver, hints, shown } = atTheDoor();
    expect(hints.at(-1)).toBe('E · Entregar maíz');
    controls.buttons = Btn.Interact;
    deliver(1);
    controls.buttons = 0;
    const give = cardOf({ type: Ev.Give, x: 0, y: 0, a: Crop.Corn, target: 0 });
    expect(shown.filter((act) => act === give)).toHaveLength(1);
    deliver(20);
    expect(host.world.village.works[Granary]).toMatchObject({ level: 0, given: [1] });
    expect(host.world.stock[Crop.Corn]).toBe(3);
    // Once, and not again when the news of it comes.
    expect(shown.filter((act) => act === give)).toHaveLength(1);
  });

  it('al terminar un nivel, en el almacén cabe más', () => {
    const { game, controls, deliver } = atTheDoor(having(0, [2, 2, 1], true));
    const before = game.shell.barn;
    controls.buttons = Btn.Interact;
    deliver(20);
    expect(game.shell.barn).toBe(before + 1);
  });
});

describe('el pueblo que se ve', () => {
  function standing(here = true, inn = true, calm = false) {
    const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
    const layers = new Layers();
    const nothing = { timeline: { ends: [0], loop: false, impact: null, length: 0 }, layers: {}, height: 0 };
    const scene = {
      assets: { sprite: () => Texture.EMPTY, clip: (name: string) => (here ? clips.get(name)! : nothing) },
      lights: { add() {}, dark: 0 },
      fx: { puff() {}, jolt() {}, flash() {} },
      layers,
      time: 0,
      calm,
    } as unknown as Scene;
    const village = new Village(scene, layers.land, inn ? INN : null);
    /** As whoever has just come in finds it. */
    const draw = (rebuilt: Rebuilt | null, ahead = 0): void => {
      village.rest.lies = Number(ahead === 0);
      village.draw(0, rebuilt, ahead, true);
    };
    /** Where there is something, across, with the pictures of that clip. */
    const drawn = (clip: string): number[] => {
      const frames = new Set(clips.get(clip)!.layers.body!.map((f) => f?.texture));
      return [layers.land, layers.bodies, layers.shadows]
        .flatMap(({ children }) => children)
        .flatMap((s) => (s instanceof Sprite && s.visible && frames.has(s.texture) ? [s.x] : []));
    };
    /** The figures on the boards, building by building from the farthest one, and from left to right: which frame of theirs each one is. */
    const counts = (): number[] => {
      const figures = clips.get('wants.count')!.layers.body!.map((frame) => frame?.texture);
      return layers.signs.children
        .filter((s) => s instanceof Sprite && s.visible && figures.includes(s.texture))
        .toSorted((a, b) => a.y - b.y || a.x - b.x)
        .map((s) => figures.indexOf((s as Sprite).texture));
    };
    /** The one that says where the village is. */
    const sign = (): Sprite[] => {
      const boards = clips.get('way.sign')!.layers.body!.map((frame) => frame?.texture);
      return layers.signs.children.filter(
        (s): s is Sprite => s instanceof Sprite && s.visible && boards.includes(s.texture),
      );
    };
    return { village, draw, drawn, counts, sign, layers, scene };
  }

  it('un cartel en el borde dice hacia dónde está, solo si se puede ir y no se ve', () => {
    const { village, draw, sign } = standing();
    const from = (left: number, top = -180): Sprite[] => {
      village.point({ left, top, width: 640, height: 360 }, { x: left, y: top, scale: 2 }, null);
      return sign();
    };
    draw(RUINS, 0);
    const [beside] = from(-300);
    // Whole on the screen, and at its right edge.
    expect(beside.x).toBeGreaterThan(290);
    expect(beside.x).toBeLessThan(315);
    const { texture } = beside;
    expect(from(-300, -700)[0].texture).not.toBe(texture);
    expect(from(-300, 300)[0].texture).not.toBe(texture);
    // Its gate is on the screen, or whoever looks is already beyond it.
    expect([from(-100), from(600)]).toEqual([[], []]);
    expect(from(-300)).toHaveLength(1);
    // On the way there, there is nowhere to go yet. And it leaves with the village.
    draw(RUINS, 60);
    expect(from(-300)).toEqual([]);
    draw(RUINS, 0);
    expect(from(-300)).toHaveLength(1);
    draw(null, 0);
    // At once, and not when somebody looks for where to put it.
    expect(sign()).toEqual([]);
    expect(from(-300)).toEqual([]);
  });

  it('sobre la obra dice cuánto falta de cada cosa y qué está ya, hasta que no queda nada que hacer', () => {
    const { draw, counts } = standing();
    const says = (rebuilt: Rebuilt | null, ahead = 0): number[] => {
      draw(rebuilt, ahead);
      return counts();
    };
    // Corn, chili, pumpkin and the relic. The mark comes after the nine.
    const inn = [5, 3, 2, 1],
      others = [5, 3, 1, 1, 4, 3, 1, 1, 4, 3, 1, 1];
    expect(says(RUINS)).toEqual([...inn, 3, 2, 1, 1, ...others]);
    expect(says(having(0, [2, 2], true))).toEqual([...inn, 1, 10, 1, 10, ...others]);
    expect(says(having(2))).toEqual([...inn, 9, 5, 3, 1, ...others]);
    expect(says(having(3))).toEqual([...inn, ...others]);
    expect(says(ALL)).toEqual([]);
    says(RUINS);
    expect(says(RUINS, 5000)).toEqual([]);
    says(RUINS);
    expect(says(null)).toEqual([]);
  });

  it('lo que pide cada obra espera a que se vayan las letras grandes, y sale obra a obra, de izquierda a derecha', () => {
    const { village, layers, draw } = standing(),
      step = (dt: number, ahead = 0): void => village.draw(dt, RUINS, ahead, false);
    /** Across, the middle of what each building asks for, and how much of it is seen. */
    const asks = (): { at: number; alpha: number }[] =>
      layers.signs.children.filter(({ visible }) => visible).map(({ x, alpha }) => ({ at: x, alpha }));
    // On the way there they would go as soon as they had come.
    for (let i = 0; i < 30; i++) step(0.1, 300 - i * 10);
    expect(asks()).toEqual([]);
    village.titled = true;
    for (let i = 0; i < 50; i++) step(0.1);
    expect(asks()).toEqual([]);
    village.titled = false;
    step(0.4);
    expect(asks()).toEqual([]);
    step(0.2);
    // The first one, which is still coming.
    const first = asks();
    expect(first).toHaveLength(8);
    for (const { alpha } of first) expect(alpha).toBeCloseTo(0.4);
    const counts = [0.12, 0.12, 0.12, 0.12].map((dt) => {
      step(dt);
      return asks().length;
    });
    expect(counts).toEqual([16, 24, 32, 40]);
    expect(Math.max(...first.map(({ at }) => at))).toBeLessThan(Math.max(...asks().map(({ at }) => at)));
    step(1);
    expect(asks().every(({ alpha }) => alpha === 1)).toBe(true);
    // They stay when the beast sets off, and give way to any other large letters.
    step(0.1, -60);
    expect(asks()).toHaveLength(40);
    village.titled = true;
    step(0.1);
    expect(asks()).toEqual([]);
    // And at the next village they wait again.
    village.titled = false;
    draw(null);
    for (let i = 0; i < 20; i++) step(0.1, 300 - i * 10);
    expect(asks()).toEqual([]);
  });

  it('si la posada llega con el pueblo ya puesto, lo que piden las obras sigue donde estaba', () => {
    const { village, counts, scene, layers } = standing();
    for (let i = 0; i < 20; i++) village.draw(0.1, RUINS, 0, false);
    const all = counts();
    expect(all).toHaveLength(20);
    const late = new Village(scene, layers.land, INN);
    village.hide();
    expect(counts()).toEqual([]);
    late.follow(village);
    late.draw(0.1, RUINS, -3, false);
    expect(counts()).toEqual(all);
  });

  it('quien llega cuando la bestia aún baja los encuentra ya puestos, y no se quitan después', () => {
    const { village, draw, counts } = standing();
    draw(RUINS, 200);
    const all = counts();
    expect(all).toHaveLength(20);
    village.draw(0.1, RUINS, 190, false);
    expect(counts()).toEqual(all);
  });

  it('suben un poco al salir, y a quien pide menos movimiento, no', () => {
    /** How far from its place the first one is while it comes. */
    const rises = (calm: boolean): number => {
      const { village, layers, draw } = standing(true, true, calm),
        y = (): number => layers.signs.children.find(({ visible }) => visible)!.y;
      for (const dt of [0, 0.6]) village.draw(dt, RUINS, 0, false);
      const from = y();
      draw(RUINS);
      return from - y();
    };
    expect(rises(false)).toBeGreaterThan(0);
    expect(rises(true)).toBe(0);
  });

  it('cada obra está como el grupo la dejó, y su cartel se quita cuando ya se tiene en pie', () => {
    const { draw, drawn } = standing();
    const looks = (rebuilt: Rebuilt): boolean[] => {
      draw(rebuilt);
      return ['granary.ruin', 'granary.first', 'granary.third', 'sign.granary', 'inn.ruin'].map(
        (clip) => drawn(clip).length > 0,
      );
    };
    expect(looks(RUINS)).toEqual([true, false, false, true, true]);
    expect(looks(having(1))).toEqual([false, true, false, false, true]);
    expect(looks(having(3))).toEqual([false, false, true, false, true]);
  });

  it('la posada es una ruina hasta que llega su parte del código, y entonces está como el grupo la dejó, con quien la lleva', () => {
    const up = { ...RUINS, works: { [Building.Inn]: { level: 2, given: [], relic: false } } };
    const seen = (inn: boolean, rebuilt: Rebuilt): { looks: boolean[]; counts: number[] } => {
      const { draw, drawn, counts } = standing(true, inn);
      draw(rebuilt);
      const [ruin, whole, ...keeper] = [
        'inn.ruin',
        'inn.second',
        'neighbour.innkeeperWalk',
        'neighbour.innkeeperStand',
      ].map((clip) => drawn(clip).length > 0);
      return { looks: [ruin, whole, keeper.includes(true)], counts: counts() };
    };
    expect(seen(false, up).looks).toEqual([true, false, false]);
    // Nothing is asked for that nobody could see arrive.
    expect(seen(false, RUINS).counts).toEqual([3, 2, 1, 1, 5, 3, 1, 1, 4, 3, 1, 1, 4, 3, 1, 1]);
    expect(seen(true, up).looks).toEqual([false, true, true]);
    expect(seen(true, RUINS)).toEqual({
      looks: [true, false, false],
      counts: [5, 3, 2, 1, 3, 2, 1, 1, 5, 3, 1, 1, 4, 3, 1, 1, 4, 3, 1, 1],
    });
    // Whatever else is up, she is not there without her inn.
    expect(seen(true, having(3)).looks).toEqual([true, false, false]);
  });

  it('cada cosa que falta tiene su dibujo, una al lado de otra y por encima del tejado, también mientras llega', () => {
    const { draw, layers } = standing();
    // Those that are not looked at are finished: their boards would be among these.
    const only: Rebuilt = { ...ALL, works: { ...ALL.works, [Granary]: { level: 0, given: [], relic: false } } };
    for (const ahead of [0, 300]) {
      draw(only, ahead);
      const seen = layers.signs.children.filter((s) => s.visible) as Sprite[];
      const places = seen.map(({ x, y }) => `${x},${y}`);
      // A board and its figure in each place.
      expect(seen).toHaveLength(8);
      expect(new Set(places).size).toBe(4);
      expect(new Set(seen.map(({ texture }) => texture)).size).toBe(4 + new Set([3, 2, 1, 1]).size);
      const xs = seen.map(({ x }) => x);
      // In whole pixels.
      expect(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - DOOR.x - ahead)).toBeLessThan(1);
      const roof = Math.min(
        ...layers.bodies.children
          .filter((s): s is Sprite => s instanceof Sprite && s.visible && s.x === DOOR.x + ahead)
          .map((s) => s.y - s.anchor.y * s.height),
      );
      for (const { y } of seen) expect(y).toBeLessThan(roof);
    }
  });

  it('todo lo que pide se aparta de la interfaz, y solo mientras hay pueblo', () => {
    const { village, draw, layers } = standing();
    const window = { left: 0, top: 0, width: 640, height: 360 },
      sight = { x: 0, y: 0, scale: 2 };
    const seen = (): Sprite[] => layers.signs.children.filter((s): s is Sprite => s instanceof Sprite && s.visible);
    const below = vi.fn<(pictures: readonly Sprite[], from: object) => void>();
    draw(RUINS);
    village.point(window, sight, below);
    // Once the camera is in its place, and with all the buildings that ask for something.
    const asks = below.mock.calls.flatMap(([pictures]) => pictures.filter(({ visible }) => visible));
    expect(asks).toHaveLength(40);
    expect(new Set(asks)).toEqual(new Set(seen()));
    expect(below.mock.calls.every(([, from]) => from === sight)).toBe(true);
    // It is put again in its place in each frame.
    const [{ y }] = asks;
    asks[0].y += 9;
    draw(RUINS);
    expect(asks[0].y).toBe(y);
    draw(null);
    below.mockClear();
    village.point(window, sight, below);
    expect(below).not.toHaveBeenCalled();
  });

  it('todo lo que alguna obra pide tiene su cartel', () => {
    const crops = Object.values(BUILDINGS).flatMap(({ levels }) => levels.flatMap(({ needs }) => Object.keys(needs)));
    expect(crops.length).toBeGreaterThan(0);
    for (const crop of crops) expect(WANTS.crops[Number(crop) as CropKind]).toBeDefined();
  });

  it('quien está más abajo tapa a la obra, y ella a quien está detrás', () => {
    const { draw, layers } = standing();
    draw(RUINS);
    layers.crowd.sort();
    const ys = layers.bodies.children.filter((s) => s.visible).map((s) => s.y);
    expect(ys.length).toBeGreaterThan(5);
    expect(ys).toEqual(ys.toSorted((a, b) => a - b));
  });

  it('viene de lejos mientras la bestia baja, y no está en ningún otro momento', () => {
    const { draw, drawn } = standing();
    draw(RUINS);
    const [there] = drawn('village.hill');
    draw(RUINS, 300);
    expect(drawn('village.hill')[0]).toBeCloseTo(there + 300);
    for (const [rebuilt, ahead] of [
      [null, 0],
      [RUINS, 5000],
    ] as const) {
      draw(rebuilt, ahead);
      expect([...drawn('village.hill'), ...drawn('granary.ruin')]).toEqual([]);
    }
  });

  it('sin sus dibujos, que pueden no llegar, no hay nada que ver y el juego sigue', () => {
    const { draw, layers } = standing(false);
    draw(RUINS);
    const seen = layers.bodies.children.filter((s) => s instanceof Sprite && s.visible && s.texture !== Texture.EMPTY);
    expect(seen).toEqual([]);
  });
});
