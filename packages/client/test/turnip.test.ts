import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  Crop,
  DECOY,
  ENEMIES,
  EnemyKind,
  QUEEN,
  Shot,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type Projectile,
  type Snapshot,
} from '@ce/shared';
import type { Assets, ClipArt, ClipName } from '../src/art/atlas.ts';
import { timelineOf } from '../src/art/timeline.ts';
import { changesBetween, type Change } from '../src/changes.ts';
import { decoy } from '../src/entities/crops/decoy.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { bossTip } from '../src/facing.ts';
import { createStance } from '../src/render/clips.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Shots } from '../src/render/shots.ts';
import { Thorns } from '../src/render/thorns.ts';
import { PACKED } from './packed.ts';
import './all-cards.ts';

const source = new TextureSource({ width: 2048, height: 2048 });
/** Every clip has one frame, that nothing else has: what is on the screen says which clip it is. */
const clipOf = (name: ClipName): ClipArt => {
  const frame = { texture: new Texture({ source, label: name }), ax: 0.5, ay: 1 };
  const loop = !['spiky-heart.grows', 'spiky-heart.falls'].includes(name),
    timeline = timelineOf({ ticks: [6], loop, impact: null });
  return { timeline, layers: { body: [frame] }, height: 9 };
};
let scene: Scene;
beforeEach(() => {
  const assets = { clip: clipOf, sprite: () => Texture.EMPTY } as Partial<Assets> as Assets;
  scene = { assets, layers: new Layers(), lights: { add() {} }, time: 0, frame: 0 } as unknown as Scene;
});
const seen = (): (string | undefined)[] =>
  (scene.layers.bodies.children as Sprite[]).filter((one) => one.visible).map(({ texture }) => texture.label);

const see = (w: World): Snapshot => decodeSnapshot(encodeSnapshot(w));
function planted(): { w: World; lure: Projectile } {
  const w = new World(1);
  w.addPlayer(0);
  w.setSeeds([Crop.Corn, Crop.Chili, Crop.Turnip]);
  w.start();
  w.enemies = [];
  w.launch({ kind: Shot.Decoy, owner: 0, x: 90, y: 40, vx: 0, vy: 0, life: DECOY.lasts, damage: 0, hits: 1 });
  return { w, lure: w.projectiles.at(-1)! };
}

describe('el señuelo', () => {
  it('está de pie entre los cuerpos, y se ve cuánto le queda', () => {
    const { w, lure } = planted();
    const shots = new Shots(scene);
    const { lasts, swells } = DECOY;
    const looks = [lasts, lasts * 0.7, lasts * 0.45, swells + 1, swells, 1].map((left) => {
      lure.life = Math.round(left);
      const b = see(w);
      shots.draw({ a: b, b, t: 1, me: 0, ghosts: [] } as unknown as FrameData);
      return seen();
    });
    expect(looks).toEqual(['whole', 'bitten', 'gnawed', 'rind', 'swells', 'swells'].map((name) => [`decoy.${name}`]));
    expect(scene.layers.crowd.all.find(({ sprite }) => sprite.visible)!.depth).toBe(40 + decoy.stands!.over);
    w.projectiles = [];
    const b = see(w);
    shots.draw({ a: b, b, t: 1, me: 0, ghosts: [] } as unknown as FrameData);
    expect(seen()).toEqual([]);
  });

  it('sigue ahí hasta el momento en que revienta', () => {
    const { w, lure } = planted();
    const shots = new Shots(scene);
    lure.life = 1;
    const before = see(w);
    w.step();
    const after = see(w);
    const looks = [0, 0.9, 1].map((t) => {
      shots.draw({ a: before, b: after, t, me: 0, ghosts: [] } as unknown as FrameData);
      return seen();
    });
    expect(looks).toEqual([['decoy.swells'], ['decoy.swells'], []]);
  });

  it('no lo tapan los que lo muerden, tampoco desde delante', () => {
    for (const kind of [EnemyKind.Tick, EnemyKind.Locust] as const)
      expect(decoy.stands!.over, `${kind}`).toBeGreaterThan(DECOY.radius + ENEMIES[kind].radius);
  });

  it('se ve y se oye al clavarse, a cada mordisco y al acabarse, y no mientras solo pasa el tiempo', () => {
    const { w, lure } = planted();
    const of = (all: Change[]): unknown[] => all.filter(({ a }) => a === Shot.Decoy).map(({ act }) => act);
    const shot = w.projectiles;
    w.projectiles = [];
    const before = see(w);
    w.projectiles = shot;
    const there = see(w);
    expect(of(changesBetween(before, there))).toEqual([decoy.stands!.sticks]);
    w.step();
    const later = see(w);
    expect(of(changesBetween(there, later))).toEqual([]);
    w.step();
    lure.life -= DECOY.bite;
    const bitten = see(w);
    expect(of(changesBetween(later, bitten))).toEqual([decoy.stands!.bitten]);
    // Somebody swallowed it, with a lot of it left.
    w.projectiles = [];
    w.step();
    expect(of(changesBetween(bitten, see(w)))).toEqual([decoy.spent]);
  });

  it('se hincha justo antes de reventar, y solo revienta si se le acaba el tiempo', () => {
    const { w, lure } = planted();
    const { swells, bursts } = decoy.stands!;
    lure.life = DECOY.swells + 1;
    const told = Array.from({ length: DECOY.swells + 1 }, () => {
      const before = see(w);
      w.step();
      return changesBetween(before, see(w)).flatMap(({ a, act }) => (a === Shot.Decoy ? [act] : []));
    });
    expect(told).toEqual([[swells], ...Array.from({ length: DECOY.swells - 1 }, () => []), [bursts]]);
    // It is as big as it can be when it bursts.
    expect(decoy.ends).toMatchObject({ clip: { pace: 'toBlow' }, ticks: DECOY.swells });
    expect(timelineOf(PACKED.turnip.clips['decoy.swells']).blow).toBe(DECOY.swells);
  });
});

