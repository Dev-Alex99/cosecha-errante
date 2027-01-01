import { Container, Point, Texture, TextureSource, type TilingSprite } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import { Biome, MOUTH, TICK_RATE, World, decodeSnapshot, encodeSnapshot, type Snapshot } from '@ce/shared';
import { lengthOf } from '../src/art/timeline.ts';
import { BEAST_CLIPS, BEAST_GESTURES } from '../src/entities/beast.ts';
import { Beast } from '../src/render/beast.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Scenery } from '../src/render/scenery.ts';
import { packedClips } from './packed.ts';

const packed = packedClips(new TextureSource({ width: 2048, height: 2048 }));
let scene: Scene;
let beast: Beast;
/** The clips that were asked for in the last frame. */
let asked: string[];
/** Only the first drawings have arrived. */
let late: boolean;
const arrive = (): void => void (late = false);

beforeEach(() => {
  const nothing = { add() {}, puff() {} };
  const assets = {
    sprite: () => (late ? Texture.EMPTY : Texture.WHITE),
    clip: (name: string) => {
      asked.push(name);
      return packed.get(name)!;
    },
    leg: new Texture(),
    shell: new Texture(),
  };
  scene = { assets, layers: new Layers(), lights: nothing, fx: nothing, time: 0, frame: 0 } as unknown as Scene;
  const ground = Object.assign(new Container(), { tilePosition: new Point() }) as unknown as TilingSprite;
  asked = [];
  late = true;
  beast = new Beast(scene, new Scenery(scene, ground));
});

const FRAME = { x: 0, y: 0, width: 100, height: 100 };
const HEADS = new Set([...Object.values(BEAST_CLIPS), ...Object.values(BEAST_GESTURES)].map(({ clip }) => clip));
function draw(s: Snapshot, seconds = 0.1): string[] {
  scene.time += seconds;
  asked = [];
  beast.draw(seconds, { a: s, b: s, t: 1, biome: Biome.Forest } as FrameData, FRAME);
  return asked;
}

/** With somebody at its mouth, or wherever it says. */
const fedBy = (food: number, { x, y }: { x: number; y: number } = MOUTH): Snapshot => {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  Object.assign(w, { food, content: true });
  const s = decodeSnapshot(encodeSnapshot(w));
  Object.assign(s.players[0], { x, y });
  return s;
};
const face = (s: Snapshot, seconds = 0.1): string | undefined =>
  draw(s, seconds).findLast((name) => HEADS.has(name as never));

it('llena y con alguien en la boca, la cierra y mira adelante, hasta que le vuelve a caber algo', () => {
  arrive();
  expect(face(fedBy(98))).toBe('beast.trot');
  expect(face(fedBy(100))).toBe('full-beast.calm');
  // It is always hungry, and its face does not blink.
  expect(face(fedBy(96))).toBe('full-beast.calm');
  expect(face(fedBy(96, { x: 0, y: 0 }))).toBe('beast.trot');
  expect(face(fedBy(94))).toBe('beast.trot');
  expect(face(fedBy(96))).toBe('beast.trot');
  const fallen = fedBy(100);
  fallen.players[0].downed = true;
  expect(face(fallen)).toBe('beast.trot');
  const gone = fedBy(100);
  gone.players[0].absent = true;
  expect(face(gone)).toBe('beast.trot');
});

it('llena, que corra se ve antes', () => {
  arrive();
  const hurries = fedBy(100);
  Object.assign(hurries, { haste: 60 });
  draw(hurries);
  expect(face(hurries, 1)).toBe('beast.run');
});

it('mientras no llega su dibujo, llena sigue como estaba', () => {
  expect(face(fedBy(100))).toBe('beast.trot');
});

/** Somebody gives it more every few ticks for that long: what its head does, without repeating. */
function held(s: Snapshot, ticks: number): (string | undefined)[] {
  const seen: (string | undefined)[] = [];
  for (let gone = 0; gone < ticks; gone += 6) {
    beast.react('refuse');
    const now = face(s, 6 / TICK_RATE);
    if (now !== seen.at(-1)) seen.push(now);
  }
  return seen;
}

it('con la tecla apretada, sacude la cabeza la primera vez y cada cuarta', () => {
  arrive();
  const s = fedBy(100);
  const once = lengthOf(packed.get('full-beast.refuse')!.timeline);
  const [refuse, shun] = ['full-beast.refuse', 'full-beast.shun'];
  // Until it ends, what it is given does not make it start again.
  expect(held(s, once - 6)).toEqual([refuse]);
  const all = held(s, once * 7).filter((name) => name !== 'full-beast.calm');
  expect(all.slice(0, 5)).toEqual([shun, shun, shun, refuse, shun]);
});

it('si pasa un rato, o come algo entre medias, vuelve a sacudirla', () => {
  arrive();
  const s = fedBy(100);
  const next = (wait: number): string | undefined => {
    draw(s, wait);
    beast.react('refuse');
    return face(s);
  };
  expect([next(0), next(2), next(2)]).toEqual(['full-beast.refuse', 'full-beast.shun', 'full-beast.shun']);
  expect(next(5)).toBe('full-beast.refuse');
  draw(s, 2);
  beast.react('eat');
  expect(next(2)).toBe('full-beast.refuse');
});
