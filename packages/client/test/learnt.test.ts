import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LESSONS, isLeft, learn, learnt, written, type LessonName } from '../src/guide/names.ts';
import { isOfUse, lacks, settle } from '../src/learnt.ts';

const but = (...names: LessonName[]): Set<LessonName> => new Set(LESSONS.filter((name) => !names.includes(name)));

describe('lo que recuerda el navegador', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    });
    // The page remembers what did not fit: here each test is a new one.
    settle(false);
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('quien empieza no sabe nada, y pide la guía', () => {
    expect([...learnt()]).toEqual([]);
    expect(['guide', 'map'].filter(isOfUse)).toEqual(['guide', 'map']);
  });

  const all = (...names: LessonName[]): void => names.forEach((name) => void learn(name));

  it('lo aprendido sigue otro día, y con todo aprendido la guía ni se descarga', () => {
    all('feed', 'plant');
    expect([...learnt()].toSorted()).toEqual(['feed', 'plant']);
    expect(lacks()).toBe(true);
    all(...LESSONS);
    expect(learnt().size).toBe(LESSONS.length);
    expect(['guide', 'map'].filter(isOfUse)).toEqual(['map']);
  });

  it('desde la pausa se quita entera o se empieza otra vez', () => {
    learn('feed');
    settle(true);
    expect([lacks(), learnt().size]).toEqual([false, LESSONS.length]);
    settle(false);
    expect([lacks(), learnt().size]).toEqual([true, 0]);
  });

  it('dos pestañas suman lo que aprenden, y si en una se quita, la otra no la trae de vuelta', () => {
    learn('feed');
    // The other one, which opened before that.
    kept.set('ce:learnt', 'feed water');
    expect([...learn('plant')].toSorted()).toEqual(['feed', 'plant', 'water']);
    expect([...learnt()].toSorted()).toEqual(['feed', 'plant', 'water']);
    kept.set('ce:learnt', '*');
    expect(learn('nest').size).toBe(LESSONS.length);
    expect(kept.get('ce:learnt')).toBe('*');
  });

  it('si no cabe nada más, vale para esta página', () => {
    learn('feed');
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem() {
        throw new Error('QuotaExceededError');
      },
    });
    settle(true);
    expect([lacks(), isOfUse('guide'), kept.get('ce:learnt')]).toEqual([false, false, 'feed']);
    settle(false);
    learn('plant');
    expect([lacks(), ...learnt()]).toEqual([true, 'plant']);
  });

  it('a solas acaba sin levantar a nadie, y eso queda para cuando haya compañía', () => {
    const alone = but('fallen');
    expect([1, 2].map((players) => isLeft(alone, players))).toEqual([false, true]);
    expect([isLeft(but('feed'), 1), isLeft(but(), 2)]).toEqual([true, false]);
    all(...alone);
    expect([lacks(), isOfUse('guide')]).toEqual([false, true]);
    expect([...learnt()]).toEqual([...alone]);
    learn('fallen');
    expect([written(learnt()), isOfUse('guide')]).toEqual(['*', false]);
  });
});
