import { describe, expect, it } from 'vitest';
import { Biome, type BiomeId } from '@ce/shared';
import { SHELL_W } from '../src/art/land.ts';
import { Crossing } from '../src/render/crossing.ts';
import type { Place } from '../src/render/terrain.ts';

const { Forest, Volcano, Ice } = Biome;
/** Of a screen in the middle of the shell, and what the beast walks in a frame at its usual pace. */
const EDGE = 320,
  FRAME = 1 / 60,
  WALKS = 34 * FRAME;

function road(...ready: BiomeId[]) {
  const crossing = new Crossing();
  const step = (wanted: Place, { gone = WALKS, unseen = false, edge = EDGE } = {}): boolean =>
    crossing.step(FRAME, gone, wanted, edge, unseen, (biome) => ready.includes(biome));
  /** Seconds until there is no border, and how far it goes at most in a frame. */
  const cross = (wanted: Place, how: { gone?: number } = {}): { seconds: number; most: number } => {
    let frames = 0,
      most = 0;
    for (; crossing.crosses && frames < 1e4; frames++) {
      const { border } = crossing;
      step(wanted, how);
      if (crossing.crosses) most = Math.max(most, border - crossing.border);
    }
    return { seconds: frames * FRAME, most };
  };
  /** Already there, with nothing seen on the way. */
  const at = (biome: BiomeId): void => void step(biome, { unseen: true });
  return { crossing, ready, step, cross, at };
}

describe('de un bioma a otro', () => {
  it('la frontera sale por delante, fuera de la pantalla, y avanza con el terreno', () => {
    const { crossing, step, cross, at } = road(Forest, Ice);
    at(Forest);
    expect(crossing.crosses).toBe(false);
    expect(step(Ice)).toBe(true);
    expect(crossing).toMatchObject({ behind: Forest, ahead: Ice, crosses: true });
    // Neither its most ragged point is on the screen.
    expect(crossing.border).toBeGreaterThan(EDGE + 140);
    expect([crossing.at(crossing.border - 1), crossing.at(crossing.border + 1)]).toEqual([Forest, Ice]);
    const { border } = crossing;
    step(Ice);
    expect(border - crossing.border).toBeCloseTo(WALKS);
    const { seconds } = cross(Ice);
    expect(seconds).toBeGreaterThan(20);
    expect(crossing).toMatchObject({ behind: Ice, ahead: Ice });
    expect([crossing.at(-300), crossing.at(300)]).toEqual([Ice, Ice]);
  });

  it('al abrirse un paso entra con la luz: más deprisa que andando, y espera a la bestia mientras mira el sol', () => {
    const { crossing, step, cross, at } = road(Forest, Ice);
    at(Forest);
    crossing.opens = true;
    step(Ice);
    expect(crossing.walks).toBe(true);
    const { border } = crossing;
    crossing.step(0, 0, Ice, EDGE, false, () => true);
    expect(crossing.border).toBe(border);
    crossing.opens = false;
    const { seconds } = cross(Ice);
    expect(seconds).toBeGreaterThan(9);
    expect(seconds).toBeLessThan(18);
  });

  it('no se quita hasta que todo el caparazón ha cambiado y ha salido de la pantalla', () => {
    for (const edge of [EDGE, 900]) {
      const { crossing, step, at } = road(Forest, Ice);
      at(Forest);
      step(Ice, { edge });
      let last = 0;
      while (crossing.crosses) {
        last = crossing.border;
        step(Ice, { edge });
      }
      expect(-last).toBeGreaterThan(edge + 140);
      expect(-last).toBeGreaterThan(SHELL_W / 2 + 290);
    }
  });

  it('con la bestia parada también llega al otro lado', () => {
    const { step, cross, at } = road(Forest, Volcano);
    at(Forest);
    step(Volcano);
    const { seconds } = cross(Volcano, { gone: 0 });
    expect(seconds).toBeGreaterThan(20);
    expect(seconds).toBeLessThan(70);
  });

  it('cuánto del caparazón ha cambiado va de 0 a 1, y sin frontera no hay nada a medias', () => {
    const { crossing, step, at } = road(Forest, Volcano);
    at(Forest);
    expect(crossing.part).toBe(0);
    step(Volcano);
    const parts: number[] = [];
    while (crossing.crosses) {
      parts.push(crossing.part);
      step(Volcano);
    }
    expect(parts[0]).toBe(0);
    expect(parts.at(-1)).toBe(1);
    expect(parts).toEqual(parts.toSorted((a, b) => a - b));
    expect(crossing.part).toBe(0);
  });
});

