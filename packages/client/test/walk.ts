import { Container, Point, Texture, TextureSource, type TilingSprite } from 'pixi.js';
import type { BiomeId } from '@ce/shared';
import type { Countries } from '../src/render/countries.ts';
import { Lands } from '../src/render/lands.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Scenery } from '../src/render/scenery.ts';
import type { Terrain } from '../src/render/terrain.ts';
import { packedClips } from './packed.ts';

export const FRAME = { x: 0, y: 0, width: 640, height: 360 };

const still = { tick: 0, players: [] };
/** A moment in which nothing happens. */
export const STILL = { a: still, b: still, t: 1, comes: [] };

/** A scenery with every biome ready, and what it does while the beast walks. */
export function walking(isReady: (biome: BiomeId) => boolean = () => true, draws = true) {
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
  /** The seconds with which the surfaces were last drawn, how far the forest was over the shell and which two there were. */
  const surfaces = { time: NaN, forest: 0, kinds: [] as (BiomeId | null)[] };
  const draw = (...[, , time, , , , , , forest]: Parameters<Terrain['draw']>): void =>
    void Object.assign(surfaces, { time, forest });
  const between = (behind: BiomeId | null, _a: unknown, ahead: BiomeId | null): void =>
    void (surfaces.kinds = [behind, ahead]);
  const terrain = { planes, between, draw, tread() {} } as unknown as Terrain;
  /** What was asked of them in the last frame. */
  const asked = { want: [] as BiomeId[], tidy: [] as (number | null)[] };
  const countries = {
    get: (biome: BiomeId) => (isReady(biome) ? {} : null),
    want: (id: BiomeId, next: readonly BiomeId[]) => void (asked.want = [id, ...next]),
    tidy: (...of: (number | null)[]) => void (asked.tidy = of),
  } as unknown as Countries;
  const scenery = new Scenery(scene, ground);
  scenery.lands = new Lands(scene, scenery, countries, draws ? terrain : null);
  const go = (biome: BiomeId, frames: number, unseen = false): boolean[] =>
    Array.from({ length: frames }, () => {
      scenery.draw(1 / 30, { biome, ...STILL } as unknown as FrameData, 1, unseen, FRAME, Infinity);
      return scenery.begins;
    });
  return { scene, scenery, ground, planes, surfaces, asked, go };
}
