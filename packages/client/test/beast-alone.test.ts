import { Container, Point, Texture, TextureSource, type Sprite, type TilingSprite } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import { Biome, World, decodeSnapshot, encodeSnapshot } from '@ce/shared';
import { Beast } from '../src/render/beast.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Scenery } from '../src/render/scenery.ts';
import { packedClips } from './packed.ts';

const packed = packedClips(new TextureSource({ width: 2048, height: 2048 }));
let scene: Scene;
let beast: Beast;
/** The clips that were asked for in the last frame. */
let asked: string[];

beforeEach(() => {
  const nothing = { add() {}, puff() {} };
  const assets = {
    sprite: () => Texture.EMPTY,
    clip: (name: string) => {
      asked.push(name);
      return packed.get(name)!;
    },
    leg: new Texture(),
    shell: new Texture(),
  };
  scene = { assets, layers: new Layers(), lights: nothing, fx: nothing, time: 0, frame: 0 } as unknown as Scene;
  const ground = Object.assign(new Container(), { tilePosition: new Point() }) as unknown as TilingSprite;
  asked = [];
  beast = new Beast(scene, new Scenery(scene, ground));
});

const FRAME = { x: 0, y: 0, width: 100, height: 100 };
const world = new World(1);
world.addPlayer(0);
world.start();
// Neither hungry nor content.
Object.assign(world, { food: 40, content: false });
const s = decodeSnapshot(encodeSnapshot(world));
const playing = { a: s, b: s, t: 1, biome: Biome.Forest } as FrameData;

/** What its head looks like, and then its heart. */
function draw(f: FrameData | null, seconds = 0.1): string[] {
  scene.time += seconds;
  asked = [];
  beast.draw(seconds, f, FRAME);
  return [...asked];
}

it('en el menú hace algo de vez en cuando, y vuelve a andar', () => {
  const seen = Array.from({ length: 200 }, () => draw(null)[0]);
  expect(new Set(seen)).toEqual(new Set(['beast.walk', 'beast.sigh', 'beast.pleased']));
  // Most of the time it walks.
  expect(seen.filter((clip) => clip === 'beast.walk').length).toBeGreaterThan(120);
  // In a game, only for a reason.
  draw(playing, 5);
  expect(new Set(Array.from({ length: 200 }, () => draw(playing)[0]))).toEqual(new Set(['beast.walk']));
});

it('en el menú, para quien pide calma, se queda quieta', () => {
  scene.calm = true;
  const { leg: texture } = scene.assets;
  const legs = (scene.layers.land.children as Sprite[]).filter((s) => s.texture === texture);
  const seen = Array.from({ length: 200 }, () => [...draw(null), ...legs.map(({ x, y }) => `${x} ${y}`)].join());
  expect(legs).toHaveLength(4);
  expect(new Set(seen).size).toBe(1);
});

it('sigue llorando mientras no tiene hambre, y no a la vez que hace otra cosa', () => {
  const drips = 'sobs.drips';
  expect(draw(playing)).not.toContain(drips);
  const s = { ...playing.b, tearful: 60 },
    cries = { ...playing, a: s, b: s };
  expect(draw(cries)).toContain(drips);
  const tears = (scene.layers.land.children as Sprite[]).filter(
    ({ visible, texture }) => visible && packed.get(drips)!.layers.glow!.some((frame) => frame?.texture === texture),
  );
  expect(tears).toHaveLength(1);
  beast.react('eatOnion');
  draw(cries);
  expect(tears[0].visible).toBe(false);
  draw(cries, 20);
  expect(tears[0].visible).toBe(true);
  draw(playing);
  expect(tears[0].visible).toBe(false);
});
