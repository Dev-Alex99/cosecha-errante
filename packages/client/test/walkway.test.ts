import { Sprite, Texture, TextureSource, type Container } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WAY } from '@ce/shared';
import { WALKWAY } from '../src/entities/buildings.ts';
import { createStance } from '../src/render/clips.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { Walkway } from '../src/render/walkway.ts';
import { packedClips } from './packed.ts';

const heard: string[] = [];
vi.mock('../src/sound/audio.ts', () => ({ play: (cue: string) => heard.push(cue) }));
beforeEach(() => void (heard.length = 0));

const DT = 1 / 60;
function lay({ calm = false, here = true } = {}) {
  const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
  const nothing = { timeline: { ends: [0], loop: false, impact: null, length: 0 }, layers: {}, height: 0 };
  const layers = new Layers(),
    lights: number[] = [];
  const assets = {
    here,
    sprite: () => Texture.EMPTY,
    clip: (name: string) => (assets.here ? clips.get(name)! : nothing),
  };
  const scene = {
    assets,
    lights: { add: (x: number) => void lights.push(x) },
    fx: { puff() {} },
    layers,
    calm,
    time: 0,
  };
  const walkway = new Walkway(scene as unknown as Scene, layers.land);
  /** Where each strip that is seen starts, across: those of the boards and those of the roots. */
  const seen = (parent: Container): number[] =>
    parent.children.flatMap((s) =>
      s instanceof Sprite && s.visible ? [s.x - s.anchor.x * s.texture.frame.width] : [],
    );
  return {
    assets,
    layers,
    lights,
    walkway,
    all: (): number[] => [...seen(layers.soil), ...seen(layers.land)],
    over: () => seen(layers.soil),
    under: () => seen(layers.land),
    play(seconds: number, lies = true, lit = 0, anew = false): void {
      for (let left = Math.round(seconds / DT); left > 0; left--) {
        lights.length = 0;
        walkway.draw(DT, lies, lit, createStance(), anew);
      }
    },
  };
}
const { at, boards, edge, seconds, lamps } = WALKWAY;

describe('el camino al pueblo', () => {
  it('crece desde el caparazón hasta la puerta, y las raíces van por delante de las tablas', () => {
    const s = lay();
    s.play(0.5, false);
    expect(s.all()).toEqual([]);
    let far = 0;
    for (let i = 0; i < 6; i++) {
      s.play(seconds / 8);
      const now = Math.max(...s.all());
      expect(now).toBeGreaterThan(far);
      far = now;
    }
    s.play(seconds);
    // From the grass of the shell to beyond the ring of the hill, with no board missing.
    const places = new Set(s.all().map((x) => Math.floor((x - at.x) / boards.wide)));
    expect(Math.min(...s.all())).toBeLessThan(WAY.from.x);
    expect(Math.max(...s.all())).toBeGreaterThan(WAY.to.x - 40);
    expect(places.size).toBe(Math.max(...places) - Math.min(...places) + 1);
    expect(heard.length).toBeGreaterThan(4);
    expect(new Set(heard)).toEqual(new Set([WALKWAY.sound]));
  });

  it('va por encima del borde del caparazón y por debajo de la cabeza', () => {
    const s = lay();
    s.play(seconds * 2);
    expect(Math.max(...s.over())).toBeLessThan(edge);
    expect(Math.min(...s.under())).toBeGreaterThanOrEqual(edge);
  });

  it('cuando la bestia se levanta lo recoge sin ruido, y si se arrepienten vuelve a crecer desde donde iba', () => {
    const s = lay();
    s.play(seconds * 2);
    const whole = s.all().length;
    heard.length = 0;
    s.play(seconds / 2, false);
    const some = s.all().length;
    expect(some).toBeLessThan(whole);
    expect(some).toBeGreaterThan(0);
    expect(heard).toEqual([]);
    s.play(DT);
    expect(s.all().length).toBeGreaterThanOrEqual(some);
    s.play(seconds * 2, false);
    expect(s.all()).toEqual([]);
  });

  it('quien llega después, o ha pedido menos movimiento, lo encuentra puesto y sin ruido de tablas una a una', () => {
    const late = lay();
    late.play(DT, true, 0, true);
    const calm = lay({ calm: true });
    calm.play(DT);
    const slow = lay();
    slow.play(seconds * 2);
    expect([late.all().length, calm.all().length]).toEqual([slow.all().length, slow.all().length]);
  });

  it('sus faroles salen con él y alumbran cuando oscurece', () => {
    const s = lay();
    s.play(DT, true, 1);
    expect(s.lights).toEqual([]);
    s.play(seconds * 2, true, 1);
    expect(s.lights).toEqual(lamps.map(({ x }) => x));
    s.play(DT);
    expect(s.lights).toEqual([]);
    s.play(DT, true, 1);
    s.walkway.hide();
    expect([...s.all(), ...s.layers.bodies.children.filter(({ visible }) => visible)]).toEqual([]);
  });

  it('si sus dibujos tardan, aparece entero cuando llegan', () => {
    const s = lay({ here: false });
    s.play(seconds * 2);
    expect(s.all()).toEqual([]);
    s.assets.here = true;
    s.play(DT);
    expect(s.all().length).toBeGreaterThan(boards.count);
  });
});
