import { beforeEach, expect, it, vi } from 'vitest';
import { EnemyKind, type EnemyView } from '@ce/shared';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import type { Actor } from '../src/render/actors.ts';
import { Bosses } from '../src/render/boss.ts';
import type { Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';

const heard: unknown[] = [];
vi.mock('../src/sound/audio.ts', () => ({ play: (cue: unknown) => void heard.push(cue) }));
beforeEach(() => void (heard.length = 0));

it('el Rescoldo pisa igual de fuerte en sus tres fases, y no mientras avisa', () => {
  const nothing = { tint: 0, visible: false, position: { set() {} }, scale: { set() {} }, anchor: { set() {} } };
  const scene = { time: 0.01, fx: { puff() {}, jolt() {} } } as unknown as Scene;
  const bosses = new Bosses(scene);
  const { every, sound } = ENEMY_CARDS[EnemyKind.EmberColossus].treads!;
  const actor = { id: 1, x: 0, y: 0, moving: true, figure: { height: 0 }, bar: nothing, frame: nothing };
  const steps = (state: string): number => {
    heard.length = 0;
    for (let i = 0; i < every * 4; i++) {
      scene.time += 1 / 30;
      const it = { kind: EnemyKind.EmberColossus, hp: 1 } as EnemyView;
      bosses.draw({ b: { players: [] } } as unknown as FrameData, actor as unknown as Actor, it, state, 0, 0);
    }
    return heard.filter((cue) => cue === sound).length;
  };
  expect(['walk', 'flow', 'burn', 'raise'].map(steps)).toEqual([4, 4, 4, 0]);
});
