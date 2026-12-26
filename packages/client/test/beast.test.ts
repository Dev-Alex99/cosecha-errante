import { Container, Texture, type Sprite, type TilingSprite } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import { Phase, World, decodeSnapshot, encodeSnapshot, type Snapshot } from '@ce/shared';
import { BEAST_CLIPS, BEAST_GESTURES, heart } from '../src/entities/beast.ts';
import { Beast } from '../src/render/beast.ts';
import { Layers, type Scene } from '../src/render/layers.ts';

let scene: Scene;
let beast: Beast;
/** What moved the head and the heart in the last frame. */
let moved: string[];
const kept = { clips: { ...BEAST_CLIPS }, gestures: { ...BEAST_GESTURES }, heart: { ...heart.clips } };

beforeEach(() => {
  const nothing = { add() {} };
  const assets = { sprite: () => new Texture(), leg: new Texture(), shell: new Texture() };
  scene = { assets, layers: new Layers(), lights: nothing, fx: nothing, time: 0, frame: 0 } as unknown as Scene;
  const ground = Object.assign(new Container(), { tilePosition: { x: 0, set() {} } }) as unknown as TilingSprite;
  beast = new Beast(scene, ground);
  const named = (name: string, how: object) => ({ ...how, motion: () => void moved.push(name) });
  for (const [mood, clip] of Object.entries(kept.clips)) Object.assign(BEAST_CLIPS, { [mood]: named(mood, clip) });
  for (const [name, how] of Object.entries(kept.gestures)) Object.assign(BEAST_GESTURES, { [name]: named(name, how) });
  for (const [name, clip] of Object.entries(kept.heart)) Object.assign(heart.clips, { [name]: named(name, clip) });
  return () => {
    Object.assign(BEAST_CLIPS, kept.clips);
    Object.assign(BEAST_GESTURES, kept.gestures);
    Object.assign(heart.clips, kept.heart);
  };
});

const see = (change: object = {}): Snapshot => {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  Object.assign(w, change);
  return decodeSnapshot(encodeSnapshot(w));
};
function draw(s: Snapshot | null, seconds = 0.1): string[] {
  scene.time += seconds;
  moved = [];
  beast.draw(seconds, s && { a: s, b: s, t: 1 }, 0, 100, 100);
  return moved;
}

it('la cabeza y el corazón dicen cómo está', () => {
  expect(draw(null)).toEqual(['walk', 'beat']);
  expect(draw(see({ food: 5 }))).toEqual(['hungry', 'beat']);
  expect(draw(see({ beastHp: 20, food: 0 }))).toEqual(['stop', 'weak']);
  expect(draw(see({ phase: Phase.Lost }))).toEqual(['die', 'beat']);
});

it('come o se queja una vez, sobre lo que esté haciendo, y luego sigue', () => {
  const s = see();
  draw(s);
  beast.react('eat');
  expect(draw(s)).toEqual(['walk', 'eat', 'beat']);
  // Something new cuts it.
  beast.react('pain');
  expect(draw(s)).toEqual(['walk', 'pain', 'beat']);
  expect(draw(s, 2)).toEqual(['walk', 'beat']);
  expect(draw(s)).toEqual(['walk', 'beat']);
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
