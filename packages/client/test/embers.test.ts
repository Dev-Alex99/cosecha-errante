import { Texture, TextureSource } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import { EnemyKind, type EnemyView, type Snapshot } from '@ce/shared';
import type { Assets, ClipName } from '../src/art/atlas.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { slowFire } from '../src/parts/crafts.ts';
import { Enemies } from '../src/render/enemies.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { packedClips } from './packed.ts';
import './all-cards.ts';

// How whoever burns with slow fire is drawn.

const clipsOf = packedClips(new TextureSource({ width: 2048, height: 2048 }));
let scene: Scene, lit: unknown[][];
beforeEach(() => {
  lit = [];
  scene = {
    assets: { sprite: () => Texture.EMPTY, clip: (name) => clipsOf.get(name)! } as Partial<Assets>,
    layers: new Layers(),
    lights: { add: (...light: unknown[]) => void lit.push(light) },
    fx: { add() {}, puff() {} },
    time: 0,
    frame: 0,
  } as unknown as Scene;
});

const view = (more: Partial<EnemyView>): EnemyView =>
  ({
    id: 1,
    x: 0,
    y: 0,
    hp: 1,
    state: 'walk',
    age: 0,
    hurt: false,
    burning: true,
    embers: true,
    fades: false,
    ...more,
  }) as EnemyView;
function show(enemies: Enemies, all: EnemyView[]): void {
  scene.frame++;
  const s = { tick: 0, players: [], enemies: new Map(all.map((e) => [e.id, e])) } as unknown as Snapshot;
  enemies.draw({ a: s, b: s, t: 1 } as FrameData);
}
it('si arde a fuego lento lleva brasas, según su tamaño, y no la llama de siempre', () => {
  const enemies = new Enemies(scene);
  const clips: string[] = [];
  const { assets } = scene;
  Object.assign(scene, { assets: { ...assets, clip: (name: ClipName) => (clips.push(name), assets.clip(name)) } });
  enemies.slowFire = slowFire;
  const seen = (kind: EnemyKind, embers: boolean, fades = false): string[] => {
    clips.length = 0;
    show(enemies, [view({ kind, burning: true, embers, fades })]);
    return clips.filter((name) => /^ember\.|burn|fire|flame/.test(name));
  };
  expect(seen(EnemyKind.Tick, true)).toContain('ember.small');
  expect(seen(EnemyKind.Pumpkin, true)).toContain('ember.big');
  expect(seen(EnemyKind.Tick, true, true)).toContain('ember.smallFades');
  expect(lit.at(-1)![2]).toBe(slowFire.light);
  expect(seen(EnemyKind.Tick, false)).toEqual([ENEMY_CARDS[EnemyKind.Tick].burning.clip]);
});

it('las brasas se apagan desde que empiezan a hacerlo, y si vuelve a prender, otra vez desde el principio', () => {
  const enemies = new Enemies(scene),
    sizes: (number | null)[] = [];
  enemies.slowFire = { ...slowFire, sizeOf: (_, since) => (sizes.push(since), 1) };
  const at = (time: number, fades: boolean): void => {
    scene.time = time;
    show(enemies, [view({ kind: EnemyKind.Tick, burning: true, embers: true, fades })]);
  };
  at(10, false);
  at(11, true);
  at(12.5, true);
  at(13, false);
  at(14, true);
  expect(sizes).toEqual([null, 0, 1.5, null, 0]);
});

it('en un jefe el fuego lento no lleva la llama de los demás, que es de otro tamaño', () => {
  const enemies = new Enemies(scene),
    clips: string[] = [];
  const { assets } = scene;
  Object.assign(scene, { assets: { ...assets, clip: (name: ClipName) => (clips.push(name), assets.clip(name)) } });
  enemies.slowFire = slowFire;
  show(enemies, [view({ kind: EnemyKind.NestQueen, burning: true, embers: true })]);
  expect(clips.filter((name) => name.startsWith('ember.'))).toEqual([]);
});
