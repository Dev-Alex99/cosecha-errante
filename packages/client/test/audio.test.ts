import { expect, it, vi } from 'vitest';
import { awaitGesture, hear, hush, play, toggleMute } from '../src/sound/audio.ts';
import type { Library } from '../src/sound/library.ts';
import type { Player } from '../src/sound/player.ts';

it('lo que pasa antes de que llegue el sonido no se pierde: ni el silencio, ni la pausa, ni el primer gesto', () => {
  const by = {
    play: vi.fn<() => void>(),
    toggleMute: vi.fn<() => void>(),
    hush: vi.fn<(on: boolean) => void>(),
    wake: vi.fn<() => void>(),
  };
  const page = new EventTarget();
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  awaitGesture();
  play('accept');
  expect([toggleMute(), toggleMute(), toggleMute()]).toEqual([true, false, true]);
  hush(true);
  page.dispatchEvent(new Event('keydown'));
  hear({ prepare() {} } as unknown as Library, by as unknown as Player);
  // The browser allows it from the first gesture on, and there may not be another one for a while.
  expect(by.wake).toHaveBeenCalledOnce();
  expect(by.toggleMute).toHaveBeenCalledOnce();
  expect(by.hush.mock.calls).toEqual([[true]]);
  // What happened then is over.
  expect(by.play).not.toHaveBeenCalled();

  expect(toggleMute()).toBe(false);
  expect(by.toggleMute).toHaveBeenCalledTimes(2);
  play('accept');
  expect(by.play).toHaveBeenCalledOnce();
  // What this file leaves for the next ones is a player that does nothing, as when there is none.
  hush(false);
});
