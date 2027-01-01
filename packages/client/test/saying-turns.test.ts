import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { News } from '../src/entities/pass.ts';
import type { JourneyMap } from '../src/growth/map.ts';
import type { Title } from '../src/growth/title.ts';
import { Saying } from '../src/saying.ts';
import { Fake } from './fake.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

// Whose turn it is in the middle of the screen, without the real letters nor the real map: saying.test.ts has the map.

/** What each thing takes to go, in ms. */
const GOES = 400;
const LATER = 'Hay una versión nueva del juego';
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { createElement: (tag: string) => new Fake(tag), documentElement: new Fake() });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function table() {
  // The clock of a page is never at 0 by then.
  vi.advanceTimersByTime(1);
  const el = new Fake(),
    moved = vi.fn<() => void>(),
    title = { show: vi.fn<() => boolean>(() => true), hide: vi.fn<() => void>(), drop: vi.fn<() => void>() },
    shown = { isOut: false },
    map = Object.assign(shown, {
      cross: vi.fn<() => boolean>(() => (shown.isOut = true)),
      hide: vi.fn<() => void>(() => void (shown.isOut = false)),
      drop: vi.fn<() => void>(() => void (shown.isOut = false)),
    });
  const all = new Saying(el as unknown as HTMLElement, moved);
  all.title = title as unknown as Title;
  all.map = map as unknown as JourneyMap;
  const says = (): string => (el.classList.contains('show') ? el.textContent : '');
  const wait = (ms: number): void => void vi.advanceTimersByTime(ms);
  /** The map, which is what is there now. */
  const cross = (): void => {
    all.say(['Etapa 1 de 3', 1, '', true]);
    wait(1000 + GOES);
    all.step(true, true, false);
    expect(map.isOut).toBe(true);
  };
  return { all, title, map, moved, says, wait, cross };
}
const DANGER: News = ['¡Maíz despierta!', 2, '', false, true];

describe('un peligro', () => {
  it('quita en el acto las letras grandes y el mapa, sin esperar a que se vayan', () => {
    const { all, title, map, says, cross } = table();
    cross();
    all.say(DANGER);
    expect([title.drop, map.drop].map((one) => one.mock.calls.length)).toEqual([1, 1]);
    expect(says()).toBe('¡Maíz despierta!');
  });

  it('con la partida detenida espera a que siga', () => {
    const { all, says } = table();
    all.hold(true);
    all.say(DANGER);
    expect(says()).toBe('');
    all.hold(false);
    expect(says()).toBe('¡Maíz despierta!');
  });

  it('guarda para después lo que nadie ha podido leer, y no lo que ya se leyó', () => {
    const { all, wait } = table();
    all.untold = LATER;
    all.tell(false);
    expect(all.untold).toBe('');
    wait(1000);
    all.say(DANGER);
    expect(all.untold).toBe(LATER);
    wait(2000 + GOES);
    all.tell(false);
    wait(8000 + GOES);
    all.say(['Otra cosa', 9]);
    all.say(DANGER);
    expect(all.untold).toBe('');
    // What still waits to be said goes on waiting.
    wait(2000 + GOES);
    all.say(['Otra cosa', 9]);
    all.untold = LATER;
    all.say(DANGER);
    expect(all.untold).toBe(LATER);
  });
});

describe('quien espera', () => {
  it('se olvida cuando se pide silencio, que sin nada que quitar no hace esperar', () => {
    const { all, says, wait } = table();
    all.say(['Cae la noche', 5, 'Noche 1']);
    all.say(['¡Nido abierto!', 2]);
    all.hush();
    wait(9000);
    expect(says()).toBe('');
    all.hush();
    all.say(['Amanece', 2]);
    expect(says()).toBe('Amanece');
  });

  it('deja de esperar si se retira lo suyo, y no lo de otro', () => {
    const { all, says, wait } = table();
    const next = (text: string): string => {
      all.begin();
      all.say(['Cae la noche', 3, 'Noche 1']);
      all.say(['¡Nido abierto!', 2]);
      all.unsay(text);
      wait(3000 + GOES);
      return says();
    };
    expect([next('¡Nido abierto!'), next('Otra cosa')]).toEqual(['', '¡Nido abierto!']);
  });

  it('no se cuela en el hueco entre lo que se va y lo que viene', () => {
    const { all, says, wait } = table();
    all.say(['Amanece', 1]);
    wait(1000);
    expect(all.advise('Dale maíz')).toBe(false);
    wait(GOES);
    all.wait(true);
    expect(all.advise('Dale maíz')).toBe(false);
    all.wait(false);
    all.hold(true);
    expect(all.advise('Dale maíz')).toBe(false);
    all.hold(false);
    expect(all.advise('Dale maíz')).toBe(true);
    expect(says()).toBe('Dale maíz');
  });

  it('una noticia que solo acompaña a unas letras grandes no se retira sin ellas', () => {
    const { all, says } = table();
    all.say(['Cae la noche', 5, 'Noche 1']);
    all.unsay('Cae la noche');
    expect(says()).toMatch(/Cae la noche/);
  });
});

