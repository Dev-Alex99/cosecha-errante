import { expect, it } from 'vitest';
import { Deed, Ev, Stage, TICK_RATE } from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

it('en percances, en el primer segundo alguien cae, otro se levanta, se comen una planta de cada y el corazón duele', () => {
  const w = buildWorld(SCENARIOS.percances);
  const told = new Map<number, number>();
  const deeds = new Set<number>();
  expect(w.pickups).toHaveLength(w.seeds.length);
  for (let i = 0; i < TICK_RATE; i++) {
    w.step();
    for (const { type } of w.events.splice(0)) told.set(type, (told.get(type) ?? 0) + 1);
    for (const p of w.players.values()) deeds.add(p.deed);
  }
  expect([Ev.PlayerHurt, Ev.Down, Ev.Revive, Ev.Eaten].map((type) => told.get(type))).toEqual([
    1,
    1,
    1,
    w.seeds.length,
  ]);
  expect(told.has(Ev.HeartHurt)).toBe(true);
  expect([deeds.has(Deed.Fall), deeds.has(Deed.Rise)]).toEqual([true, true]);
  expect(w.plots.slice(0, w.seeds.length).map(({ stage }) => stage)).toEqual(w.seeds.map(() => Stage.Empty));
  // Nobody was close enough.
  expect(w.pickups).toEqual([]);
});
