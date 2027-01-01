import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import {
  Awakened,
  BOMB,
  CORN_SHOT,
  Ev,
  EnemyKind,
  PLOTS,
  Shot,
  Stage,
  Upgrade,
  computeStats,
  type EnemyView,
  type PlotView,
  type ShotKind,
  type Snapshot,
} from '@ce/shared';
import type { Assets } from '../src/art/atlas.ts';
import { cardOf } from '../src/entities/events.ts';
import { SHOT_CARDS } from '../src/entities/index.ts';
import { Brambles } from '../src/render/brambles.ts';
import { createStance } from '../src/render/clips.ts';
import { Enemies } from '../src/render/enemies.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Shots } from '../src/render/shots.ts';
import { packedClips } from './packed.ts';
import './all-cards.ts';

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
/** The clip that each picture is of. */
const nameOf = new Map(
  [...clips].flatMap(([name, { layers }]) =>
    Object.values(layers).flatMap((frames) => frames.flatMap((one) => (one ? [[one.texture, name] as const] : []))),
  ),
);

let scene: Scene, brambles: Brambles;
beforeEach(() => {
  scene = {
    assets: { sprite: () => Texture.EMPTY, clip: (name) => clips.get(name)! } as Partial<Assets>,
    layers: new Layers(),
    lights: { add() {} },
    fx: { add() {}, puff() {} },
    time: 20,
    frame: 0,
  } as unknown as Scene;
  brambles = new Brambles(scene);
});
const seen = (): { name: string; x: number; y: number }[] =>
  (scene.layers.bodies.children as Sprite[])
    .filter(({ visible, texture }) => visible && nameOf.get(texture)?.startsWith('thorns.'))
    .map(({ texture, x, y }) => ({ name: nameOf.get(texture)!, x, y }));
const draw = (time: number, plot: Partial<PlotView>, i = 0): string[] => {
  scene.time = time;
  brambles.plot(i, { stage: Stage.Growing, wild: true, ...plot } as PlotView, createStance());
  return seen().map(({ name }) => name);
};

it('la zarza crece cuando alguien riega, se eriza cuando su planta se inquieta y cae con ella', () => {
  expect(draw(20, { wild: false, stage: Stage.Dry })).toEqual([]);
  expect(draw(21, {})).toEqual(['thorns.grows']);
  expect(draw(30, {})).toEqual(['thorns.still']);
  expect(draw(40, { stage: Stage.Ripe })).toEqual(['thorns.still']);
  expect(draw(50, { stage: Stage.Restless })).toEqual(['thorns.bristles']);
  expect(draw(51, { stage: Stage.Empty, wild: false })).toEqual(['thorns.falls']);
  expect(draw(60, { stage: Stage.Empty, wild: false })).toEqual([]);
  // Planted again at once: there is nothing left of the one before.
  expect(draw(61, {})).toEqual(['thorns.grows']);
  expect(draw(70, { stage: Stage.Empty, wild: false })).toEqual(['thorns.falls']);
  expect(draw(70.1, { stage: Stage.Dry, wild: false })).toEqual([]);
});

it('la que ya estaba cuando alguien llega ni crece ni cae delante de él, y va en su parcela', () => {
  expect(draw(20, { stage: Stage.Empty, wild: false }, 3)).toEqual([]);
  expect(draw(20, {}, 5)).toEqual(['thorns.still']);
  const [{ x }] = seen();
  expect(Math.abs(x - PLOTS[5].x)).toBeLessThan(1);
  // In front of its plant, which stands a little further back.
  const [{ depth }] = scene.layers.crowd.all.filter(({ sprite }) => sprite.visible && nameOf.has(sprite.texture));
  expect(depth).toBeGreaterThan(PLOTS[5].y + 6);
});

