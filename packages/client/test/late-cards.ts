import { afterAll, beforeAll } from 'vitest';
import { emberColossus, emberSlam } from '../src/entities/enemies/ember-colossus.ts';
import { completeEmber } from '../src/entities/enemies/ember-later.ts';

/** In the tests of this file, what a card gets with its own part of the code has already arrived. */
export function withLateCards(): void {
  const cards = [emberColossus, emberSlam],
    before = cards.map((card) => ({ ...card }));
  beforeAll(completeEmber);
  afterAll(() => {
    cards.forEach((card, i) => {
      for (const field of Object.keys(card)) if (!(field in before[i])) Reflect.deleteProperty(card, field);
      Object.assign(card, before[i]);
    });
  });
}
