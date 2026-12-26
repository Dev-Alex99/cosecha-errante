import { Texture } from 'pixi.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { Crop, Deed, World, decodeSnapshot, encodeSnapshot, type PlayerView } from '@ce/shared';
import { timelineOf } from '../src/art/timeline.ts';
import { OneShots } from '../src/render/one-shots.ts';
import { Fx } from '../src/render/fx.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { Lights } from '../src/render/lights.ts';
import { createDeed, type FrameData } from '../src/render/moment.ts';
import type { Stance } from '../src/render/clips.ts';
import { PLAYER_CARDS } from '../src/entities/player.ts';
import { Players } from '../src/render/players.ts';

let scene: Scene;
let players: Players;
beforeEach(() => {
  const nothing = { add() {}, puff() {} };
  const assets = { sprite: () => Texture.EMPTY };
  scene = { assets, layers: new Layers(), lights: nothing, fx: nothing, time: 5, frame: 1 } as unknown as Scene;
  players = new Players(scene);
});

/** The body of the only player, drawn while they do that and the client predicts it or not. */
function drawn(change: Partial<PlayerView>, mine: Partial<FrameData['mine']> = {}) {
  const w = new World(1);
  w.addPlayer(0);
  const s = decodeSnapshot(encodeSnapshot(w));
  Object.assign(s.players[0], change);
  const own = { moving: false, dashT: 0, deed: createDeed(), ...mine };
  scene.frame++;
  players.draw({ a: s, b: s, t: 1, me: 0, x: 0, y: 0, aim: 0, mine: own } as unknown as FrameData);
  const body = scene.layers.bodies.children.find(({ visible }) => visible)!;
  return { rotation: body.rotation, x: body.x, y: body.y, wide: body.scale.x, tall: body.scale.y };
}
const REST = { rotation: 0, x: 0, y: 6, wide: 1, tall: 1 };
const doing = (deed: Deed, age: number) => ({ deed: { deed, crop: Crop.Corn, age, start: 0 } });

describe('el cuerpo de un jugador', () => {
  it('hace el gesto mientras dura, sobre lo que esté haciendo, y luego vuelve', () => {
    expect(drawn({})).toEqual(REST);
    expect(drawn({}, doing(Deed.Plant, 3)).tall).toBeCloseTo(0.65);
    expect(drawn({}, doing(Deed.Plant, 6))).toEqual(REST);
    expect(drawn({}, doing(Deed.Fire, 0)).x).toBe(-3);
  });

  it('si no lo predice el cliente, hace lo que dice el servidor', () => {
    expect(drawn({ deed: Deed.Rise, deedAge: 0 }).rotation).toBeCloseTo(Math.PI / 2);
    expect(drawn({ deed: Deed.Rise, deedAge: 0 }, doing(Deed.Water, 4)).rotation).toBeCloseTo(0.35);
  });

  it('quien no puede pedir andar porque está en el suelo no mueve las piernas, y quien ayuda se agacha', () => {
    const near = { ...createDeed() };
    scene.time = 1;
    expect(drawn({}, { moving: true, deed: near }).y).toBeLessThan(6);
    const w = new World(1);
    for (const id of [0, 1]) w.addPlayer(id);
    const s = decodeSnapshot(encodeSnapshot(w));
    const tall = (mate: Partial<PlayerView>): number => {
      Object.assign(s.players[1], { downed: false, absent: false, x: 5, y: 0, ...mate });
      scene.frame++;
      players.draw({
        a: s,
        b: s,
        t: 1,
        me: 0,
        x: 0,
        y: 0,
        aim: 0,
        mine: { moving: false, dashT: 0, deed: near },
      } as never);
      return scene.layers.bodies.children[0].scale.y;
    };
    expect(tall({})).toBe(1);
    expect(tall({ downed: true })).toBeLessThan(0.9);
    expect(tall({ downed: true, absent: true })).toBe(1);
  });

  it('se sabe desde cuándo hace lo que sigue haciendo, y con qué cultivo', () => {
    const { clips } = PLAYER_CARDS[0];
    const seen: Stance[] = [];
    const before = { ...clips };
    for (const bearing of ['rest', 'down'] as const)
      Object.assign(clips, {
        [bearing]: { ...clips[bearing], motion: (_: unknown, s: Stance) => void seen.push({ ...s }) },
      });
    scene.time = 1;
    drawn({});
    scene.time = 2;
    drawn({ downed: true });
    scene.time = 2.5;
    drawn({ downed: true, revive: 0.4 });
    Object.assign(clips, before);
    expect(seen.map(({ age }) => age)).toEqual([0, 0, 15]);
    expect(seen.map(({ progress }) => progress)).toEqual([0, 0, expect.closeTo(0.4)]);
    expect(seen[0].feet).toBe(6);
  });

  it('en el suelo solo se ve caer, y al esquivar, esquivar', () => {
    const down = drawn({ downed: true }).rotation;
    expect(down).toBeCloseTo(Math.PI / 2);
    expect(drawn({ downed: true }, doing(Deed.Plant, 3)).rotation).toBeCloseTo(Math.PI / 2);
    // It starts standing.
    expect(drawn({ downed: true, deed: Deed.Fall, deedAge: 0 }).rotation).toBe(0);
    expect(drawn({}, { ...doing(Deed.Plant, 3), dashT: 4 })).toMatchObject({ wide: 1.25, tall: 0.8 });
  });
});

it('lo que el servidor no hizo se quita, y lo demás se queda', () => {
  const lit: unknown[][] = [];
  const undone: number[] = [];
  const lights = {
    flash: (...flash: unknown[]) => void lit.push(flash),
    undo: (seq: number) => void undone.push(seq),
  } as unknown as Lights;
  const { fx: layer } = scene.layers;
  const fx = new Fx(scene.assets, layer, lights);
  fx.puff(0, 0, 0xffffff, 3, 1);
  fx.guess = 7;
  fx.puff(0, 0, 0xffffff, 4, 1);
  fx.flash(0, 0, {} as never);
  fx.guess = 0;
  const visible = (): number => layer.children.filter((s) => s.visible).length;
  fx.step(0);
  expect(visible()).toBe(7);
  expect(lit[0].at(-1)).toBe(7);
  fx.undo(7);
  fx.step(0);
  expect(visible()).toBe(3);
  expect(undone).toEqual([7]);
});

it('lo que se dibuja entero en un sitio también se quita si no pasó', () => {
  const art = {
    timeline: timelineOf({ ticks: [30], loop: false, impact: null }),
    layers: { body: [{ texture: Texture.EMPTY, ax: 0, ay: 0 }] },
    height: 1,
  };
  const oneShots = new OneShots(scene);
  oneShots.add(art, 0, 0);
  oneShots.add(art, 5, 0, 1, 0, 7);
  const visible = (): number[] => scene.layers.bodies.children.filter((s) => s.visible).map((s) => s.x);
  oneShots.draw();
  expect(visible()).toEqual([0, 5]);
  oneShots.undo(7);
  oneShots.draw();
  expect(visible()).toEqual([0]);
});
