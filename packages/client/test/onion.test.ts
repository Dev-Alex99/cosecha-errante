import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  Crop,
  ENEMIES,
  EnemyKind,
  SOB,
  Shot,
  TEARS,
  World,
  decodeSnapshot,
  encodeSnapshot,
  layersOf,
  sec,
  type Enemy,
  type Snapshot,
} from '@ce/shared';
import type { Assets, ClipArt, ClipName } from '../src/art/atlas.ts';
import { lengthOf, timelineOf } from '../src/art/timeline.ts';
import { changesBetween } from '../src/changes.ts';
import { WEEPING, tears } from '../src/entities/crops/onion.ts';
import { ENEMY_CARDS, SHOT_CARDS } from '../src/entities/index.ts';
import { Enemies } from '../src/render/enemies.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Shots } from '../src/render/shots.ts';
import { packedClips } from './packed.ts';

const source = new TextureSource({ width: 2048, height: 2048 });
const packed = packedClips(source);
const card = ENEMY_CARDS[EnemyKind.Onion],
  layers = layersOf(ENEMIES[EnemyKind.Onion]);

/** Every clip has one frame, that nothing else has: what is on the screen says which clip it is. */
const clips = new Map<string, ClipArt>();
const clipOf = (name: ClipName): ClipArt => {
  const known = clips.get(name);
  if (known) return known;
  const frame = { texture: new Texture({ source, label: name }), ax: 0.5, ay: 1 };
  const art = { timeline: timelineOf({ ticks: [1], loop: true, impact: null }), layers: { body: [frame] }, height: 9 };
  clips.set(name, art);
  return art;
};
let scene: Scene;
beforeEach(() => {
  const nothing = { add() {}, puff() {}, number() {} };
  const assets = { clip: clipOf, sprite: () => Texture.EMPTY } as Partial<Assets> as Assets;
  scene = { assets, layers: new Layers(), lights: nothing, fx: nothing, time: 0, frame: 0 } as unknown as Scene;
});
const seen = (): (string | undefined)[] => {
  const all = [scene.layers.bodies, scene.layers.emit].flatMap(({ children }) => children as Sprite[]);
  return all.filter((one) => one.visible && one.texture.label).map(({ texture }) => texture.label);
};

const see = (w: World): Snapshot => decodeSnapshot(encodeSnapshot(w));
const frameOf = (b: Snapshot): FrameData => ({ a: b, b, t: 1, me: 0, ghosts: [] }) as unknown as FrameData;
function facing(kind: EnemyKind = EnemyKind.Onion): { w: World; e: Enemy } {
  const w = new World(1);
  w.addPlayer(0);
  w.setSeeds([Crop.Corn, Crop.Chili, Crop.Onion]);
  w.start();
  w.enemies = [];
  Object.assign(w.players.get(0)!.mover, { x: -200, y: 0 });
  return { w, e: w.spawnEnemy(kind, 100, 0, true)! };
}
const cloud = (w: World, life: number = TEARS.lasts): void => {
  w.launch({ kind: Shot.Tears, owner: 0, x: 100, y: 0, vx: 0, vy: 0, life, damage: 0, hits: 1 });
};

describe('la cebolla despierta', () => {
  it('se ve distinta con cada capa que pierde, y tiene una ficha para cada una', () => {
    expect(card.bare).toHaveLength(layers - 1);
    const { w, e } = facing();
    const looks = Array.from({ length: layers }, (_, less) => {
      e.hp = e.maxHp * (1 - less / layers);
      new Enemies(scene).draw(frameOf(see(w)));
      const last = seen().at(-1);
      scene.layers.bodies.removeChildren();
      return last;
    });
    expect(looks[0]).toBe(card.clips.walk.clip);
    expect(new Set(looks).size).toBe(layers);
  });

  it('una capa salta al perderla, una sola por muy fuerte que sea el golpe, y la primera es la de fuera', () => {
    const { w, e } = facing();
    const [husk, peel] = card.peels!;
    const after = (damage: number): unknown[] => {
      const a = see(w);
      w.hurtEnemy(e, damage, 0, 0, 0, 0);
      return changesBetween(a, see(w))
        .map(({ act }) => act)
        .filter((act) => act === husk || act === peel);
    };
    const each = e.maxHp / layers;
    expect(after(each / 2)).toEqual([]);
    expect(after(1000)).toEqual([husk]);
    expect(after(1000)).toEqual([peel]);
    expect(e.hp).toBeCloseTo(each * (layers - 2));
  });

  it('su golpe tiene lo suyo, y su charco lleva los dos colores de peligro', () => {
    const { w } = facing();
    w.launch({ kind: Shot.Sob, owner: 15, x: 100, y: 0, vx: 0, vy: 0, life: 9, damage: SOB.damage, hits: 1 });
    expect(SHOT_CARDS[Shot.Sob].clip.clip).not.toBe(SHOT_CARDS[Shot.Tears].clip.clip);
    expect(card.rings).toEqual({ warn: SOB.radius });
  });
});

describe('el llanto', () => {
  it('hace llorar a quien está dentro, y a nadie más', () => {
    const { w } = facing(EnemyKind.Tick);
    w.spawnEnemy(EnemyKind.Tick, 100 + TEARS.rx + 30, 0, true);
    const enemies = new Enemies(scene);
    enemies.draw(frameOf(see(w)));
    expect(seen()).not.toContain(WEEPING);
    cloud(w);
    enemies.draw(frameOf(see(w)));
    expect(seen().filter((name) => name === WEEPING)).toHaveLength(1);
    w.projectiles = [];
    enemies.draw(frameOf(see(w)));
    expect(seen()).not.toContain(WEEPING);
  });

  it('se deshace al final, y no antes', () => {
    const { w } = facing(EnemyKind.Tick);
    const shown = (life: number): unknown => {
      w.projectiles = [];
      cloud(w, life);
      new Shots(scene).draw(frameOf(see(w)));
      const last = seen().at(-1);
      scene.layers.emit.removeChildren();
      return last;
    };
    const { clip, ticks } = tears.ends!;
    expect(shown(sec(3))).toBe(tears.clip.clip);
    expect(shown(ticks + 1)).toBe(tears.clip.clip);
    expect(shown(ticks)).toBe(clip.clip);
    // It never stands still: what is left of the clip is what is left of the cloud.
    expect(packed.get(clip.clip)!.timeline.blow).toBe(ticks);
  });
});

it('lo que llora la bestia dura lo mismo que su gesto', () => {
  const length = (name: ClipName): number => lengthOf(packed.get(name)!.timeline);
  expect(length('sobs.fall')).toBe(length('beast.eatOnion'));
});