describe('lo que solo sirve ahora', () => {
  it('quita un aviso corriente, y a quien esperaba, salvo con una planta camino del corazón', () => {
    const { all, says, wait } = table();
    /** What is said then, and once it goes. */
    const after = (now: boolean, alarm: boolean): string[] => {
      all.begin();
      all.say(['¡Nido abierto!', 2]);
      all.hold(true);
      // It waits, because nothing comes in while the game is stopped.
      all.say(['¡Un bancal más!', 2]);
      all.tip(`Se rehace ${String(now)} ${String(alarm)}`, 4, now, alarm);
      const then = says();
      all.hold(false);
      wait(GOES);
      return [then, says()];
    };
    expect(after(true, false)).toEqual(['', '']);
    expect(after(true, true)).toEqual(['¡Nido abierto!', '¡Un bancal más!']);
    expect(after(false, false)).toEqual(['¡Nido abierto!', '¡Un bancal más!']);
  });
});

describe('el mapa', () => {
  it('no sale en la pausa por delante de quien esperaba, ni mientras llega la cámara', () => {
    for (const word of ['', 'Noche 1']) {
      const { all, map } = table();
      all.hold(true);
      all.say(['Cae la noche', 2, word, true]);
      all.step(true, true, false);
      expect(map.cross).not.toHaveBeenCalled();
    }
    const { all, map } = table();
    all.wait(true);
    all.say(['Cae la noche', 2, '', true]);
    all.hush();
    all.say(['', 0, '', true]);
    all.step(true, true, false);
    expect(map.cross).not.toHaveBeenCalled();
  });

  it('cuando se ha ido solo deja sitio, y no vuelve', () => {
    const { all, map, says, wait, cross } = table();
    cross();
    wait(1000);
    map.isOut = false;
    all.step(true, true, false);
    wait(GOES);
    all.step(true, true, false);
    expect(map.cross).toHaveBeenCalledTimes(1);
    all.say(['Amanece', 2]);
    expect(says()).toBe('Amanece');
  });

  it('si lo quita una alarma tampoco vuelve, aunque alguien esté levantando una obra', () => {
    const { all, map, wait, cross } = table();
    cross();
    all.step(false, true, true);
    expect(map.hide).toHaveBeenCalledTimes(1);
    wait(GOES);
    all.step(true, true, false);
    expect(map.cross).toHaveBeenCalledTimes(1);
  });

  it('sin nadie que espere, se queda hasta que se va solo, sin contar el tiempo', () => {
    const { all, map, wait, cross } = table();
    cross();
    all.wait(true);
    all.wait(false);
    expect(vi.getTimerCount()).toBe(0);
    wait(9000);
    expect(map.hide).not.toHaveBeenCalled();
  });
});

it('se sabe que hay letras grandes desde que esperan su turno hasta que se van', () => {
  const { all, says, wait } = table();
  expect(all.isTitled).toBe(false);
  all.wait(true);
  all.say(['Etapa 1 de 3', 5, 'Bosque']);
  wait(9000);
  expect([says(), all.isTitled]).toEqual(['', true]);
  all.wait(false);
  wait(4900);
  expect([says(), all.isTitled]).toEqual([expect.stringMatching(/Etapa 1/), true]);
  wait(200);
  expect(all.isTitled).toBe(false);
});

it('con la partida detenida dos veces seguidas, o ninguna, a lo que se dice le queda lo mismo', () => {
  const { all, says, wait } = table();
  wait(5000);
  all.say(['Cae la noche', 5, 'Noche 1']);
  all.say(['¡Nido abierto!', 2]);
  all.hold(false);
  wait(1000);
  all.hold(true);
  wait(3000);
  all.hold(true);
  wait(3000);
  all.hold(false);
  // The largest letters are seen for 2.4 s before they give way, and the pause does not count.
  wait(1399);
  expect(says()).toMatch(/Cae la noche/);
  wait(1);
  expect(says()).toBe('');
});

it('avisa a quien mide la pantalla cada vez que algo entra, cambia de sitio o se va', () => {
  const { all, moved, map, cross } = table();
  const more = (act: () => void): boolean => {
    moved.mockClear();
    act();
    return moved.mock.calls.length > 0;
  };
  expect([more(() => all.say(['Amanece', 2])), more(() => all.fit()), more(() => all.hush())]).toEqual([
    true,
    true,
    true,
  ]);
  vi.advanceTimersByTime(GOES);
  map.cross.mockImplementationOnce(() => {
    moved.mockClear();
    return (map.isOut = true);
  });
  cross();
  expect(moved).toHaveBeenCalledTimes(1);
});
