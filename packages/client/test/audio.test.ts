import { afterAll, expect, it, vi } from 'vitest';
import { BEAST, Biome, Boss, Leg, Phase, STRETCHES, type Snapshot } from '@ce/shared';
import { awaitGesture, hear, hush, leaveOut, play, prepare, toggleMute } from '../src/sound/audio.ts';
import type { Library } from '../src/sound/library.ts';
import { occasionsOf, overOf } from '../src/sound/occasions.ts';
import type { Player } from '../src/sound/player.ts';

/** Does nothing, whatever it is told: for the files that come after this one in the same process, as if there were none. */
const nobody = <T extends object>(): T => new Proxy({}, { get: () => () => {} }) as T;
afterAll(() => hear(nobody<Library>(), nobody<Player>()));

it('lo que pasa antes de que llegue el sonido no se pierde: ni el silencio, ni la pausa, ni el primer gesto', () => {
  /** What is asked of the sound that arrives now. */
  const arrive = (): string[] => {
    const asked: string[] = [];
    const by = {
      play: (cue: string) => void asked.push(cue),
      toggleMute: () => void asked.push('mute'),
      hush: (on: boolean) => void asked.push(`hush ${on}`),
      wake: () => void asked.push('wake'),
    };
    hear({ prepare() {} } as unknown as Library, by as unknown as Player);
    return asked;
  };
  const page = new EventTarget();
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  awaitGesture();
  play('accept');
  expect(arrive()).toEqual(['hush false']);

  expect([toggleMute(), toggleMute(), toggleMute()]).toEqual([true, false, true]);
  hush(true);
  // The browser allows it from the first gesture on, and there may not be another one for a while.
  page.dispatchEvent(new Event('keydown'));
  const asked = arrive();
  expect(asked).toEqual(['mute', 'hush true', 'wake']);
  expect(toggleMute()).toBe(false);
  hush(false);
  // What is left out is not heard until nothing is.
  leaveOut('beastStep');
  play('beastStep');
  play('accept');
  leaveOut(null);
  play('beastStep');
  expect(asked.slice(3)).toEqual(['mute', 'hush false', 'accept', 'beastStep']);
});

it('cada foto de la partida pide lo que hace falta y suelta lo que ya no, según dónde esté el viaje', () => {
  const ask = vi.fn<Library['prepare']>();
  hear({ prepare: ask } as Partial<Library> as Library, nobody<Player>());
  const s = {
    phase: Phase.Playing,
    night: true,
    leg: Leg.Return,
    clock: 0.5,
    beastHp: BEAST.hp,
    food: BEAST.foodStart,
  } as Snapshot;
  prepare(s, { here: Biome.Ice, stretch: STRETCHES - 1 });
  expect(ask.mock.lastCall).toEqual([occasionsOf(s, Boss.WhiteHunger, true), overOf(s, Boss.WhiteHunger, true)]);
  expect(ask.mock.lastCall![1]).toEqual(['ember', 'hunger', 'village']);
});
