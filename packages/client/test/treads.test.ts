import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMBER, ENEMIES, EnemyKind, TICK_RATE, type EnemyView } from '@ce/shared';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import type { Actor } from '../src/render/actors.ts';
import { Bosses } from '../src/render/boss.ts';
import { createStance } from '../src/render/clips.ts';
import type { Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import './all-cards.ts';

const heard: unknown[] = [];
vi.mock('../src/sound/audio.ts', () => ({ play: (cue: unknown) => void heard.push(cue) }));
beforeEach(() => void (heard.length = 0));

const KIND = EnemyKind.EmberColossus,
  HUNGRY = EnemyKind.WhiteHunger;
/** Alone on the field, doing one thing after another. */
function alone(calm = false, KIND: EnemyKind = EnemyKind.EmberColossus) {
  const nothing = { tint: 0, visible: false, position: { set() {} }, scale: { set() {} }, anchor: { set() {} } };
  const light = { add: vi.fn<(...all: unknown[]) => void>() };
  const fx = { puff() {}, jolt() {}, add() {} };
  const scene = { time: 0.01, calm, fx, lights: light, assets: { clip: (name: string) => name } } as unknown as Scene;
  const bosses = new Bosses(scene);
  const lying = { add: vi.fn<(...all: unknown[]) => void>() };
  bosses.lying = lying;
  const strain = vi.fn<(aside: number, taller: number, tint: number) => void>();
  const actor = { id: 1, x: 0, y: 0, moving: true, figure: { height: 100, strain }, bar: nothing, frame: nothing };
  /** What its body does in each tick of that state. */
  const does = (state: string, ticks: number) => {
    strain.mockClear();
    for (let age = 0; age < ticks; age++) {
      scene.time += 1 / TICK_RATE;
      const it = { kind: KIND, hp: 1 } as EnemyView;
      const left = Math.max(0, ((ENEMIES[KIND].states as Record<string, { ticks?: number }>)[state].ticks ?? 0) - age);
      const stance = { ...createStance(), age, left };
      bosses.draw({ b: { players: [] } } as unknown as FrameData, actor as unknown as Actor, it, state, 0, 0, stance);
    }
    return strain.mock.calls.map(([aside, taller, tint]) => ({ aside, taller, tint }));
  };
  return { does, light, lying };
}

it('el Rescoldo pisa igual de fuerte en sus tres fases, y no mientras avisa', () => {
  const { every, sound } = ENEMY_CARDS[KIND].treads![0];
  const { does } = alone();
  const steps = (state: string): number => {
    heard.length = 0;
    does(state, every * 4);
    return heard.filter((cue) => cue === sound).length;
  };
  expect(['walk', 'flow', 'burn', 'raise'].map(steps)).toEqual([4, 4, 4, 0]);
});

describe('el Rescoldo no está nunca quieto', () => {
  /** How many times its light goes from one side of the middle to the other. */
  const beats = (all: { tint: number }[]): number => {
    const bright = all.map(({ tint }) => (tint & 255) > 183);
    return bright.filter((one, i) => i > 0 && one !== bright[i - 1]).length;
  };

  it('en reposo respira, y su luz late', () => {
    const all = alone().does('burn', 120);
    expect(new Set(all.map(({ taller }) => taller)).size).toBeGreaterThan(2);
    expect(all.every(({ aside, taller }) => aside === 0 && Math.abs(taller) <= 2)).toBe(true);
    expect(beats(all)).toBeGreaterThanOrEqual(4);
  });

  it('antes de un golpe tiembla, se encoge y late cada vez más deprisa, hasta que cae', () => {
    const { does, light } = alone();
    const all = does('heave', ENEMIES[KIND].states.heave.ticks!);
    const half = all.length / 2;
    const most = (part: typeof all) => Math.max(...part.map(({ aside }) => Math.abs(aside)));
    expect(most(all.slice(0, half / 2))).toBe(0);
    expect(new Set(all.slice(-8).map(({ aside }) => aside))).toEqual(new Set([1, -1]));
    expect(all.at(-1)!.taller).toBeLessThan(-4);
    expect(all.map(({ taller }) => taller)).toEqual(all.map(({ taller }) => taller).toSorted((a, b) => b - a));
    expect(beats(all.slice(half))).toBeGreaterThan(beats(all.slice(0, half)));
    // What it gathers is seen on the ground too.
    const parts = light.add.mock.calls.map((call) => call[4] as number);
    expect(parts.at(-1)).toBeGreaterThan(parts[0]);
  });

  it('al dar se hunde y rebota, también entre los tres golpes seguidos', () => {
    for (const state of ['slam', 'second', 'third', 'spent']) {
      const all = alone().does(state, 9);
      expect(all[0].taller).toBeLessThan(-6);
      expect(Math.max(...all.map(({ taller }) => taller))).toBeGreaterThan(2);
    }
    expect(alone().does('heave', 1)[0].taller).toBeCloseTo(0);
  });

  it('se le desprenden brasas, y muchas más cuando hace fuerza', () => {
    const sheds = vi.spyOn(ENEMY_CARDS[KIND].vigour!, 'sheds').mockReturnValue();
    const random = vi.spyOn(Math, 'random');
    const lets = (state: string, luck: number): number => {
      sheds.mockClear();
      random.mockReturnValue(luck);
      alone().does(state, 10);
      return sheds.mock.calls.length;
    };
    // The first tick only starts to count.
    expect([lets('walk', 0.05), lets('walk', 0.3), lets('open', 0.3), lets('open', 0.9)]).toEqual([9, 0, 9, 0]);
    vi.restoreAllMocks();
  });

  it('quien ha pedido menos movimiento no lo ve temblar', () => {
    const { aside } = alone(true).does('heave', 29).at(-1)!;
    expect(aside).toBe(0);
  });
});

it('cada golpe del Rescoldo enseña en el suelo dónde va a caer, y suena por encima de todo para quien está dentro', () => {
  const { rings, threatens, alarms, clips } = ENEMY_CARDS[KIND];
  const { slam, chain } = EMBER;
  expect(rings).toEqual({
    raise: slam,
    heave: slam,
    first: chain[0],
    second: [chain[0], chain[1]],
    third: [chain[1], chain[2]],
  });
  expect(threatens).toEqual({ raise: slam, heave: slam, first: chain[0], second: chain[1], third: chain[2] });
  // The rest of what warns is for the heart, or calls the lava, which says by itself where it comes up.
  const warns = Object.keys(clips).filter((state) => clips[state].pace === 'toBlow' && !rings![state]);
  expect(warns).toEqual([...Object.keys(alarms!).slice(0, 1), 'stoke', ...Object.keys(alarms!).slice(1)]);
});

describe('el Hambre Blanca', () => {
  it('deja escarcha en el suelo donde pisa, y el Rescoldo no', () => {
    const { every, leaves } = ENEMY_CARDS[HUNGRY].treads![0];
    const prints = (kind: EnemyKind, state: string): unknown[] => {
      const { does, lying } = alone(false, kind);
      does(state, every * 4);
      return lying.add.mock.calls.map((call) => call.slice(0, 3));
    };
    // Under its hooves, and not where it is looked at.
    const print = [leaves, 0, ENEMY_CARDS[HUNGRY].feet ?? 0];
    for (const state of ['walk', 'starve']) expect(prints(HUNGRY, state)).toEqual([print, print, print, print]);
    expect(prints(HUNGRY, 'stalk')).toEqual([]);
    expect(prints(KIND, 'walk')).toEqual([]);
  });

  it('se atenúa entero, y al Rescoldo le queda el rojo', () => {
    const reds = (kind: EnemyKind): number[] =>
      alone(false, kind)
        .does('walk', 60)
        .map(({ tint }) => tint >> 16);
    expect(new Set(reds(KIND))).toEqual(new Set([255]));
    expect(Math.min(...reds(HUNGRY))).toBeLessThan(230);
  });

  it('tiembla antes de cada golpe, y de todos ellos se sabe dónde caen o a quién van', () => {
    const { clips, rings, alarms } = ENEMY_CARDS[HUNGRY];
    const warns = Object.keys(clips).filter((state) => clips[state].pace === 'toBlow');
    for (const state of warns) {
      const { ticks } = (ENEMIES[HUNGRY].states as Record<string, { ticks?: number }>)[state];
      const all = alone(false, HUNGRY).does(state, ticks!);
      expect(Math.abs(all.at(-1)!.aside)).toBe(1);
      expect(all.at(-1)!.taller).toBeLessThan(-4);
    }
    // Its breath marks the plots, or takes from the store.
    expect(warns.filter((state) => !rings![state] && !alarms![state])).toEqual(['inhale', 'crave']);
  });
});
