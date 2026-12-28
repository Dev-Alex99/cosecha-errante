import { describe, expect, it } from 'vitest';
import { Crop, EnemyKind, Ev, type GameEvent } from '@ce/shared';
import { clipFor, soundOf } from '../src/entities/card.ts';
import { cardOf } from '../src/entities/events.ts';
import { CROP_CARDS } from '../src/entities/index.ts';

describe('el final de una planta', () => {
  const end = (type: number, a: number) => cardOf({ type, a } as GameEvent);

  it('se ve como dice la ficha de su cultivo', () => {
    expect(end(Ev.Harvest, Crop.Corn).clip).toBe('corn.harvested');
    expect(end(Ev.Eaten, Crop.Corn).clip).toBe('corn.eaten');
    expect(end(Ev.Awaken, Crop.Corn).clip).toBe('corn.awaken');
  });

  it('suena igual en todos, y el que no tiene clip conserva sus partículas', () => {
    for (const [type, ending] of [
      [Ev.Harvest, 'harvested'],
      [Ev.Eaten, 'eaten'],
      [Ev.Awaken, 'awaken'],
    ] as const)
      for (const crop of Object.values(Crop)) {
        const { show, sound, clip } = end(type, crop);
        expect(sound).toBe(end(type, Crop.Corn).sound);
        expect(clip).toBe(CROP_CARDS[crop].endings[ending]);
        const seen: string[] = [];
        const fx = new Proxy({}, { get: (_, what: string) => () => void seen.push(what) });
        show?.(fx as never, 0, 0, crop);
        expect(seen.includes('puff')).toBe(!clip);
      }
  });
});

it('la piedra que rebota en un nido se ve y suena distinta de lo que le hace daño', () => {
  const hit = (a: number): string[] => {
    const act = cardOf({ type: Ev.Hit, x: 0, y: 0, a, target: EnemyKind.Nest });
    return [clipFor(act, a)!, soundOf(act, a)];
  };
  expect(hit(0)).toEqual(['nest.ping', 'bounce']);
  expect(hit(20)).toEqual(['blow.parasite', 'hitPlant']);
});
