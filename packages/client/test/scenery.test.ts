import { Container, Point, Texture, TextureSource, type TilingSprite } from 'pixi.js';
import { expect, it } from 'vitest';
import { Biome, World, decodeSnapshot, encodeSnapshot, type BiomeId } from '@ce/shared';
import { BIOME_CARDS } from '../src/entities/biomes/index.ts';
import { Beast } from '../src/render/beast.ts';
import type { Countries } from '../src/render/countries.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Scenery } from '../src/render/scenery.ts';
import type { Terrain } from '../src/render/terrain.ts';
import { packedClips } from './packed.ts';

const FRAME = { x: 0, y: 0, width: 640, height: 360 };

/** A scenery with every biome ready, and what it does while the beast walks. */
function walking(isReady: (biome: BiomeId) => boolean = () => true) {
  const packed = packedClips(new TextureSource({ width: 2048, height: 2048 }));
  const assets = {
    sprite: () => Texture.EMPTY,
    clip: (name: string) => packed.get(name)!,
    shell: new Texture(),
    leg: new Texture(),
  };
  const lights = { add() {}, shine() {}, dark: 0, body: 0xffffff };
  const scene = { assets, layers: new Layers(), lights, fx: { add() {} }, time: 0, frame: 0 } as unknown as Scene;
  const ground = Object.assign(new Container(), { tilePosition: new Point() }) as unknown as TilingSprite;
  const planes = { land: new Container(), veil: new Container(), shell: new Container(), glow: new Container() };
  const terrain = { planes, between() {}, draw() {}, tread() {} } as unknown as Terrain;
  const countries = { get: (biome: BiomeId) => (isReady(biome) ? {} : null), want() {} } as unknown as Countries;
  const scenery = new Scenery(scene, ground, countries, terrain);
  const go = (biome: BiomeId, frames: number, unseen = false): boolean[] =>
    Array.from({ length: frames }, () => {
      scenery.draw(1 / 30, { biome, b: { players: [] } } as unknown as FrameData, 1, unseen, FRAME, Infinity);
      return scenery.begins;
    });
  return { scene, scenery, go };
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

it('hasta que el siguiente no está listo se sigue viendo el de antes', () => {
  let ready = false;
  const { scenery, go } = walking((biome) => ready || biome === Biome.Forest);
  go(Biome.Forest, 1, true);
  expect(go(Biome.Ice, 90)).not.toContain(true);
  expect(scenery.cardAt(0)).toBe(BIOME_CARDS[Biome.Forest]);
  ready = true;
  expect(go(Biome.Ice, 1)).toEqual([true]);
});

it('los árboles y las rocas del bioma se ven, y se van con el terreno', () => {
  const { scene, go } = walking();
  // Those that have a picture, and where they are.
  const there = (layer: Container): number[] =>
    (layer.children as Container[]).flatMap((s) =>
      s.children.length > 0 ? there(s) : s.visible && s.getSize().width > 1 ? [s.getGlobalPosition().x] : [],
    );
  go(Biome.Forest, 1, true);
  const before = there(scene.layers.land);
  expect(before.length).toBeGreaterThan(10);
  go(Biome.Forest, 5);
  const after = there(scene.layers.land);
  expect(after.filter((x) => before.includes(x + 5)).length).toBeGreaterThan(8);
});

it('lo que la bestia anda a la vista se cruza, y lo que anduvo sin que nadie mirara, no', () => {
  const { scene, scenery } = walking();
  const beast = new Beast(scene, scenery);
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const go = (biome: BiomeId, distance: number): void => {
    w.distance = distance;
    const s = decodeSnapshot(encodeSnapshot(w));
    beast.draw(1 / 30, { a: s, b: s, t: 1, biome } as FrameData, FRAME);
  };
  go(Biome.Forest, 1);
  go(Biome.Forest, 1.01);
  go(Biome.Volcano, 1.02);
  expect(scenery.crosses).toBe(true);
  // The tab was hidden for a while.
  go(Biome.Volcano, 30);
  expect(scenery.crosses).toBe(false);
  expect(scenery.cardAt(0)).toBe(BIOME_CARDS[Biome.Volcano]);
  // Another game.
  go(Biome.Forest, 0);
  expect(scenery.crosses).toBe(false);
});
