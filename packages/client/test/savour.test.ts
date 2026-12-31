import { TextureSource } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import { Crop, Ev, TICK_RATE } from '@ce/shared';
import { frameAt } from '../src/art/timeline.ts';
import { SWALLOWS } from '../src/entities/beast.ts';
import { cardOf } from '../src/entities/events.ts';
import type { Scene } from '../src/render/layers.ts';
import { Savour } from '../src/render/savour.ts';
import { packedClips } from './packed.ts';

// What is seen of the beast when somebody seasons what it eats.

const SWALLOWED = SWALLOWS / TICK_RATE;
let scene: Scene, motes: string[], savour: Savour;
beforeEach(() => {
  motes = [];
  scene = { time: 10, calm: false, fx: { add: (name: string) => void motes.push(name) } } as unknown as Scene;
  savour = new Savour(scene);
});
/** Plays that long, and says how far to a side its head has gone. */
function play(seconds: number, runs = false): number {
  let far = 0;
  for (let i = 0; i < seconds * 60; i++) {
    scene.time += 1 / 60;
    far = Math.max(far, Math.abs(savour.shiver()));
    savour.draw(300, 0, runs);
  }
  return far;
}

it('hasta que no traga no se nota; entonces se estremece y suelta motas del color de lo que ha comido', () => {
  savour.taste(Crop.Chili);
  expect([play(SWALLOWED - 0.05), motes]).toEqual([0, []]);
  expect(play(1)).toBeGreaterThan(1);
  expect(new Set(motes)).toEqual(new Set(['spice.red', 'spice.gold']));
  motes.length = 0;
  savour.taste(Crop.Pumpkin);
  play(1.5);
  expect(new Set(motes)).toEqual(new Set(['spice.gold', 'spice.green']));
});

it('dura unos segundos y, si todavía corre por lo que comió, hasta que deja de correr', () => {
  savour.taste(Crop.Chili);
  play(8, true);
  motes.length = 0;
  play(1, true);
  expect(motes.length).toBeGreaterThan(5);
  play(0.5);
  motes.length = 0;
  expect([play(3), motes]).toEqual([0, []]);
});

it('sin haber probado nada, o con maíz, no hace nada, y con menos movimiento no se estremece', () => {
  expect([play(1), motes]).toEqual([0, []]);
  savour.taste(Crop.Corn);
  expect([play(1), motes]).toEqual([0, []]);
  scene.calm = true;
  savour.taste(Crop.Pumpkin);
  expect(play(1.5)).toBe(0);
  expect(motes.length).toBeGreaterThan(5);
});

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
it('lo que sale de su boca es de su cultivo y empieza cuando la cierra', () => {
  for (const [crop, clip] of [
    [Crop.Chili, 'savour.chili'],
    [Crop.Pumpkin, 'savour.pumpkin'],
  ] as const) {
    const card = cardOf({ type: Ev.Spice, x: 0, y: 0, a: crop, target: 0 });
    expect([card.savours, card.beast]).toEqual([true, 'pleased']);
    expect(typeof card.clip === 'function' && card.clip(crop)).toBe(clip);
    const { timeline } = clips.get(clip)!;
    // The first four are on their way up.
    expect([SWALLOWS - 1, SWALLOWS].map((tick) => frameAt(timeline, tick))).toEqual([3, 4]);
  }
});