it('a quien ve a la Reina comerse un señuelo no se le dice que se cura', () => {
  const { w, lure } = planted();
  const queen = w.spawnEnemy(EnemyKind.NestQueen, lure.x, lure.y - QUEEN.behind)!;
  queen.state = 'eat';
  expect(bossTip(see(w))).toBeNull();
  // Another one, far from her mouth: what she eats is a plant.
  lure.x += 40;
  expect(bossTip(see(w))).toMatch(/la cura/);
});

describe('las espinas del corazón', () => {
  it('salen, se quedan, avisan de que se acaban y caen', () => {
    const thorns = new Thorns(scene),
      stance = createStance();
    const looks: (string | undefined)[][] = [];
    const at = (seconds: number, left: number): void => {
      scene.time = seconds;
      thorns.draw(left, stance);
      looks.push(seen());
    };
    at(0, 0);
    at(0.1, sec(8));
    at(0.2, sec(8));
    at(0.5, sec(7.5));
    at(6.5, sec(1.5));
    // Another turnip.
    at(7, sec(8));
    at(15, 0);
    at(15.1, 0);
    at(15.5, 0);
    expect(looks.flatMap((all) => all[0] ?? '-')).toEqual(
      ['-', 'grows', 'grows', 'stays', 'thin', 'stays', 'falls', 'falls', '-'].map((name) =>
        name === '-' ? name : `spiky-heart.${name}`,
      ),
    );
  });

  it('se mueven mientras duran, y no esperan a acabar la vuelta para avisar', () => {
    const frame = (label: string) => ({ texture: new Texture({ source, label }), ax: 0.5, ay: 1 });
    const clip = (name: ClipName): ClipArt => ({
      timeline: timelineOf({ ticks: [30, 30], loop: name !== 'spiky-heart.grows', impact: null }),
      layers: { body: [frame(`${name} 1`), frame(`${name} 2`)] },
      height: 9,
    });
    scene.assets = { clip, sprite: () => Texture.EMPTY } as Partial<Assets> as Assets;
    const thorns = new Thorns(scene),
      stance = createStance();
    const at = (seconds: number, left: number): string | undefined => {
      scene.time = seconds;
      thorns.draw(left, stance);
      return seen()[0];
    };
    expect([at(1, sec(8)), at(2.5, sec(6.5)), at(3.1, sec(6)), at(4.2, sec(4.9)), at(4.5, sec(1))]).toEqual(
      ['grows 1', 'grows 2', 'stays 1', 'stays 2', 'thin 1'].map((name) => `spiky-heart.${name}`),
    );
  });
});

it('el nabo despierto sale en el fotograma del golpe, y bajo tierra solo se ven sus hojas', () => {
  const { clips, rings, threatens } = ENEMY_CARDS[EnemyKind.Turnip];
  expect(clips.rise).toMatchObject({ clip: clips.snap.clip, pace: 'toBlow' });
  expect(clips.snap.pace).toBe('fromBlow');
  expect(Object.keys(rings!)).toEqual(Object.keys(threatens));
  const { clips: drawn } = PACKED.turnip;
  expect(drawn['awakened-turnip.leap'].impact).toBe(4);
  // Its eyes and the edge of its skin shine: with neither, whoever looks knows that it cannot be hit.
  expect(drawn['awakened-turnip.under'].layers.glow).toBeUndefined();
  expect(drawn['awakened-turnip.walk'].layers.glow).toBeDefined();
});
