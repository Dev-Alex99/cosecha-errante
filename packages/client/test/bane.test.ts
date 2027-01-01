import { describe, expect, it } from 'vitest';
import { Boss, EMBER, FIRST_REIGN, HUNGER, LAST_REIGN, type BossKind } from '@ce/shared';
import './all-cards.ts';
import { BANES } from '../src/entities/banes.ts';
import { Loss } from '../src/growth/bane.ts';
import { placeOf } from '../src/reign.ts';

const FRAME = 1 / 60;

describe('lo que quita un golpe', () => {
  /** How many times it starts to be seen, and for how long it is, with that many pixels lost that often. */
  const fight = (each: number, every: number, seconds: number): { lit: number; part: number } => {
    const loss = new Loss();
    let left = 220,
      lit = 0,
      frames = 0;
    for (let i = 0; i < seconds / FRAME; i++) {
      if (i % Math.round(every / FRAME) === 0 && left > each) {
        const before = loss.seen;
        loss.strike(left, left - each);
        left -= each;
        if (loss.seen && !before) lit++;
      }
      loss.step(FRAME, left);
      if (loss.seen) frames++;
    }
    return { lit, part: frames / (seconds / FRAME) };
  };

  it('se ve un momento y se acorta hacia lo que queda', () => {
    const loss = new Loss();
    loss.strike(200, 160);
    expect(loss.seen).toBe(true);
    const seen: number[] = [];
    for (let i = 0; i < 60; i++) {
      loss.step(FRAME, 160);
      if (loss.seen) seen.push(loss.upTo);
    }
    expect(seen[0]).toBe(200);
    expect(seen.every((at, i) => i === 0 || at <= seen[i - 1])).toBe(true);
    expect(seen.length * FRAME).toBeGreaterThan(0.3);
    expect(seen.length * FRAME).toBeLessThan(0.8);
  });

  it('con golpes pequeños y seguidos ni se queda encendido ni parpadea', () => {
    for (const every of [0.05, 0.1, 0.25, 0.5]) expect(fight(1, every, 8).lit).toBe(0);
    expect(fight(3, 0.2, 8).lit).toBe(0);
  });

  it('con golpes grandes y seguidos se apaga entre uno y otro', () => {
    const { lit, part } = fight(12, 1, 10);
    expect(lit).toBe(10);
    expect(part).toBeLessThan(0.6);
  });
});

it('las marcas son las de los pasos en los que cambia cada jefe', () => {
  const steps: Record<BossKind, readonly number[]> = {
    [Boss.NestQueen]: FIRST_REIGN.steps.map(([part]) => part),
    [Boss.LastQueen]: LAST_REIGN.steps.map(([part]) => part),
    [Boss.EmberColossus]: EMBER.steps,
    [Boss.WhiteHunger]: HUNGER.steps,
  };
  for (const [kind, parts] of Object.entries(steps)) {
    const { marks } = BANES[Number(kind) as BossKind];
    expect(marks).toHaveLength(2);
    expect(parts).toEqual(expect.arrayContaining([...marks]));
  }
});

describe('dónde va', () => {
  it('en el centro de la pantalla si cabe, y si no, más corta y entre las dos esquinas', () => {
    const wide = placeOf({ from: 240, to: 1620, width: 1920, px: 2 });
    expect(wide).toEqual({ middle: 960, long: 220 });
    const tight = placeOf({ from: 184, to: 400, width: 640, px: 1.5 })!;
    expect(tight.middle).toBe(292);
    expect(tight.long).toBeLessThan(120);
    // With its two ends, it touches neither.
    expect((tight.long + 22) * 1.5).toBeLessThan(216);
    expect(placeOf({ from: 150, to: 160, width: 390, px: 1.2 })).toBeNull();
  });
});
