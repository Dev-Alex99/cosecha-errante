import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Biome, Leg, Phase, RUINS, STOP, World, savedOf, type GameHost, type ServerMessage } from '@ce/shared';
import { LocalLink } from '../src/solo.ts';
import {
  describeVillage,
  forgetVillage,
  knownVillages,
  plainCode,
  rememberVillage,
  spelled,
  type KnownVillage,
} from '../src/villages.ts';

let stored: Map<string, string>;
/** The browser has no room left, or keeps nothing. */
let full = false;
beforeEach(() => {
  stored = new Map();
  full = false;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem(key: string, text: string) {
      if (full) throw new Error('QuotaExceededError');
      stored.set(key, text);
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const one = (code: string, change: Partial<KnownVillage> = {}): KnownVillage => ({
  code,
  seat: 0,
  token: 'f00d',
  at: 0,
  levels: 0,
  next: null,
  ...change,
});

describe('los pueblos que recuerda el navegador', () => {
  it('el último va primero, cada uno sale una vez y no se olvida ninguno sin que alguien lo pida', () => {
    expect(knownVillages()).toEqual([]);
    for (const code of ['A', 'B', 'C', 'A', 'D']) rememberVillage(one(code));
    expect(knownVillages().map(({ code }) => code)).toEqual(['D', 'A', 'C', 'B']);
    rememberVillage(one('A', { levels: 2 }));
    expect(knownVillages()[0]).toEqual(one('A', { levels: 2 }));
    forgetVillage('A');
    expect(knownVillages().map(({ code }) => code)).toEqual(['D', 'C', 'B']);
  });

  it('lo que no se entiende no está, y sin sitio donde guardar se juega igual', () => {
    for (const text of ['{', '3', 'null', '{"code":"A"}']) {
      stored.set('ce:villages', text);
      expect(knownVillages()).toEqual([]);
    }
    stored.set(
      'ce:villages',
      JSON.stringify([
        null,
        'A',
        { ...one('B'), seat: '0' },
        { ...one('E'), code: 7 },
        { ...one('F'), token: 7 },
        one('C'),
        { ...one('D'), next: 'x' },
      ]),
    );
    expect(knownVillages()).toEqual([one('C')]);
    full = true;
    expect(() => rememberVillage(one('E'))).not.toThrow();
    vi.stubGlobal('localStorage', undefined);
    expect(knownVillages()).toEqual([]);
  });

  it('dice en qué quedó y cuándo, por días y no por horas', () => {
    const now = new Date(2026, 11, 31, 0, 30).getTime();
    const says = (change: Partial<KnownVillage>): string => describeVillage(one('A', { at: now, ...change }), now);
    expect(says({ next: 2, levels: 1 })).toBe('sigue en la etapa 2 · 1 obra · hoy');
    expect(says({ at: new Date(2026, 11, 30, 23, 50).getTime() })).toBe('viaje nuevo · 0 obras · ayer');
    expect(says({ at: new Date(2026, 11, 1).getTime(), levels: 3 })).toBe('viaje nuevo · 3 obras · hace 30 días');
  });

  it('un código vale como lo escribe la gente', () => {
    expect(spelled('ABCDEFGH')).toBe('ABCD-EFGH');
    for (const text of ['ABCD-EFGH', ' abcd efgh ', 'abcdefgh']) expect(plainCode(text)).toBe('ABCDEFGH');
  });
});

describe('el pueblo de quien juega solo', () => {
  const KEY = 'ce:village';
  function play() {
    const link = new LocalLink(),
      told: ServerMessage[] = [];
    link.onMessage = (m) => void told.push(m);
    link.open('Pastor');
    const { world } = link['host'] as GameHost;
    return { link, world, kept: () => told.flatMap((m) => (m.t === 'village' ? [m.kept] : [])) };
  }
  /** Until the beast lies beside the village. */
  const arrive = ({ link, world }: ReturnType<typeof play>): void => {
    link.send({ t: 'start' });
    link.update(0.05);
    Object.assign(world, { leg: Leg.Descent, clock: STOP.arrives - 1, enemies: [], food: 60 });
    for (let i = 0; i < 4; i++) link.update(0.05);
    expect(world.leg).toBe(Leg.Village);
  };

  it('se guarda al llegar, se dice una vez y otro día sigue', () => {
    const first = play();
    expect(first.kept()).toEqual([]);
    arrive(first);
    expect(first.kept()).toEqual([true]);
    const { clock } = first.world;
    for (let i = 0; i < 20; i++) first.link.update(0.05);
    first.link.putAway();
    expect(first.kept()).toEqual([true, true]);
    const next = play();
    expect(next.kept()).toEqual([true]);
    expect(next.world.isResumed()).toBe(true);
    // What went by before leaving is not given back.
    expect(next.world.clock).toBeGreaterThan(clock + 20);
  });

  it('si no cabe, lo dice; y cuando ya cabe, también', async () => {
    const game = play();
    full = true;
    arrive(game);
    expect(game.kept()).toEqual([false]);
    full = false;
    await game.link.leave();
    expect(game.kept()).toEqual([false, true]);
    expect(stored.has(KEY)).toBe(true);
  });

  it('de dos pestañas a la vez, la segunda no pisa lo que guardó la primera, y lo dice', () => {
    const [first, second] = [play(), play()];
    arrive(first);
    const kept = stored.get(KEY);
    arrive(second);
    second.link.putAway();
    expect(stored.get(KEY)).toBe(kept);
    expect([first.kept(), second.kept()]).toEqual([[true], [false, false]]);
    // The first one goes on keeping what it does.
    for (let i = 0; i < 20; i++) first.link.update(0.05);
    first.link.putAway();
    expect(stored.get(KEY)).not.toBe(kept);
  });

  it('uno que no se entiende se aparta antes de empezar otro', () => {
    for (const text of ['{"v":9}', '{']) {
      stored.set(KEY, text);
      const { world, kept } = play();
      expect([world.phase, world.isResumed(), kept()]).toEqual([Phase.Lobby, false, []]);
      expect(stored.get(`${KEY}:strange`)).toBe(text);
    }
  });

  it('en mitad de una etapa no hay nada que guardar, y no se pierde lo de antes', () => {
    const w = new World(3);
    w.setVillage({ ...RUINS, relics: [Biome.Forest] });
    const before = JSON.stringify(savedOf(w));
    stored.set(KEY, before);
    const { link, world } = play();
    expect(world.village.relics).toEqual([Biome.Forest]);
    link.send({ t: 'start' });
    for (let i = 0; i < 20; i++) link.update(0.05);
    link.putAway();
    expect(stored.get(KEY)).toBe(before);
  });
});
