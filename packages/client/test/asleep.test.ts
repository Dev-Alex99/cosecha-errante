import { beforeEach, expect, it, vi } from 'vitest';
import { asleepFor, isAsleep, shutEyes, sleepFor, waitFor } from '../src/asleep.ts';
import { Saying } from '../src/saying.ts';
import { element } from './interface.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

const asleep = element();
beforeEach(() => {
  vi.stubGlobal('document', { querySelector: () => asleep });
  asleep.checkVisibility = () => true;
  shutEyes(false);
  sleepFor(0);
  return () => {
    shutEyes(false);
    sleepFor(0);
    vi.unstubAllGlobals();
  };
});

it('todos cierran los ojos, y lo que se dice entonces espera a que se abran', () => {
  expect(asleepFor()).toBe(0);
  shutEyes(true);
  expect([isAsleep(), asleep.classList.contains('on')]).toEqual([true, true]);
  expect(asleepFor()).toBeGreaterThan(0);
  sleepFor(400);
  expect(asleepFor()).toBe(400);
});

it('si no hay nada a oscuras, no espera nadie', () => {
  shutEyes(true);
  asleep.checkVisibility = () => false;
  expect(asleepFor()).toBe(0);
});

it('lo que ya no oscurece nada tampoco hace esperar, aunque siga en la página', () => {
  shutEyes(true);
  for (const one of ['opacityProperty', 'visibilityProperty'] as const) {
    // It is there, and only whoever asks for that hears that it is not seen.
    asleep.checkVisibility = (asks?: CheckVisibilityOptions) => !asks?.[one];
    expect(asleepFor()).toBe(0);
  }
});

it('lo que va debajo del título sale después que él, y solo si se dice al despertar', () => {
  const banner = element(),
    under = waitFor.bind(null, banner as unknown as HTMLElement);
  expect(under()).toBe(0);
  expect(banner.classList.contains('late')).toBe(false);
  sleepFor(400);
  expect(under()).toBeGreaterThan(400);
  expect(banner.classList.contains('late')).toBe(true);
  expect(banner.style.getPropertyValue('--late')).toBe(`${under()}ms`);
  sleepFor(0);
  under();
  expect(banner.classList.contains('late')).toBe(false);
});

it('lo que se dice a oscuras está a la vista tanto como siempre, desde que se puede leer', () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { querySelector: () => asleep, createElement: () => element() });
  const banner = element(),
    says = new Saying(banner as unknown as HTMLElement, () => {});
  const isSaid = (text: string): boolean => banner.textContent === text && banner.classList.contains('show');
  sleepFor(700);
  says.say(['Anochece en un minuto', 5, 'DÍA 4']);
  const late = asleepFor() + 300;
  expect(banner.classList.contains('late')).toBe(true);
  // Somebody else has something to say, and waits for its turn.
  says.say(['Volcán', 5, 'VOLCÁN']);
  sleepFor(0);
  vi.advanceTimersByTime(late + 2399);
  expect(isSaid('Anochece en un minuto')).toBe(true);
  vi.advanceTimersByTime(1 + 400);
  expect(isSaid('Volcán')).toBe(true);
  expect(banner.classList.contains('late')).toBe(false);
  vi.advanceTimersByTime(4999);
  expect(isSaid('Volcán')).toBe(true);
  // While the game is stopped, neither what is said nor what has not come out yet goes on.
  says.hold(true);
  expect(banner.classList.contains('held')).toBe(true);
  vi.advanceTimersByTime(3000);
  says.hold(false);
  expect(banner.classList.contains('held')).toBe(false);
  expect(isSaid('Volcán')).toBe(true);
  vi.advanceTimersByTime(1);
  expect(banner.classList.contains('show')).toBe(false);
  vi.useRealTimers();
});
