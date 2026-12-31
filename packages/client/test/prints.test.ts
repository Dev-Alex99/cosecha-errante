import { Container, Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Biome, World, decodeSnapshot, encodeSnapshot, type BiomeId } from '@ce/shared';
import { Crossing } from '../src/render/crossing.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Prints } from '../src/render/prints.ts';
import { FAR } from '../src/render/props.ts';
import { packedClips } from './packed.ts';

const packed = packedClips(new TextureSource({ width: 2048, height: 2048 }));
const add = vi.fn<(...args: unknown[]) => void>();
const raise = vi.fn<(...args: unknown[]) => void>();
let scene: Scene;
let floor: Container;
let prints: Prints;

beforeEach(() => {
  add.mockClear();
  raise.mockClear();
  const assets = { sprite: () => Texture.EMPTY, clip: (name: string) => packed.get(name)! };
  scene = { assets, layers: new Layers(), lights: { add }, fx: { add: raise }, time: 50 } as unknown as Scene;
  floor = new Container();
  prints = new Prints(scene, floor, scene.layers.soil);
});

/** The whole land is that. */
const land = (biome: BiomeId): Crossing => Object.assign(new Crossing(), { behind: biome, ahead: biome });
const seen = (layer: Container): Sprite[] => (layer.children as Sprite[]).filter(({ visible }) => visible);

describe('la huella de la bestia', () => {
  const beast = (): Sprite[] => seen(floor.children[0]);

  it('en el volcán alumbra al pisar, se apaga y se queda en el suelo', () => {
    const volcano = land(Biome.Volcano);
    prints.stamp(100, 40, volcano, 0);
    prints.draw(null, 0, volcano);
    expect(add.mock.lastCall).toMatchObject([100, 40, {}, 1, 1]);
    scene.time += 0.3;
    prints.draw(null, 10, volcano);
    const [x, , , , part] = add.mock.lastCall!;
    expect(x).toBe(90);
    expect(part).toBeGreaterThan(0);
    expect(part).toBeLessThan(1);
    add.mockClear();
    scene.time += 60;
    prints.draw(null, 20, volcano);
    expect(add).not.toHaveBeenCalled();
    expect(beast()).toHaveLength(1);
  });

  it('se va con el terreno, y fuera de la pantalla ya no está', () => {
    const forest = land(Biome.Forest);
    prints.stamp(0, 40, forest, 500);
    prints.draw(null, 500, forest);
    expect(beast().map((s) => s.x + s.parent!.x)).toEqual([0]);
    prints.draw(null, 500 + FAR.x + 1, forest);
    expect(beast()).toEqual([]);
  });
});

describe('quien juega', () => {
  /** Walks along the snow at the edge of the shell. */
  function walk(biome: BiomeId, steps: number, far = 4): void {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    const b = decodeSnapshot(encodeSnapshot(w));
    const place = land(biome);
    for (let i = 0; i < steps; i++) {
      scene.time += 0.05;
      prints.draw({ b, me: b.players[0].id, x: -20 + i * far, y: 170, aim: 0 } as FrameData, 0, place);
    }
  }

  it('deja huellas en la nieve, que se rellenan, y ninguna en el bosque', () => {
    walk(Biome.Forest, 20);
    expect(seen(scene.layers.soil)).toEqual([]);
    walk(Biome.Ice, 20);
    const tracks = seen(scene.layers.soil);
    expect(tracks.length).toBeGreaterThan(5);
    // One foot and then the other. The first is where the walk before this one ended.
    const feet = tracks.slice(1).map(({ y }) => Math.sign(y - 179));
    expect(feet.every((side, i) => i === 0 || side === -feet[i - 1])).toBe(true);
    expect(tracks.every(({ alpha }) => alpha === 1)).toBe(true);
    scene.time += 19;
    prints.draw(null, 0, land(Biome.Ice));
    walk(Biome.Ice, 1);
    expect(tracks[0].alpha).toBeLessThan(1);
    scene.time += 30;
    walk(Biome.Ice, 1);
    expect(tracks[0].visible).toBe(false);
  });

  it('echa vaho en el frío, a ratos', () => {
    walk(Biome.Forest, 200, 0);
    expect(raise).not.toHaveBeenCalled();
    // Ten seconds, standing still.
    walk(Biome.Ice, 200, 0);
    const many = raise.mock.calls.length;
    expect(many).toBeGreaterThan(5);
    expect(many).toBeLessThan(40);
  });
});
