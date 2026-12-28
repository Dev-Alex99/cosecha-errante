import { Sprite, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import type { ClipArt } from '../src/art/atlas.ts';
import { timelineOf } from '../src/art/timeline.ts';
import { Actors, showAlarm, showBar, showWarning } from '../src/render/actors.ts';
import * as clips from '../src/render/clips.ts';
import { Figure } from '../src/render/figure.ts';
import { Layers, addSprite, type Scene } from '../src/render/layers.ts';

const texture = Texture.EMPTY;
/** Who is in each place. Whole sprites would take seconds to print when a test fails. */
const places = <T>(among: readonly T[], list: readonly T[]): number[] => list.map((one) => among.indexOf(one));

it('cada cuerpo tapa a los de más arriba, y a igual altura siguen como estaban', () => {
  const { crowd, bodies } = new Layers();
  const all = Array.from({ length: 40 }, () => crowd.add(new Sprite(texture), 0));
  const sprites = all.map((one) => one.sprite);
  let order = [...all];
  // Always the same, and with many at the same depth.
  let n = 7;
  const next = (): number => (n = (n * 1103 + 12_345) % 65_536) % 12;
  for (let frame = 0; frame < 30; frame++) {
    for (const one of all) if (next() < 4) one.depth = next();
    crowd.sort();
    order = order.toSorted((a, b) => a.depth - b.depth);
    const expected = places(all, order);
    expect(places(all, crowd.all)).toEqual(expected);
    expect(places(sprites, bodies.children)).toEqual(expected);
  }
});

it('quien se mueve sin adelantar a nadie no obliga a montar otra vez la escena', () => {
  const { crowd, bodies } = new Layers();
  const [a, b] = [10, 20].map((depth) => Object.assign(crowd.add(new Sprite(texture), 0), { depth }));
  crowd.sort();
  const move = vi.spyOn(bodies, 'setChildIndex');
  a.depth = 19;
  crowd.sort();
  expect(move).not.toHaveBeenCalled();
  b.depth = 18;
  crowd.sort();
  expect(move).toHaveBeenCalledOnce();
});

it('quien se va no deja su sitio a otro', () => {
  const { crowd, bodies } = new Layers();
  const [first, second] = [crowd.add(new Sprite(texture), 0), crowd.add(new Sprite(texture), 0)];
  crowd.remove(first);
  second.depth = 5;
  crowd.sort();
  expect(places([second], crowd.all)).toEqual([0]);
  expect(places([second.sprite], bodies.children)).toEqual([0]);
});

it('todos los sprites tienen la misma forma, hagan lo que hagan, y todas las capas también', () => {
  const layers = new Layers();
  const frame = [{ texture, ax: 0.5, ay: 1 }];
  const art: ClipArt = {
    timeline: timelineOf({ ticks: [1], loop: true, impact: null }),
    layers: { ground: frame, legs: frame, body: frame, team: frame, mark: frame, glow: frame },
    height: 9,
  };
  const stance = { ...clips.createStance(), moving: true, progress: 0.4, age: 3, left: 5, time: 1.3, mark: texture };
  for (const parent of [undefined, layers.shots]) {
    const figure = new Figure(layers, texture, { parent });
    figure.draw(art, 0, 1.5, 2.5, stance);
    figure.depth = 2.5;
    figure.alpha = 0.5;
    figure.still(texture, 1.5, 2.5, stance, 0xff0000);
    for (const motion of [clips.hop, clips.brace, clips.lie, clips.swell, clips.struggle, clips.blink, clips.lob(4)])
      motion(figure.body, stance);
    figure.hide();
  }
  // Legs, body, team, mark and glow, each figure in its place.
  expect([layers.bodies, layers.shots].map((layer) => layer.children.length)).toEqual([5, 5]);
  const actor = new Actors({ assets: { sprite: () => texture }, layers, frame: 0 } as unknown as Scene).get(1);
  showWarning(actor, 1.5, 2.5, 30);
  showAlarm(actor, 1.5, 2.5, 30, 1);
  showBar(actor, 1.5, 2.5, 0.5, 0xff0000, true);
  addSprite(layers.fx, texture);
  layers.crowd.sort();

  const shapeOf = (one: object): string => Object.keys(one).join();
  const parts = layers.world.children;
  const sprites = parts.flatMap((layer) => layer.children);
  expect(sprites.length).toBeGreaterThan(10);
  expect(new Set(sprites.map(shapeOf)).size).toBe(1);
  expect(new Set([layers.world, ...parts].map(shapeOf)).size).toBe(1);
});
