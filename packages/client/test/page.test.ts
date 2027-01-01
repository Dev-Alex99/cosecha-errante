import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SCREEN_CARDS, type ScreenCard, type ScreenMoment } from '../src/entities/screen.ts';
import { enlarge, mark, onSized, turn } from '../src/page.ts';
import { Fake } from './fake.ts';

const cards = SCREEN_CARDS as Record<ScreenMoment, ScreenCard>;
const before = { ...cards };
let calm = false;
beforeEach(() => {
  calm = false;
  vi.stubGlobal('matchMedia', () => ({ matches: calm }));
});
afterEach(() => {
  Object.assign(cards, before);
  vi.unstubAllGlobals();
});

it('lo que se mueve lo dice su ficha, y nada se mueve para quien pide calma', () => {
  const animated: unknown[] = [];
  const on = { animate: (...how: unknown[]) => void animated.push(how) } as unknown as HTMLElement;
  const move = { frames: [{ opacity: 0 }], ms: 90 };
  const show = (motion: ScreenCard['motion']): number => {
    cards.denied = { sound: 'silent', motion };
    animated.length = 0;
    mark('denied', on);
    return animated.length;
  };
  expect([show(move), show('css'), show(null), show(undefined)]).toEqual([1, 0, 0, 0]);
  show(move);
  expect(animated).toEqual([[move.frames, move.ms]]);
  calm = true;
  expect(show(move)).toBe(0);
});

it('ningún movimiento quita de su sitio lo que mueve, ni esconde lo que dice', () => {
  const frames = Object.values<ScreenCard>(before).flatMap(({ motion }) =>
    motion && motion !== 'css' ? motion.frames : [],
  );
  expect(frames.length).toBeGreaterThan(10);
  // style.css centres some of them with `translate`, and a page that is not being painted stays in the first frame.
  expect(frames.filter((frame) => 'translate' in frame || 'opacity' in frame)).toEqual([]);
});

it('todo crece a la vez, y al volver a su tamaño manda otra vez la hoja de estilos', () => {
  const root = new Fake();
  vi.stubGlobal('document', { documentElement: root });
  enlarge(1);
  expect(root.values).toEqual(new Map());
  enlarge(1.5);
  expect(Object.fromEntries(root.values)).toEqual({ '--unit': '1.5px', '--px': '3px', 'font-size': '28.5px' });
  enlarge(1);
  expect(root.values).toEqual(new Map());
});

it('quien ha medido algo lo mide otra vez cuando ya ha cambiado de tamaño, también si solo cambia la ventana', () => {
  const root = new Fake(),
    seen: (string | undefined)[] = [];
  vi.stubGlobal('document', { documentElement: root });
  onSized(() => seen.push(root.values.get('--px')));
  for (const by of [1.5, 1.5, 1]) enlarge(by);
  expect(seen).toEqual(['3px', '3px', undefined]);
});

it('ceder el turno mil veces no deja nada que recoger, y cada cual vuelve cuando le toca', async () => {
  let made = 0;
  const Real = MessageChannel;
  vi.stubGlobal(
    'MessageChannel',
    class extends Real {
      constructor() {
        super();
        made++;
      }
    },
  );
  const back: number[] = [];
  await Promise.all([1, 2, 3].map((who) => turn().then(() => back.push(who))));
  for (let i = 0; i < 1000; i++) await turn();
  expect({ back, made }).toEqual({ back: [1, 2, 3], made: 1 });
});
