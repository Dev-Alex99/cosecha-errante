import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Prologue, isNew, type Film } from '../src/prologue.ts';
import type { View } from '../src/render/view.ts';

class Key extends Event {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  constructor(key: string, held: string) {
    super('keydown', { cancelable: true });
    this.key = key;
    this.ctrlKey = held === 'Control';
    this.metaKey = held === 'Meta';
    this.altKey = held === 'Alt';
  }
}

let kept: Map<string, string>, page: EventTarget, body: { dataset: Record<string, string> };
/** What has failed, as the page tells it. */
let told: unknown[];
beforeEach(() => {
  kept = new Map();
  page = new EventTarget();
  body = { dataset: {} };
  vi.stubGlobal('document', { body });
  vi.stubGlobal('KeyboardEvent', Key);
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  vi.stubGlobal('reportError', (cause: unknown) => void told.push(cause));
  told = [];
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      kept.set(key, value);
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

/** The scene, which here only counts its frames until it has had `lasts` of them. */
function scene(lasts = Infinity) {
  const view = { look: null as object | null, render: vi.fn<() => void>(), show: vi.fn<(film: null) => void>() };
  const counts = { frames: 0, closed: 0 };
  const film: Film = {
    frame: () => ++counts.frames <= lasts,
    takes: (e) => e instanceof Key && e.key === 'm',
    close: () => {
      counts.closed++;
    },
  };
  return { view, counts, film, prologue: new Prologue(view as unknown as View) };
}
/** Whether the page keeps for itself what is pressed. */
function press(key: string, held = ''): boolean {
  const event = new Key(key, held);
  page.dispatchEvent(event);
  return event.defaultPrevented;
}
const settle = (): Promise<void> => new Promise((resolve) => void setTimeout(resolve));

describe('la llamada a la escena de entrada', () => {
  it('se cuenta una vez: quien vuelve ya no es nuevo', async () => {
    const { prologue, film, counts } = scene(2);
    expect(isNew()).toBe(true);
    prologue.tell(() => Promise.resolve(film));
    expect(body.dataset).toEqual({ entrance: 'waits' });
    await settle();
    expect(body.dataset).toEqual({ entrance: '' });
    expect([prologue.frame(0.1), prologue.frame(0.1), prologue.frame(0.1)]).toEqual([true, true, false]);
    expect([counts.closed, isNew(), body.dataset, prologue.frame(0.1)]).toEqual([1, false, {}, false]);
  });

  it('si el navegador no deja guardar nada, se cuenta igual', () => {
    const refuse = (): never => {
      throw new DOMException('', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    const { prologue } = scene();
    expect(isNew()).toBe(true);
    prologue.tell(() => new Promise(() => {}));
    press('a');
    expect(prologue.isTold).toBe(false);
  });

  it.each([
    ['una letra', () => press('a')],
    ['la barra', () => press(' ')],
    ['Escape', () => press('Escape')],
    ['un clic o un toque', () => page.dispatchEvent(new Event('pointerdown'))],
  ])('la salta %s, también antes de que llegue, y lo que llega después no se ve', async (_, does) => {
    const { prologue, film, counts, view } = scene();
    let give = (_film: Film): void => {};
    prologue.tell(() => new Promise((resolve) => (give = resolve)));
    expect([prologue.frame(0.1), view.render.mock.calls.length, view.look === null]).toEqual([true, 1, false]);
    does();
    expect([prologue.isTold, prologue.frame(0.1), view.look, isNew()]).toEqual([false, false, null, false]);
    give(film);
    await settle();
    // It lets go of what it had already taken.
    expect(counts).toEqual({ frames: 0, closed: 1 });
  });

  it('a la mitad deja todo como estaba, y la segunda tecla ya es del menú', async () => {
    const { prologue, film, counts, view } = scene();
    prologue.tell(() => Promise.resolve(film));
    await settle();
    prologue.frame(0.1);
    expect([press('a'), press('a')]).toEqual([true, false]);
    expect([counts.closed, view.look, body.dataset]).toEqual([1, null, {}]);
  });

  it('no la salta lo que se pulsa para otra cosa, ni lo que es de la propia escena', async () => {
    const { prologue, film } = scene();
    prologue.tell(() => Promise.resolve(film));
    await settle();
    const others = ['Shift', 'Alt', 'Meta', 'Tab', 'AudioVolumeUp', 'F5'];
    expect(others.filter((key) => press(key))).toEqual([]);
    expect(['Control', 'Meta', 'Alt'].filter((held) => press('r', held))).toEqual([]);
    expect([press('m'), prologue.isTold]).toEqual([false, true]);
  });

  it('lo que la salta no hace nada más, y a un clic no se le quita lo que hace el navegador', async () => {
    const { prologue, film } = scene();
    /** Skips it with that. What else heard it, and whether the browser does nothing with it. */
    const skipWith = async (event: Event): Promise<unknown[]> => {
      prologue.tell(() => Promise.resolve(film));
      await settle();
      const others = vi.fn<() => void>();
      page.addEventListener(event.type, others, { once: true });
      page.dispatchEvent(event);
      return [others.mock.calls.length, event.defaultPrevented, prologue.isTold];
    };
    expect(await skipWith(new Key('a', ''))).toEqual([0, true, false]);
    expect(await skipWith(new Event('pointerdown', { cancelable: true }))).toEqual([0, false, false]);
  });

  it('el clic que la salta, y el segundo de dos seguidos, no pulsan lo que aparece debajo', async () => {
    vi.useFakeTimers();
    const { prologue, film } = scene();
    const pressed = vi.fn<() => void>();
    const point = (type: string, detail = 1): void => {
      page.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { detail }));
    };
    const click = (): void => ['pointerdown', 'pointerup', 'click'].forEach((type) => point(type));
    prologue.tell(() => Promise.resolve(film));
    await vi.advanceTimersByTimeAsync(0);
    point('pointerdown');
    page.addEventListener('click', pressed);
    // However long it is held.
    await vi.advanceTimersByTimeAsync(2000);
    point('pointerup');
    point('click');
    await vi.advanceTimersByTimeAsync(120);
    click();
    expect([prologue.isTold, pressed.mock.calls.length]).toEqual([false, 0]);
    // Whoever has a keyboard does not wait.
    point('click', 0);
    expect(pressed).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(400);
    click();
    click();
    expect(pressed).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it.each(['al cerrarse', 'en un cuadro', 'al llegar'])(
    'si falla %s, hay menú igual, y el fallo se cuenta',
    async (when) => {
      const { prologue, film, view } = scene();
      const cause = new Error('roto');
      const breaks = (): never => {
        throw cause;
      };
      if (when === 'al cerrarse') film.close = breaks;
      if (when === 'en un cuadro') film.frame = breaks;
      prologue.tell(() => (when === 'al llegar' ? Promise.reject(cause) : Promise.resolve(film)));
      view.look = {};
      await settle();
      if (when === 'al cerrarse') press('a');
      expect(prologue.frame(0.1)).toBe(false);
      expect([prologue.isTold, body.dataset, view.look, told]).toEqual([false, {}, null, [cause]]);
      expect(view.show).toHaveBeenCalledWith(null);
    },
  );

  it('la segunda vez espera lo mismo que la primera', () => {
    const { prologue } = scene();
    const waits = (): number => {
      prologue.tell(() => new Promise(() => {}));
      let seconds = 0;
      while (prologue.frame(0.1)) seconds += 0.1;
      return seconds;
    };
    expect(waits()).toBeCloseTo(waits());
  });

  it('si no puede llegar o tarda demasiado, el menú, y otro día se cuenta', async () => {
    const broken = scene();
    broken.prologue.tell(() => Promise.resolve(null));
    await settle();
    expect([broken.prologue.isTold, isNew()]).toEqual([false, true]);

    const slow = scene();
    slow.prologue.tell(() => new Promise(() => {}));
    let seconds = 0;
    while (slow.prologue.frame(0.1)) seconds += 0.1;
    expect(seconds).toBeGreaterThan(5);
    expect(seconds).toBeLessThan(10);
    expect(isNew()).toBe(true);
  });
});
