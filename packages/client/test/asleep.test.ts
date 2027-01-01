import { beforeEach, expect, it, vi } from 'vitest';
import { asleepFor, isAsleep, shutEyes, sleepFor, waitFor } from '../src/asleep.ts';
import { element } from './interface.ts';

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
