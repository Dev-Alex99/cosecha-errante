import { expect, it, vi } from 'vitest';
import { growStalk } from '../src/growth/stalk.ts';
import { Pixels, element } from './interface.ts';

it('la flor del volumen está donde dice lo que se mueve, y el tallo crece una sola vez', () => {
  const made: ReturnType<typeof element>[] = [];
  vi.stubGlobal('ImageData', Pixels);
  vi.stubGlobal('document', { createElement: () => (made.push(element()), made.at(-1)) });
  let box: ReturnType<typeof element> | null = null,
    moves = (): void => {};
  const slider = {
    max: '100',
    valueAsNumber: 25,
    get parentElement() {
      return box;
    },
    replaceWith: (one: ReturnType<typeof element>) => void (box = one),
    addEventListener: (_: 'input', does: () => void) => void (moves = does),
  };
  const grow = (): void => growStalk(slider as unknown as HTMLInputElement);
  grow();
  const where = (): string => box!.style.getPropertyValue('--v');
  expect(where()).toBe('0.25');
  slider.valueAsNumber = 80;
  moves();
  expect(where()).toBe('0.8');
  // The page is opened again: it is already there.
  const before = made.length;
  grow();
  expect(made).toHaveLength(before);
  vi.unstubAllGlobals();
});
