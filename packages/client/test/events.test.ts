import { describe, expect, it } from 'vitest';
import { Crop, EMBER, EnemyKind, Ev, HUNGER, MOUTH, SPOILS, TICK_RATE, spoilAt, type GameEvent } from '@ce/shared';
import { clipFor, soundOf } from '../src/entities/card.ts';
import { emberSlam } from '../src/entities/enemies/ember-colossus.ts';
import { hungerSlam } from '../src/entities/enemies/white-hunger.ts';
import { cardOf } from '../src/entities/events.ts';
import { CROP_CARDS } from '../src/entities/index.ts';
import type { Fx } from '../src/render/fx.ts';
import './all-cards.ts';

describe('el final de una planta', () => {
  const end = (type: number, a: number) => cardOf({ type, a } as GameEvent);

  it('se ve como dice la ficha de su cultivo', () => {
    expect(end(Ev.Harvest, Crop.Corn).clip).toBe('corn.harvested');
    expect(end(Ev.Eaten, Crop.Corn).clip).toBe('corn.eaten');
    expect(end(Ev.Awaken, Crop.Corn).clip).toBe('waking-corn.wakes');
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

it('el golpe de cada jefe no es el de una calabaza', () => {
  const slam = (a: number): unknown => cardOf({ type: Ev.Slam, x: 0, y: 0, a, target: 0 }).sound;
  // That of the Rescoldo says how far it gets.
  const its = [EMBER.slam, ...EMBER.chain].map(slam);
  expect([slam(0), slam(1), slam(2), ...its]).toEqual([
    'slam',
    'queenSlam',
    'hungerSlam',
    ...its.map(() => 'emberSlam'),
  ]);
});

it('la piedra que rebota en un nido se ve y suena distinta de lo que le hace daño', () => {
  const hit = (a: number): string[] => {
    const act = cardOf({ type: Ev.Hit, x: 0, y: 0, a, target: EnemyKind.Nest });
    return [clipFor(act, a)!, soundOf(act, a)];
  };
  expect(hit(0)).toEqual(['nest.ping', 'bounce']);
  expect(hit(20)).toEqual(['blow.parasite', 'hitPlant']);
});

it('un golpe que se desperdicia en una capa no se ve ni suena como los demás', () => {
  const at = { x: 0, y: 0, a: 18, target: EnemyKind.Onion };
  const [whole, dull] = [Ev.Hit, Ev.Dull].map((type) => cardOf({ type, ...at }));
  expect(soundOf(dull, 18)).toBe('hollow');
  expect(soundOf(whole, 18)).not.toBe('hollow');
  const tints: unknown[] = [];
  const fx = { number: (...[, , , tint]: unknown[]) => tints.push(tint) };
  for (const { show } of [whole, dull]) show!(fx as never, 0, 0, 18);
  expect(tints).toEqual([undefined, expect.any(Number)]);
});

describe('lo que hacen las mejoras de la granja', () => {
  interface Thrown {
    clip: string;
    x: number;
    vx: number;
    vy: number;
    g: number;
    life: number;
    whole?: boolean;
  }
  let flashes = 0;
  /** What flies off of those events, all at once. */
  function thrown(crop: number, ...types: GameEvent['type'][]): Thrown[] {
    const all: Thrown[] = [];
    flashes = 0;
    const fx = {
      add: (clip: string, x: number, _y: number, how: object) =>
        void all.push({ clip, x, vx: 0, vy: 0, g: 0, life: 0, ...how }),
      flash() {
        flashes++;
      },
    };
    for (const type of types) cardOf({ type, a: crop } as GameEvent).show?.(fx as never, 10, 20, crop);
    return all;
  }

  it.each(Object.values(Crop))('con buena mano saltan tres frutos y cada uno va por su lado (%i)', (crop) => {
    const fruit = thrown(crop, Ev.Harvest, Ev.Bounty);
    expect(new Set(fruit.map(({ clip }) => clip))).toEqual(new Set([CROP_CARDS[crop].pickup.lie.clip]));
    expect(fruit.map(({ vx }) => Math.sign(vx)).toSorted((a, b) => a - b)).toEqual([-1, 0, 1]);
    expect(fruit.every(({ vy }) => vy < 0)).toBe(true);
    expect(flashes).toBe(1);
    // Those of the upgrade come down again, and do not stay.
    const more = fruit.filter(({ vx }) => vx !== 0);
    expect(more.every(({ g, life }) => g > 0 && life > 0 && life < 1)).toBe(true);
  });

  it.each(Object.values(Crop))('la ración generosa son tres frutos que entran a la vez en la boca (%i)', (crop) => {
    const fruit = thrown(crop, Ev.Feed, Ev.Feast);
    expect(fruit.map(({ clip }) => clip)).toEqual(Array(3).fill(CROP_CARDS[crop].pickup.lie.clip));
    expect(new Set(fruit.map(({ life }) => life)).size).toBe(1);
    const lands = fruit.map(({ x, vx, life }) => x + vx * life);
    for (const x of lands) expect(x).toBeGreaterThan(MOUTH.x + 100);
    expect(Math.max(...lands) - Math.min(...lands)).toBeLessThan(20);
    // One behind another, and not one over another. None of them fades on its way.
    expect(new Set(lands).size).toBe(3);
    expect(fruit.every(({ whole }) => whole)).toBe(true);
    expect(new Set(fruit.map(({ vy }) => vy)).size).toBe(3);
    expect(new Set(fruit.map(({ g }) => g))).toEqual(new Set([fruit[0].g]));
    expect(fruit[0].g).toBeGreaterThan(0);
    expect(fruit.every(({ vy }) => vy < 0)).toBe(true);
  });
});

it('lo que deja un jefe vuela de sus restos a donde va a quedar, y se anuncia una vez', () => {
  const sounds: unknown[] = [];
  let flashes = 0;
  for (let target = 0; target < SPOILS.slots; target++) {
    const card = cardOf({ type: Ev.Spoils, x: 10, y: 20, a: Crop.Chili, target });
    sounds.push(card.sound);
    const fx = {
      flash: () => flashes++,
      add(clip: string, x: number, y: number, p: { vx: number; vy: number; g: number; life: number; whole: boolean }) {
        const to = spoilAt({ x: 10, y: 20 }, target);
        expect(clip).toBe(CROP_CARDS[Crop.Chili].pickup.lie.clip);
        expect(p.vy).toBeLessThan(0);
        expect(x + p.vx * p.life).toBeCloseTo(to.x);
        expect(y + p.vy * p.life + (p.g * p.life ** 2) / 2).toBeCloseTo(to.y + 3);
        // When it gets there, it is on the floor.
        expect(p).toMatchObject({ life: SPOILS.flies / TICK_RATE, whole: true });
      },
    };
    card.show?.(fx as never, 10, 20, Crop.Chili);
  }
  expect(flashes).toBe(1);
  expect(sounds.filter((sound) => sound !== 'silent')).toEqual(['bounty']);
});

it.each([
  ['el Rescoldo', emberSlam, [EMBER.slam, ...EMBER.chain]],
  // It always gets as far.
  ['el Hambre Blanca', hungerSlam, [HUNGER.slam]],
] as const)('lo que salta con el golpe de %s dice hasta dónde ha llegado', (_, act, reaches) => {
  for (const reach of reaches) {
    const far: number[] = [];
    const fx = {
      jolt() {},
      flash() {},
      add() {},
      puff: (x: number, y: number) => void far.push(Math.hypot(x - 10, y - 20)),
    };
    act.show!(fx as unknown as Fx, 10, 20, reach);
    expect(far.length).toBeGreaterThan(8);
    for (const one of far) {
      expect(one).toBeGreaterThan(reach * 0.85);
      expect(one).toBeLessThanOrEqual(reach);
    }
  }
});