it('quien despierta de una lleva su collar encima, de su tamaño, hasta que cae', () => {
  const enemies = new Enemies(scene);
  const show = (...all: Partial<EnemyView>[]): void => {
    scene.frame++;
    const list = all.map((e, id) => [id, { id, hp: 1, state: 'walk', age: 0, thorns: true, ...e }] as const);
    const s = { tick: 0, players: [], enemies: new Map(list) } as unknown as Snapshot;
    enemies.draw({ a: s, b: s, t: 1 } as FrameData);
  };
  const three = [Awakened.Corn, Awakened.Chili, Awakened.Pumpkin].map((kind, i) => ({ kind, x: i * 60, y: 0 }));
  // Until the part of the workshop arrives, as any other.
  show(...three);
  expect(seen()).toEqual([]);
  enemies.brambles = brambles;
  show(...three, { kind: EnemyKind.Corn, x: 200, y: 0, thorns: false });
  expect(seen().map(({ name }) => name)).toEqual(['thorns.corn', 'thorns.chili', 'thorns.pumpkin']);
  seen().forEach(({ x }, i) => expect(Math.abs(x - three[i].x)).toBeLessThan(4));
  const depths = (isCollar: boolean): number[] =>
    scene.layers.crowd.all.flatMap(({ sprite, depth }) =>
      sprite.visible && nameOf.get(sprite.texture)?.startsWith('thorns.') === isCollar ? [depth] : [],
    );
  expect(depths(true).every((depth) => depth > Math.max(0, ...depths(false)))).toBe(true);
  show(three[0]);
  expect(seen().map(({ name }) => name)).toEqual(['thorns.corn']);
  show();
  expect(seen()).toEqual([]);
});

it('la calabaza de mecha enseña en el suelo hasta dónde llega, y ese es su golpe', () => {
  const { bombRadius, wick } = computeStats([Upgrade.WickPumpkin]);
  const { clip, flat, arc, sound } = SHOT_CARDS[Shot.Wick];
  expect([flat, arc, sound]).toEqual([true, undefined, 'wick']);
  expect(clip.clip).toBe('wick.lies');
  const { timeline, layers } = clips.get('wick.lies')!;
  // However long the wick is, its blow is the burst.
  expect(timeline.blow).toBeGreaterThan(0);
  const widest = Math.max(...Object.values(layers).flatMap((all) => all.map((one) => one?.texture.width ?? 0)));
  expect(Math.abs(widest / 2 - bombRadius)).toBeLessThan(6);
  // And it is drawn from the moment it lies there.
  expect(timeline.blow).toBe(wick);
});

it('revienta más grande que ninguna otra, y la de Pulpa pesada, como siempre', () => {
  const boomOf = (upgrade?: (typeof Upgrade)[keyof typeof Upgrade]): unknown => {
    const far = computeStats(upgrade === undefined ? [] : [upgrade]).bombRadius - BOMB.radius;
    return cardOf({ type: Ev.Boom, x: 0, y: 0, a: Math.round(far), target: 0 }).clip;
  };
  expect(boomOf(Upgrade.WickPumpkin)).toBe('wick.boom');
  expect(boomOf(Upgrade.HeavyPulp)).toBe(boomOf());
  expect(boomOf()).not.toBe('wick.boom');
});

it('la hilera deja una sola estela, que dura lo que sus granos, y al atravesar se ve como la de siempre', () => {
  const { clip, tail, through } = SHOT_CARDS[Shot.RowKernel];
  expect(clip.clip).toBe('row.grain');
  expect(through).toBe(SHOT_CARDS[Shot.HardKernel].through);
  expect(tail).toMatchObject({ life: CORN_SHOT.life });
  expect(tail!.clips.map((one) => one.clip)).toEqual(['row.wake', 'row.wakeThin', 'row.wakeEnd']);
});

it('entre el vuelo de la calabaza, su mecha y el estallido no hay un hueco, y con los demás disparos sigue igual', () => {
  const shots = new Shots(scene);
  const at = (kind?: ShotKind): Snapshot =>
    ({ shots: new Map(kind === undefined ? [] : [[7, { id: 7, kind, x: 5, y: 5, life: 1, owner: 1 }]]) }) as Snapshot;
  /** How many are drawn that much of the way from one snapshot to the next. */
  const drawn = (t: number, before?: ShotKind, after?: ShotKind): number => {
    const [a, b] = [Object.assign(at(before), { tick: 0 }), Object.assign(at(after), { tick: 2 })];
    shots.draw({ a, b, t, me: 0, ghosts: [] } as unknown as FrameData);
    return [scene.layers.shots, scene.layers.emit, scene.layers.bodies].reduce(
      (sum, { children }) =>
        sum +
        (children as Sprite[]).filter(
          ({ visible, texture }) => visible && texture !== Texture.EMPTY && nameOf.has(texture),
        ).length,
      0,
    );
  };
  expect(drawn(0.1, undefined, Shot.Wick)).toBeGreaterThan(0);
  expect(drawn(0.1, Shot.Wick)).toBeGreaterThan(0);
  expect(drawn(1, Shot.Wick)).toBe(0);
  expect(drawn(0.1, undefined, Shot.Pebble)).toBe(0);
  expect(drawn(0.1, Shot.Pebble)).toBe(0);
});