describe('con el paso cerca', () => {
  /** It walks until the pass, and stops there. `late`: seconds that the border was still seen after that. */
  function arrive(left: number): { late: number; most: number; seconds: number } {
    const { crossing, step, at } = road(Forest, Ice);
    at(Forest);
    crossing.left = left;
    step(Ice);
    let frames = 0,
      stopped = 0,
      most = 0;
    for (; crossing.crosses && frames < 1e4; frames++) {
      if (crossing.left <= 0) stopped++;
      const { border } = crossing,
        gone = crossing.left > 0 ? WALKS : 0;
      crossing.left -= gone;
      step(Ice, { gone });
      if (crossing.crosses) most = Math.max(most, border - crossing.border);
    }
    return { late: stopped * FRAME, most, seconds: frames * FRAME };
  }

  it('la frontera se da la prisa justa para no estar cuando la bestia se para allí', () => {
    for (const left of [250, 700, 1200]) {
      const { late, most } = arrive(left);
      expect(late).toBeLessThan(0.1);
      expect(most / WALKS).toBeLessThan(1 + 1300 / left);
    }
  });

  it('desde lejos no cambia nada: va con el terreno', () => {
    expect(arrive(4000).most).toBeCloseTo(WALKS);
  });

  it('si llega cuando la bestia ya está allí, corre y no se queda a medias', () => {
    const { seconds, most } = arrive(0);
    expect(seconds).toBeLessThan(5);
    expect(most / FRAME).toBeLessThan(430);
    // With hardly any land left it does not jump either.
    expect(arrive(40).most / FRAME).toBeLessThan(430);
  });

  it('allí la cámara no se aleja', () => {
    const { crossing, step, at } = road(Forest, Ice);
    at(Forest);
    crossing.left = 0;
    step(Ice);
    expect(crossing).toMatchObject({ crosses: true, walks: false });
  });
});

describe('cuando las cosas no van como deben', () => {
  it('si el siguiente no está listo sigue el anterior, y en cuanto llega empieza el paso', () => {
    const { crossing, ready, step, at } = road(Forest);
    at(Forest);
    for (let i = 0; i < 60; i++) expect(step(Ice)).toBe(false);
    expect(crossing).toMatchObject({ behind: Forest, crosses: false });
    ready.push(Ice);
    expect(step(Ice)).toBe(true);
    const { border } = crossing;
    step(Ice);
    // It was not long: it is still a walk.
    expect(border - crossing.border).toBeCloseTo(WALKS);
  });

  it('el primero de la partida, y el que tarda mucho, pasan deprisa: ya se estaba allí', () => {
    const first = road(Forest);
    first.step(Forest);
    expect(first.crossing).toMatchObject({ behind: null, ahead: Forest });
    expect(first.cross(Forest).seconds).toBeLessThan(4);
    expect(first.crossing.behind).toBe(Forest);
    const late = road(Forest);
    late.at(Forest);
    for (let i = 0; i < 6 * 60; i++) late.step(Volcano);
    late.ready.push(Volcano);
    late.step(Volcano);
    expect(late.cross(Volcano).seconds).toBeLessThan(4);
  });

  it('lo que nadie ha visto no se cruza, tampoco a mitad de otro paso', () => {
    const { crossing, step, at } = road(Forest, Volcano, Ice);
    at(Forest);
    expect(step(Volcano, { unseen: true })).toBe(true);
    expect(crossing).toMatchObject({ behind: Volcano, ahead: Volcano, crosses: false });
    step(Ice);
    expect(crossing.crosses).toBe(true);
    // Another game starts.
    expect(step(Forest, { unseen: true })).toBe(true);
    expect(crossing).toMatchObject({ behind: Forest, crosses: false });
    // Whoever comes back to where they were finds everything as it was.
    expect(step(Forest, { unseen: true })).toBe(false);
  });

  it('si nadie lo ha visto pero aún no está listo, no se queda sin suelo', () => {
    const { crossing, ready, step, at } = road(Forest);
    at(Forest);
    expect(step(Ice, { unseen: true })).toBe(false);
    expect(crossing.behind).toBe(Forest);
    ready.push(Ice);
    expect(step(Ice)).toBe(true);
    expect(crossing.crosses).toBe(true);
  });

  it('dos cambios seguidos: acaba el primero y empieza el último, sin pasar por los de en medio', () => {
    const { crossing, step, cross, at } = road(Forest, Volcano, Ice);
    at(Forest);
    step(Volcano);
    for (let i = 0; i < 30; i++) step(Ice);
    expect(crossing).toMatchObject({ behind: Forest, ahead: Volcano });
    // It changes its mind while the first border is still there.
    step(Forest);
    cross(Ice);
    expect(crossing).toMatchObject({ behind: Volcano, crosses: false });
    step(Ice);
    expect(crossing).toMatchObject({ behind: Volcano, ahead: Ice, crosses: true });
    cross(Ice);
    expect(crossing.behind).toBe(Ice);
  });

  it('en el menú no hay a dónde ir: se queda donde está', () => {
    const { crossing, step } = road(Forest);
    expect(step(null)).toBe(false);
    expect(crossing).toMatchObject({ behind: null, crosses: false });
  });
});
