import { beforeEach, expect, it, vi } from 'vitest';
import { asleepFor, isAsleep, shutEyes, sleepFor, waitFor } from '../src/asleep.ts';
import type { JourneyMap } from '../src/growth/map.ts';
import { Saying } from '../src/saying.ts';
import { element } from './interface.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

const asleep = element();
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { querySelector: () => asleep, createElement: () => element() });
  asleep.checkVisibility = () => true;
  shutEyes(false);
  sleepFor(0);
  return () => {
    shutEyes(false);
    sleepFor(0);
    vi.useRealTimers();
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
});

it('a la tierra nueva no llega nada de lo que se veía en el pueblo, y su mapa sale después de sus letras', () => {
  const banner = element(),
    says = new Saying(banner as unknown as HTMLElement, () => {});
  let isOut = false;
  const drop = vi.fn<() => void>(() => void (isOut = false));
  const map = { cross: () => (isOut = true), hide: () => (isOut = false), drop };
  says.map = Object.defineProperty(map, 'isOut', { get: () => isOut }) as unknown as JourneyMap;
  /** Every frame, by day, with time to look at it. */
  const step = (): boolean => {
    says.step(true, true, false);
    return isOut;
  };
  says.say(['Un pueblo en ruinas', 2, 'Pueblo', true]);
  vi.advanceTimersByTime(2400);
  expect(step()).toBe(true);

  // It gets dark with the map there, which nobody sees go. What was waiting is of the village too.
  says.sleep();
  says.wait(true);
  says.say(['Entrega cosecha para reconstruirlo', 5, 'El pueblo', true]);
  expect([step(), banner.textContent]).toEqual([true, 'Un pueblo en ruinas']);
  says.wake();
  expect([step(), drop.mock.calls.length]).toEqual([false, 1]);
  says.wait(false);
  expect([step(), banner.textContent]).toEqual([false, 'Un pueblo en ruinas']);
  says.say(['La bestia sigue en pie', 3.5, 'Día 4']);
  expect(banner.textContent).toBe('La bestia sigue en pie');

  says.say(['Etapa 2 de 3', 5, 'Hielo', true]);
  vi.advanceTimersByTime(2400 + 400);
  expect([step(), banner.textContent]).toEqual([false, 'Etapa 2 de 3']);
  vi.advanceTimersByTime(5000 + 400);
  expect(step()).toBe(true);
});

it('el día no se pierde si se cuenta antes de que se sepa que han despertado', () => {
  const banner = element(),
    says = new Saying(banner as unknown as HTMLElement, () => {});
  says.sleep();
  says.wait(true);
  says.say(['Entrega cosecha para reconstruirlo', 5, 'El pueblo']);
  says.wake();
  says.say(['La bestia sigue en pie', 3.5, 'Día 4']);
  says.wake();
  expect(banner.classList.contains('show')).toBe(false);
  says.wait(false);
  expect(banner.textContent).toBe('La bestia sigue en pie');
  // And without having slept, nothing goes.
  says.wake();
  expect(banner.classList.contains('show')).toBe(true);
});

it('si empieza otra partida a oscuras, lo primero que dice se queda', () => {
  const banner = element(),
    says = new Saying(banner as unknown as HTMLElement, () => {});
  says.sleep();
  says.begin();
  says.say(['Alguien guarda el paso', 5, 'Bosque']);
  says.wake();
  expect([banner.textContent, banner.classList.contains('show')]).toEqual(['Alguien guarda el paso', true]);
});
