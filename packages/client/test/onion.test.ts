import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Crop,
  ENEMIES,
  EnemyKind,
  SLAM_RADIUS,
  SOB,
  Shot,
  TEARS,
  Weeps,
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
import { FLOODED, WEEPING, Weeping, shrugs } from '../src/render/weeping.ts';
import { ENEMY_CARDS, SHOT_CARDS } from '../src/entities/index.ts';
import type { Actor } from '../src/render/actors.ts';
import { Enemies } from '../src/render/enemies.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Shots } from '../src/render/shots.ts';
import './all-cards.ts';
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
  const all = [scene.layers.bodies, scene.layers.mist, scene.layers.emit].flatMap(
    ({ children }) => children as Sprite[],
  );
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
/** With the part of the code of the onion already there. */
function crowd(): Enemies {
  const enemies = new Enemies(scene);
  enemies.weeping = new Weeping(scene);
  return enemies;
}
describe('la cebolla despierta', () => {
  it('se ve distinta con cada capa que pierde, y tiene una ficha para cada una', () => {
    expect(card.bare).toHaveLength(layers - 1);
    const { w, e } = facing();
    const looks = Array.from({ length: layers }, (_, less) => {
      e.hp = e.maxHp * (1 - less / layers);
      crowd().draw(frameOf(see(w)));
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
      return new Weeping(scene)
        .between(a, see(w), crowd())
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

describe.each([
  ['el llanto', Shot.Tears],
  ['el que riega', Shot.WaterTears],
] as const)('%s', (_, water) => {
  const tears = SHOT_CARDS[water];
  const cloud = (w: World, life: number = TEARS.lasts): void => {
    w.launch({ kind: water, owner: 0, x: 100, y: 0, vx: 0, vy: 0, life, damage: 0, hits: 1 });
  };

  it('salta de quien recibe un golpe mientras llora, que le hace más', () => {
    const { w } = facing(EnemyKind.Tick);
    const puffs = vi.fn<() => void>();
    Object.assign(scene.fx, { puff: puffs });
    const enemies = crowd();
    const strike = (): void => {
      enemies.draw(frameOf(see(w)));
      enemies.struck(EnemyKind.Tick, 100, 0);
    };
    strike();
    expect(puffs).not.toHaveBeenCalled();
    cloud(w);
    strike();
    expect(puffs).toHaveBeenCalledOnce();
  });

  it('se oye y da luz', () => {
    expect(tears.sound).toBe('onionCry');
    expect(tears.light?.radius).toBeGreaterThan(TEARS.ry);
  });

  it('hace llorar a quien está dentro, y a nadie más', () => {
    const { w } = facing(EnemyKind.Tick);
    w.spawnEnemy(EnemyKind.Tick, 100 + TEARS.rx + 30, 0, true);
    const enemies = crowd();
    enemies.draw(frameOf(see(w)));
    expect(seen()).not.toContain(WEEPING);
    cloud(w);
    enemies.draw(frameOf(see(w)));
    expect(seen().filter((name) => name === WEEPING)).toHaveLength(1);
    w.projectiles = [];
    enemies.draw(frameOf(see(w)));
    expect(seen()).not.toContain(WEEPING);
  });

  it('cae de los ojos de quien llora, vaya donde vaya, y se va con él', () => {
    const { w, e } = facing(EnemyKind.Tick);
    const enemies = crowd();
    const eyes = (): Sprite | undefined =>
      (scene.layers.bodies.children as Sprite[]).find(({ visible, texture }) => visible && texture.label === WEEPING);
    // Also at one side of the middle of the cloud and above it.
    for (const [x, y] of [
      [100, 0],
      [110, -20],
    ]) {
      Object.assign(e, { x, y });
      w.projectiles = [];
      cloud(w);
      enemies.draw(frameOf(see(w)));
      expect(eyes()!.x).toBeCloseTo(x, 0);
      expect(Math.abs(eyes()!.y - y)).toBeLessThan(TEARS.ry);
    }
    // Too far above, although it is as far to the side as before.
    e.y = -TEARS.ry - 30;
    enemies.draw(frameOf(see(w)));
    expect(eyes()).toBeUndefined();
    Object.assign(e, { x: 100, y: 0 });
    enemies.draw(frameOf(see(w)));
    w.enemies = [];
    scene.frame++;
    enemies.draw(frameOf(see(w)));
    expect(scene.layers.bodies.children).toHaveLength(0);
  });

  it('no moja a un nido, que no tiene ojos', () => {
    const { w } = facing(EnemyKind.Nest);
    cloud(w);
    crowd().draw(frameOf(see(w)));
    expect(seen()).not.toContain(WEEPING);
  });

  it('no es el charco de una cebolla despierta', () => {
    const { w } = facing(EnemyKind.Tick);
    w.launch({ kind: Shot.Sob, owner: 15, x: 100, y: 0, vx: 0, vy: 0, life: 60, damage: 5, hits: 1 });
    crowd().draw(frameOf(see(w)));
    expect(seen()).not.toContain(WEEPING);
  });

  it('hace arrastrar los pies, también a un jefe mientras le quedan lágrimas', () => {
    const weeping = new Weeping(scene);
    const pace = (weeps: Weeps): number => {
      const actor = { weeps, lag: 0, pacedAt: scene.time } as Actor;
      scene.time += 1;
      return 1 - weeping.lagOf(actor);
    };
    const paces = [Weeps.No, Weeps.Less, Weeps.Yes, Weeps.Dry].map(pace);
    [1, TEARS.pace, TEARS.pace, 1].forEach((as, i) => expect(paces[i]).toBeCloseTo(as));
  });

  it('no hace saltar el paso al empezar a llorar ni al acabar', () => {
    const weeping = new Weeping(scene);
    // Far from the start, where what has gone by times a pace would be somewhere else.
    scene.time = 500;
    const actor = { weeps: Weeps.No, lag: 0, pacedAt: 500 } as Actor;
    let last = scene.time - weeping.lagOf(actor);
    for (const weeps of [Weeps.No, Weeps.Yes, Weeps.Yes, Weeps.No, Weeps.Yes, Weeps.Dry]) {
      actor.weeps = weeps;
      scene.time += 0.02;
      const now = scene.time - weeping.lagOf(actor);
      expect(now - last).toBeGreaterThan(0);
      expect(now - last).toBeLessThan(0.021);
      last = now;
    }
  });

  it('pasa también por delante de quien está dentro', () => {
    const { w } = facing(EnemyKind.Tick);
    cloud(w);
    new Shots(scene).draw(frameOf(see(w)));
    const over = scene.layers.shots.children as Sprite[];
    expect(over.filter(({ visible }) => visible).map(({ texture }) => texture.label)).toEqual([tears.front!.clip.clip]);
    expect(over[0].alpha).toBe(tears.sheer);
    const [pool] = (scene.layers.mist.children as Sprite[]).filter(({ visible }) => visible);
    expect(pool.alpha).toBe(tears.sheer);
  });

  describe('no tapa lo que avisa en el suelo', () => {
    const veil = (w: World): number => {
      new Shots(scene).draw(frameOf(see(w)));
      return (scene.layers.shots.children as Sprite[]).findLast(({ visible }) => visible)!.alpha;
    };
    const { sheer, yields } = tears;

    it.each([Shot.Swell, Shot.Lava, Shot.Frost, Shot.Sob])('la mancha %i va encima, llegue antes o después', (kind) => {
      const { w } = facing(EnemyKind.Tick);
      const stain = (x: number): void =>
        w.launch({ kind, owner: 15, x, y: 0, vx: 0, vy: 0, life: 60, damage: 0, hits: 1 });
      cloud(w);
      stain(100 + TEARS.rx * 2 + 1);
      expect(veil(w)).toBe(sheer);
      stain(110);
      expect(veil(w)).toBe(yields!.front);
      const { mist, emit, world } = scene.layers;
      expect((mist.children as Sprite[]).at(-1)!.alpha).toBe(yields!.body);
      expect(world.getChildIndex(mist)).toBeLessThan(world.getChildIndex(emit));
      const clips = (all: typeof mist): string[] => (all.children as Sprite[]).map(({ texture }) => texture.label!);
      expect(clips(mist)).toEqual([tears.clip.clip, tears.clip.clip]);
      expect(clips(emit)).toContain(SHOT_CARDS[kind].clip.clip);
    });

    it('ni el sitio de un golpe, mientras avisa', () => {
      const { w, e } = facing(EnemyKind.Pumpkin);
      cloud(w);
      expect(veil(w)).toBe(sheer);
      e.state = 'raise';
      expect(veil(w)).toBe(yields!.front);
      e.x += TEARS.rx + SLAM_RADIUS + 5;
      expect(veil(w)).toBe(sheer);
    });
  });

  describe('en un jefe', () => {
    const boss = (): { w: World; e: Enemy; look: () => (string | undefined)[] } => {
      const { w, e } = facing(EnemyKind.EmberColossus);
      const enemies = crowd();
      const look = (): (string | undefined)[] => {
        enemies.draw(frameOf(see(w)));
        return seen().filter((name) => name?.startsWith('tears.'));
      };
      return { w, e, look };
    };

    it('cae cada vez menos, y nada cuando ya no le queda', () => {
      const { e, look } = boss();
      expect(look()).toEqual([]);
      e.crying = 2;
      expect(look()).toEqual([FLOODED]);
      e.wept = TEARS.tires - 1;
      expect(look()).toEqual([WEEPING]);
      e.wept = TEARS.tires + 5;
      expect(look()).toEqual([]);
    });

    it('también la mueve de un lado a otro, y luego la deja donde estaba', () => {
      const { w, e } = boss();
      const enemies = crowd();
      const place = (seconds: number): number => {
        scene.time += seconds;
        enemies.draw(frameOf(see(w)));
        return (scene.layers.bodies.children as Sprite[]).find(({ visible }) => visible)!.x;
      };
      e.crying = 2;
      const still = place(0);
      e.crying = 0;
      e.wept = TEARS.tires + 9;
      place(0);
      expect(place(0.04)).not.toBe(still);
      expect(place(1)).toBe(still);
    });

    it('sacude la cabeza una vez, al acabársele', () => {
      const { w, e } = boss();
      const shakes = (wept: number): boolean => {
        const a = see(w);
        e.wept = wept;
        return new Weeping(scene).between(a, see(w), crowd()).some(({ act }) => act === shrugs);
      };
      expect([TEARS.tires, TEARS.tires + 9, TEARS.tires + 8, 0].map(shakes)).toEqual([false, true, false, false]);
    });
  });

  it('se deshace al final, y no antes', () => {
    const { w } = facing(EnemyKind.Tick);
    const shown = (life: number): unknown => {
      w.projectiles = [];
      cloud(w, life);
      new Shots(scene).draw(frameOf(see(w)));
      const last = seen().at(-1);
      scene.layers.mist.removeChildren();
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
  expect(length('sobs.fall')).toBe(length('crying-beast.eats'));
});
