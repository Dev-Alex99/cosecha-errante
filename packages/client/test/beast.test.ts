import { Container, Texture, TextureSource, type Sprite, type TilingSprite } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import {
  ARENA_RX,
  Ev,
  MOUTH,
  Phase,
  TICK_RATE,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type Snapshot,
} from '@ce/shared';
import { clipsOf } from '../src/art/atlas.ts';
import { frameAt, lengthOf } from '../src/art/timeline.ts';
import { cardOf } from '../src/entities/events.ts';
import { Beast } from '../src/render/beast.ts';
import { BEAT, heartbeat } from '../src/render/clips.ts';
import type { Fx } from '../src/render/fx.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { stepsAt } from '../src/render/moment.ts';

const source = new TextureSource({ width: 2048, height: 2048 });
const packed = clipsOf(source);
let scene: Scene;
let beast: Beast;
/** The clips that were asked for in the last frame. */
let asked: string[];

beforeEach(() => {
  const nothing = { add() {} };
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
  const ground = Object.assign(new Container(), { tilePosition: { x: 0, set() {} } }) as unknown as TilingSprite;
  asked = [];
  beast = new Beast(scene, ground);
});

const see = (change: object = {}): Snapshot => {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  Object.assign(w, change);
  return decodeSnapshot(encodeSnapshot(w));
};
/** What its head and its heart look like. */
function draw(s: Snapshot | null, seconds = 0.1): string[] {
  scene.time += seconds;
  asked = [];
  beast.draw(seconds, s && { a: s, b: s, t: 1 }, 0, 100, 100);
  return [...new Set(asked)];
}
/** Which frame of that clip its head shows. */
function frameOf(clip: string): number {
  const shown = new Set((scene.layers.land.children as Sprite[]).filter((s) => s.visible).map((s) => s.anchor.y));
  return packed.get(clip)!.layers.body!.findIndex((frame) => shown.has(frame!.ay));
}

it('la cabeza y el corazón dicen cómo está', () => {
  expect(draw(null)).toEqual(['beast.walk', 'heart.beat']);
  expect(draw(see({ food: 5 }))).toEqual(['beast.hungry', 'heart.beat']);
  expect(draw(see({ beastHp: 20, food: 0 }))).toEqual(['beast.stop', 'heart.weak']);
  expect(draw(see({ phase: Phase.Lost }))).toEqual(['beast.die', 'heart.beat']);
});

it('mientras come o se queja, eso es lo que hace su cabeza', () => {
  const s = see();
  for (const reaction of ['eat', 'pain', 'go'] as const) {
    draw(s, 5);
    beast.react(reaction);
    // Halfway through a tick: no clip changes its frame there.
    draw(s, 0.25);
    const { layers, timeline } = packed.get(`beast.${reaction}`)!;
    const now = frameAt(timeline, 0.25 * TICK_RATE);
    // The head is always the same picture: the jaw and the eye are what changes.
    const expected = [layers.legs, layers.body, layers.glow].flatMap((frames) => frames?.[now]?.texture ?? []);
    const shown = (scene.layers.land.children as Sprite[]).filter((one) => one.visible).map((one) => one.texture);
    expect(expected.length).toBeGreaterThan(1);
    expect(shown).toEqual(expect.arrayContaining(expected));
  }
});

it('come o se queja una vez, y luego sigue con lo que hacía', () => {
  const s = see();
  draw(s);
  beast.react('eat');
  expect(draw(s)).toEqual(['beast.eat', 'heart.beat']);
  // Something new cuts it.
  beast.react('pain');
  expect(draw(s)).toEqual(['beast.pain', 'heart.beat']);
  expect(draw(s, 2)).toContain('beast.walk');
  expect(draw(s)).toEqual(['beast.walk', 'heart.beat']);
});

it('su cabeza va con sus pasos: si no anda, no se mueve', () => {
  const s = see();
  const at = (progress: number): number => {
    draw({ ...s, progress });
    return frameOf('beast.walk');
  };
  /** Of the journey, one step. */
  const step = 1 / stepsAt({ a: { ...s, progress: 1 }, b: { ...s, progress: 1 }, t: 1 });
  expect(at(0)).toBe(at(0));
  expect(at(step * 0.6)).not.toBe(at(0));
  expect(at(step * 2.01)).toBe(at(step * 0.01));
});

it('al morir, su cabeza baja una vez y se queda abajo', () => {
  const lost = see({ phase: Phase.Lost });
  draw(see());
  draw(lost);
  const first = frameOf('beast.die');
  draw(lost, 5);
  const last = frameOf('beast.die');
  draw(lost, 5);
  expect([first, frameOf('beast.die')]).toEqual([0, last]);
  const { layers, timeline } = packed.get('beast.die')!;
  expect(last).toBeGreaterThanOrEqual(layers.body!.length - 3);
  expect(timeline.loop).toBe(false);
});

it('la luz del corazón crece cuando late', () => {
  const { timeline } = packed.get('heart.beat')!;
  expect(lengthOf(timeline)).toBe(BEAT);
  const lights = Array.from({ length: BEAT }, (_, tick) => heartbeat(tick / TICK_RATE));
  const brightest = lights.indexOf(Math.max(...lights));
  expect(frameAt(timeline, brightest)).toBe(2);
});

it('lo que se le da llega a su boca cuando la cierra', () => {
  const sent: { vx: number; life: number }[] = [];
  const fx = {
    add: (_: string, x: number, _y: number, how: { vx: number; life: number }) =>
      sent.push({ ...how, vx: x + how.vx * how.life }),
  };
  const feed = cardOf({ type: Ev.Feed, x: MOUTH.x, y: 0, a: 0, target: 0 });
  feed.show!(fx as unknown as Fx, 0, 0, 0);
  const [{ vx: lands, life }] = sent;
  // Its jaw shuts in the third frame.
  expect(life * TICK_RATE).toBeCloseTo(packed.get('beast.eat')!.timeline.ends[1], 0);
  expect(lands).toBeGreaterThan(ARENA_RX + 90);
  expect(lands).toBeLessThan(ARENA_RX + 130);
});

it('cambia cuando la pantalla llega, no antes', () => {
  const [a, b] = [see(), { ...see({ food: 0 }), tick: 2 }];
  const at = (t: number): string[] => {
    asked = [];
    beast.draw(0.1, { a, b, t }, 0, 100, 100);
    return [...new Set(asked)];
  };
  expect([at(0.5), at(1)]).toEqual([
    ['beast.walk', 'heart.beat'],
    ['beast.stop', 'heart.beat'],
  ]);
});

it('las patas se mueven con lo que anda, y paradas no', () => {
  const { leg: texture } = scene.assets;
  const leg = scene.layers.land.children.find((s) => (s as Sprite).texture === texture)!;
  const place = (s: Snapshot | null): number => {
    draw(s);
    return leg.x;
  };
  const still = see({ food: 0 });
  expect(place(still)).toBe(place(still));
  expect(place({ ...still, progress: 0.1 })).not.toBe(place(still));
  expect(place(null)).not.toBe(place(null));
});
