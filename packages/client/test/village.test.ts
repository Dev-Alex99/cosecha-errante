import { Sprite, Texture, TextureSource } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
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
} from '@ce/shared';
import { doorText, readyText } from '../src/doors.ts';
import { BUILDING_CARDS } from '../src/entities/buildings.ts';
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

describe('ante la puerta de una obra', () => {
  const at = (village: Rebuilt, crop: CropKind = Crop.Corn, stock = [1, 1, 1]): string =>
    doorText(village, Granary, crop, stock);

  it('dice qué hará la tecla y todo lo que falta', () => {
    expect(at(RUINS)).toBe(
      'E · Entregar maíz · Granero 1 de 3: falta 3 de maíz, 2 de chile, 1 de calabaza y la reliquia de un jefe',
    );
    // What has already been handed over is not asked for again.
    expect(at(having(0, [2, 2, 1]))).toBe(
      'E · Entregar maíz · Granero 1 de 3: falta 1 de maíz y la reliquia de un jefe',
    );
    expect(at(withRelic(RUINS, Biome.Forest))).toMatch(/^E · Entregar la reliquia · /);
  });

  it('no ofrece lo que no se puede hacer', () => {
    // There is none of it in the store, or it already has enough.
    expect(at(RUINS, Crop.Corn, [0, 1, 1])).toMatch(/^Granero 1 de 3: falta/);
    expect(at(having(0, [3]), Crop.Corn)).toMatch(/^Granero 1 de 3: falta 2 de chile/);
    expect(at(having(3))).toBe('Granero terminado: +3 de almacén en cada viaje');
    expect(doorText(RUINS, Seedhouse, Crop.Corn, [1, 1, 1])).toBe('Semillero en ruinas: todavía nadie sabe levantarlo');
  });
});

it('seguir el viaje dice cuántos lo piden, y a quien está solo no le habla de nadie más', () => {
  expect([readyText(false, 0, 1), readyText(true, 1, 1)]).toEqual(['R · Seguir el viaje', 'La bestia se levanta']);
  expect(readyText(false, 2, 4)).toBe('R · Seguir el viaje (2 de 4)');
  expect(readyText(true, 3, 4)).toBe('R · Quedarse (3 de 4)');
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
      stock: [4, 4, 4],
    });
    Object.assign(t.host.world.players.get(0)!.mover, { x, y: y + 12 });
    deliver(20);
    return { ...t, deliver };
  }

  it('lo ve en cuanto pulsa, y el servidor hace lo mismo', () => {
    const { host, controls, deliver, hints, shown } = atTheDoor();
    expect(hints.at(-1)).toMatch(/^E · Entregar maíz/);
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
    expect(hints.at(-1)).toContain('falta 2 de maíz');
  });

  it('al terminar un nivel, en el almacén cabe más', () => {
    const { game, controls, deliver } = atTheDoor(having(0, [2, 2, 1], true));
    const before = game.shell.barn;
    controls.buttons = Btn.Interact;
    deliver(20);
    expect(game.shell.barn).toBe(before + 1);
  });

  it('ante una ruina que no se puede levantar, la tecla dice que no', () => {
    const { host, controls, deliver, marks } = atTheDoor();
    const { x, y } = BUILDING_CARDS[Seedhouse].at;
    Object.assign(host.world.players.get(0)!.mover, { x, y: y + 14 });
    deliver(20);
    const said = marks.length;
    controls.buttons = Btn.Interact;
    deliver(1);
    expect(marks.length).toBe(said + 1);
  });
});

describe('el pueblo que se ve', () => {
  function standing(here = true) {
    const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
    const layers = new Layers();
    const nothing = { timeline: { ends: [0], loop: false, impact: null, length: 0 }, layers: {}, height: 0 };
    const scene = {
      assets: { sprite: () => Texture.EMPTY, clip: (name: string) => (here ? clips.get(name)! : nothing) },
      lights: { add() {} },
      layers,
      time: 0,
    } as unknown as Scene;
    const village = new Village(scene, layers.land);
    /** Where there is something, across, with the pictures of that clip. */
    const drawn = (clip: string): number[] => {
      const frames = new Set(Object.values(clips.get(clip)!.layers).flatMap((all) => all.map((f) => f?.texture)));
      return [layers.land, layers.bodies, layers.shadows]
        .flatMap(({ children }) => children)
        .flatMap((s) => (s instanceof Sprite && s.visible && frames.has(s.texture) ? [s.x] : []));
    };
    return { village, drawn, layers };
  }

  it('cada obra está como el grupo la dejó, y su cartel se quita cuando ya se tiene en pie', () => {
    const { village, drawn } = standing();
    const looks = (rebuilt: Rebuilt): boolean[] => {
      village.draw(rebuilt, 0);
      return ['granary.ruin', 'granary.first', 'granary.third', 'sign.granary', 'ruins.inn'].map(
        (clip) => drawn(clip).length > 0,
      );
    };
    expect(looks(RUINS)).toEqual([true, false, false, true, true]);
    expect(looks(having(1))).toEqual([false, true, false, false, true]);
    expect(looks(having(3))).toEqual([false, false, true, false, true]);
  });

  it('viene de lejos mientras la bestia baja, y no está en ningún otro momento', () => {
    const { village, drawn } = standing();
    village.draw(RUINS, 0);
    const [there] = drawn('village.hill');
    village.draw(RUINS, 300);
    expect(drawn('village.hill')[0]).toBeCloseTo(there + 300);
    for (const [rebuilt, ahead] of [
      [null, 0],
      [RUINS, 5000],
    ] as const) {
      village.draw(rebuilt, ahead);
      expect([...drawn('village.hill'), ...drawn('granary.ruin')]).toEqual([]);
    }
  });

  it('sin sus dibujos, que pueden no llegar, no hay nada que ver y el juego sigue', () => {
    const { village, layers } = standing(false);
    village.draw(RUINS, 0);
    const seen = layers.bodies.children.filter((s) => s instanceof Sprite && s.visible && s.texture !== Texture.EMPTY);
    expect(seen).toEqual([]);
  });
});
