import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import {
  BARN,
  BARN_MOST,
  BOON,
  BOONS,
  Boon,
  LAST_NIGHT,
  STRETCHES,
  Phase,
  computeShell,
  type BoonId,
} from '../src/index.ts';
import { playing, outlive, told, wait, having } from './boon-scene.ts';

const { DeepBarn, Compost } = Boon;
const ALL = Object.values(Boon);

describe('what the team can choose', () => {
  it('comes at each dawn, not before, and is three different ones', () => {
    const host = playing(2);
    expect([told(host).choice, told(host).boons]).toEqual([[], []]);
    outlive(host);
    expect(told(host).choice).toHaveLength(BOON.choices);
    expect(new Set(told(host).choice).size).toBe(BOON.choices);
    wait(host);
    expect(told(host).choice).toEqual([]);
    outlive(host);
    expect(told(host).choice).toHaveLength(BOON.choices);
  });

  it('always has a bigger store until the team takes it, and the rest take turns', () => {
    const seen = new Set<BoonId>();
    for (let seed = 1; seed <= 40; seed++) {
      const host = playing(1, seed);
      outlive(host);
      expect(told(host).choice).toContain(DeepBarn);
      for (const id of told(host).choice) seen.add(id);
    }
    expect([...seen].toSorted((a, b) => a - b)).toEqual(ALL);
  });

  it('once it has one, a bigger store is one more of them: some days it does not come', () => {
    const comes = Array.from({ length: 40 }, (_, seed) => {
      const host = playing(1, seed + 1);
      host.world.boons = [DeepBarn];
      outlive(host);
      return told(host).choice.includes(DeepBarn);
    });
    expect(new Set(comes)).toEqual(new Set([true, false]));
  });

  it('comes again while it has another level that changes something, and then never', () => {
    for (const boon of ALL) {
      const { levels } = BOONS[boon];
      const comes = Array.from({ length: levels.length + 1 }, (_, taken) => {
        const boons = Array.from({ length: taken }, () => boon);
        const after = computeShell([...boons, boon]);
        expect(isDeepStrictEqual(after, computeShell(boons))).toBe(taken === levels.length);
        return Array.from({ length: 25 }, (_, seed) => {
          const host = playing(1, seed + 1);
          host.world.boons = boons;
          outlive(host);
          return told(host).choice.includes(boon);
        }).includes(true);
      });
      expect(comes).toEqual([...levels.map(() => true), false]);
    }
    expect(computeShell([DeepBarn, DeepBarn, DeepBarn]).barn).toBe(BARN_MOST);
  });

  it('is three different ones at every dawn of a journey, whatever they choose, even if they are late once', () => {
    // One for each night but the last one, and another if the beast has to wait for a night more.
    const dawns = STRETCHES * LAST_NIGHT.expected - 1 + 1;
    const host = playing(1);
    const known: (readonly BoonId[])[] = [];
    /** Every way to have chosen that many: how many times each one. */
    const each = (from: number, left: number, boons: readonly BoonId[]): void => {
      if (left === 0 || from === ALL.length) {
        if (left === 0) known.push(boons);
        return;
      }
      for (let times = 0; times <= Math.min(left, BOONS[ALL[from]].levels.length); times++)
        each(from + 1, left - times, [...boons, ...Array.from({ length: times }, () => ALL[from])]);
    };
    for (let taken = 0; taken < dawns; taken++) each(0, taken, []);
    expect(known.length).toBeGreaterThan(400);
    for (const boons of known) {
      host.world.boons = boons;
      outlive(host);
      expect(new Set(told(host).choice).size, `con ${boons.join()}`).toBe(BOON.choices);
    }
  });

  it('is only what is left when there are fewer than three', () => {
    const host = playing(1);
    const all = ALL.flatMap((id) => BOONS[id].levels.map(() => id));
    host.world.boons = all.filter((id) => id !== Compost);
    outlive(host);
    expect(told(host).choice).toEqual([Compost]);
    host.step();
    host.world.boons = all;
    wait(host);
    outlive(host);
    expect(told(host).choice).toEqual([]);
  });

  it('starts from nothing in the next game', () => {
    const host = having(1, DeepBarn);
    outlive(host);
    host.world.phase = Phase.Lost;
    host.command(0, { t: 'restart' });
    expect(told(host)).toMatchObject({ boons: [], choice: [], players: [{ vote: null }] });
    expect(host.world.shell().barn).toBe(BARN);
  });
});
