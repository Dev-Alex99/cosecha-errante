import { expect, it } from 'vitest';
import { TICK_RATE, type Snapshot } from '@ce/shared';
import { Playback } from '../src/playback.ts';

/** Ticks behind the last snapshot at which the screen should be. */
const BEHIND = 4;
const at = (tick: number): Snapshot => ({ tick }) as Snapshot;

it('con una sola foto de la partida se ve esa, entera', () => {
  const playback = new Playback();
  playback.open();
  playback.add(at(20), 0, true);
  playback.step(0);
  expect(playback).toMatchObject({ now: 20, t: 1, a: { tick: 20 }, b: { tick: 20 } });
});

it('tras un corte de la red vuelve poco a poco a su distancia, y nunca hacia atrás', () => {
  const FRAMES = 240 / TICK_RATE,
    playback = new Playback();
  playback.add(at(0), BEHIND, true);
  const frames = (many: number): void => {
    for (let i = 0; i < many; i++) {
      const { now } = playback;
      playback.step(1 / 240);
      expect(playback.now).toBeGreaterThanOrEqual(now);
      expect(playback.now - now).toBeLessThan(1);
    }
  };
  // Nothing comes, and the screen gets to the last thing that is known.
  frames(8 * FRAMES);
  expect(playback.now).toBe(0);
  let tick = 0;
  for (; tick < 300; frames(2 * FRAMES)) playback.add(at((tick += 2)), BEHIND, false);
  // Two ticks after the last one came.
  expect(tick - playback.now).toBeGreaterThan(BEHIND - 2.5);
  expect(tick - playback.now).toBeLessThan(BEHIND);
});

it('otra conexión no sigue a lo que se veía, y se dice una vez', () => {
  const playback = new Playback();
  const told = (tick: number): boolean => {
    playback.add(at(tick), BEHIND, false);
    playback.step(1 / TICK_RATE);
    return playback.anew();
  };
  playback.open();
  expect([told(10), told(12), told(14)]).toEqual([true, false, false]);
  playback.open();
  expect([told(16), told(18)]).toEqual([true, false]);
});
