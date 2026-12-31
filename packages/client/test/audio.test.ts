import { expect, it, vi } from 'vitest';
import { awaitGesture, hear, hush, play, toggleMute } from '../src/sound/audio.ts';
import type { Library } from '../src/sound/library.ts';
import type { Player } from '../src/sound/player.ts';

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
  play('accept');
  // What this file leaves for the next ones is one that only takes note, as when there is none.
  expect(asked.slice(3)).toEqual(['mute', 'hush false', 'accept']);
});
