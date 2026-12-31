import { describe, expect, it } from 'vitest';
import { EnemyKind, Leg, Phase, type Snapshot } from '@ce/shared';
import { bossTip, clockText } from '../src/alerts.ts';
import { emberColossus, emberSlam } from '../src/entities/enemies/ember-colossus.ts';
import { withLateCards } from './late-cards.ts';

const night = {
  phase: Phase.Playing,
  leg: Leg.LastNight,
  night: true,
  clock: 0.5,
  food: 50,
  enemies: new Map([[1, { kind: EnemyKind.EmberColossus, state: 'walk' }]]),
} as unknown as Snapshot;

describe('la ficha del Rescoldo se completa cuando llega su parte', () => {
  it('hasta entonces se pelea con él igual, sin sus palabras ni lo que levanta', () => {
    expect(bossTip(night)).toBeNull();
    expect(clockText(night, 20, false)).toBe('Última noche · amanece en 20s');
    expect([emberSlam.show, emberColossus.vigour, emberColossus.treads]).toEqual([null, undefined, undefined]);
  });

  describe('y desde entonces', () => {
    withLateCards();
    it('se dice quién es y qué hacer', () => {
      expect(bossTip(night)).toMatch(/costra/);
      expect(clockText(night, 20, false)).toBe('Última noche · amanece cuando caiga el Rescoldo');
      expect([emberSlam.show, emberColossus.vigour, emberColossus.treads]).not.toContain(undefined);
    });
  });
});
