import { Container, Point, Texture, TextureSource, type TilingSprite } from 'pixi.js';
import { expect, it } from 'vitest';
import { Biome, type BiomeId } from '@ce/shared';
import { BIOME_CARDS } from '../src/entities/biomes/index.ts';
import type { Countries } from '../src/render/countries.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Scenery } from '../src/render/scenery.ts';
import type { Terrain } from '../src/render/terrain.ts';
import { packedClips } from './packed.ts';

const FRAME = { x: 0, y: 0, width: 640, height: 360 };

/** A scenery with every biome ready, and what it does while the beast walks. */
function walking() {
  const packed = packedClips(new TextureSource({ width: 2048, height: 2048 }));
  const assets = { sprite: () => Texture.EMPTY, clip: (name: string) => packed.get(name)!, shell: new Texture() };
  const lights = { add() {}, shine() {}, dark: 0, body: 0xffffff };
  const scene = { assets, layers: new Layers(), lights, fx: { add() {} }, time: 0, frame: 0 } as unknown as Scene;
  const ground = Object.assign(new Container(), { tilePosition: new Point() }) as unknown as TilingSprite;
  const planes = { land: new Container(), veil: new Container(), shell: new Container(), glow: new Container() };
  const terrain = { planes, between() {}, draw() {}, tread() {} } as unknown as Terrain;
  const countries = { get: () => ({}), want() {} } as unknown as Countries;
  const scenery = new Scenery(scene, ground, countries, terrain);
  const go = (biome: BiomeId, frames: number, unseen = false): boolean[] =>
    Array.from({ length: frames }, () => {
      scenery.draw(1 / 30, { biome, b: { players: [] } } as unknown as FrameData, 1, unseen, FRAME, Infinity);
      return scenery.begins;
    });
  return { scenery, go };
}

it('el cielo, también el de la última noche, pasa de un bioma a otro con la frontera', () => {
  const { scenery, go } = walking();
  const { sky: forest, last: red } = BIOME_CARDS[Biome.Forest],
    { sky: ice, last: cold } = BIOME_CARDS[Biome.Ice];
  go(Biome.Forest, 1, true);
  expect(scenery.sky).toEqual(forest);
  expect(scenery.last).toEqual(red);
  const between: number[] = [];
  for (let i = 0; i < 3000; i++) {
    go(Biome.Ice, 1);
    const { seconds } = scenery.sky;
    if (seconds < forest.seconds && seconds > ice.seconds) between.push(scenery.last.falls.night);
  }
  // Little by little, and both at once.
  expect(new Set(between).size).toBeGreaterThan(10);
  expect(between[0]).not.toBe(cold.falls.night);
  expect(scenery.sky).toEqual(ice);
  expect(scenery.last).toEqual(cold);
});

it('dice una sola vez que la bestia entra en otro bioma, y no al llegar a la partida', () => {
  const { go } = walking();
  expect(go(Biome.Forest, 60, true)).not.toContain(true);
  const said = go(Biome.Volcano, 2000);
  expect(said[0]).toBe(true);
  expect(said.filter(Boolean)).toHaveLength(1);
});
