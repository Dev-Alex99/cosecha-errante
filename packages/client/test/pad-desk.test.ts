import { Btn } from '@ce/shared';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Controls, Intent } from '../src/input.ts';
import { keyName, nameWith } from '../src/input.ts';
import { Pad } from '../src/pad/pads.ts';
import { startPads, type Desk } from '../src/pad/start.ts';
import { writeBy } from '../src/page.ts';
import { El, fire, pageWith } from './pad-page.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));
const sight = { at: null as [number, number] | null };
vi.mock('../src/pad/sight.ts', () => ({
  Sight: class {
    put(x: number, y: number): void {
      sight.at = [Math.round(x), Math.round(y)];
    }
    hide(): void {
      sight.at = null;
    }
  },
}));

const button = (id: string, top: number, left = 0): El => new El('button', { id, rect: [left, top, 100, 20] });

/** The page, a game that goes on in it and a gamepad that somebody has just picked up. */
function desk({ alone = true, plays = true } = {}) {
  const cards = new El('div', { id: 'cards', hidden: true }, [button('first', 600), button('second', 600, 120)]);
  const menu = new El('div', { id: 'menu', hidden: plays }, [
    button('solo', 100),
    button('create', 140),
    button('join', 180),
    new El('input', { id: 'code', rect: [120, 180, 100, 20] }),
    new El('input', { id: 'name', rect: [120, 220, 100, 20] }),
  ]);
  const lobby = new El('dialog', { id: 'lobby' }, [button('go', 300), button('leave', 300, 120)]),
    pause = new El('dialog', { id: 'pause' }, [button('resume', 100), button('pauseVolume', 140), button('out', 180)]),
    volume = new El('dialog', { id: 'volume' }, [
      new El('input', { id: 'music', type: 'range', value: '5', rect: [0, 100, 100, 20] }),
      new El('input', { id: 'effects', type: 'range', value: '5', rect: [0, 140, 100, 20] }),
    ]),
    keys = new El('dialog', { id: 'keys' }, [new El('dl')]);
  const body = new El('body', { id: 'body' }, [menu, cards, lobby, pause, volume, keys]);
  const page = pageWith(body);

  const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }));
  const plastic = { id: 'one', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons };
  const all: unknown[] = [plastic];
  vi.stubGlobal('navigator', { getGamepads: () => all });

  /** Where the mouse was left. */
  const mouse = { ax: -500, ay: -500 };
  const controls = { enabled: plays, also: new Set() as Controls['also'], turn: vi.fn<(steps: number) => void>() };
  const drawn = { x: 10, y: 20, aim: Math.PI / 2 };
  const session = { controls, game: { drawn }, link: { waits: alone } };
  const prologue = { isTold: false };
  startPads({ view: {}, prologue, session: () => session, woken: plastic } as unknown as Desk);
  page.pass();

  const hold = (button: number, value: number): void => {
    buttons[button] = { value, pressed: value > 0 };
    page.pass();
  };
  const tap = (...all: number[]): void => {
    for (const one of all) for (const value of [1, 0]) hold(one, value);
  };
  return {
    page,
    body,
    cards,
    menu,
    lobby,
    pause,
    volume,
    controls,
    prologue,
    drawn,
    hold,
    tap,
    sticks: (...axes: number[]): void => {
      plastic.axes = axes;
      page.pass();
    },
    unplug: (): void => {
      all[0] = null;
      page.pass();
    },
    /** The keys that the game has heard, as if somebody had pressed them. */
    typed: (): string[] => body.told.splice(0),
    /** What the game would send now. */
    ask: (): Intent => {
      const intent = { mx: 0, my: 0, ...mouse, buttons: 0, crop: 0 };
      for (const also of controls.also) also(intent, drawn);
      return intent;
    },
    /** As the game does: with one of them open it does not listen. */
    opens: (dialog: El): void => {
      dialog.open = true;
      controls.enabled = false;
    },
  };
}
const isOn = (body: El): boolean => body.classList.contains('pad');

beforeEach(() => void (sight.at = null));
afterEach(() => {
  nameWith(() => null);
  writeBy(null);
});

it('cada botón de la partida que no va en la orden hace lo de su tecla', () => {
  const { tap, typed, controls } = desk();
  tap(Pad.North, Pad.West, Pad.Start);
  expect(typed()).toEqual(['KeyQ', 'KeyR', 'Escape']);
  tap(Pad.RightBumper, Pad.Right, Pad.Left);
  expect(controls.turn.mock.calls).toEqual([[1], [1], [-1]]);
});

it('con las cartas abiertas se eligen o se cierran, y lo demás sigue siendo de la partida', () => {
  const { tap, typed, cards, ask, page } = desk();
  tap(Pad.Select);
  Object.assign(cards, { hidden: false }).dataset['hand'] = '1';
  page.pass();
  const pointed = (): string[] => cards.querySelectorAll('.pointed').map(({ id }) => id);
  expect(pointed()).toEqual(['first']);
  tap(Pad.Left);
  expect(pointed()).toEqual(['first']);
  tap(Pad.Right, Pad.Right);
  expect(pointed()).toEqual(['second']);
  tap(Pad.South);
  expect([typed(), ask().buttons]).toEqual([['Digit2'], 0]);
  tap(Pad.East);
  expect([typed(), ask().buttons]).toEqual([['Escape'], 0]);
  tap(Pad.RightTrigger);
  expect([typed(), ask().buttons]).toEqual([[], Btn.Fire]);
  cards.hidden = true;
  page.pass();
  expect(pointed()).toEqual([]);
  tap(Pad.East);
  expect([typed(), ask().buttons]).toEqual([[], Btn.Dash]);
});

it('perder el que se usa pausa a quien juega solo, también con las cartas abiertas, y a una sala no', () => {
  const alone = desk();
  alone.tap(Pad.Select);
  alone.unplug();
  expect([alone.typed(), isOn(alone.body)]).toEqual([['Escape'], false]);
  const choosing = desk();
  choosing.cards.hidden = false;
  choosing.tap(Pad.Select);
  choosing.unplug();
  expect(choosing.typed()).toEqual(['Escape', 'Escape']);
  const room = desk({ alone: false });
  room.tap(Pad.Select);
  room.sticks(1, 0, 0, 0);
  expect(room.ask().mx).toBe(127);
  room.unplug();
  expect([room.typed(), room.ask().mx, isOn(room.body)]).toEqual([[], 0, false]);
});

it('si se duerme el que está en la mesa mientras alguien juega con el teclado, la partida sigue', () => {
  const { tap, unplug, typed, body } = desk();
  tap(Pad.Select);
  fire('keydown');
  expect(isOn(body)).toBe(false);
  unplug();
  expect(typed()).toEqual([]);
});

it('lo que estaba pulsado al abrirse un menú no sigue al cerrarlo', () => {
  const { hold, ask, opens, pause, controls, page } = desk();
  hold(Pad.RightTrigger, 1);
  expect(ask().buttons).toBe(Btn.Fire);
  opens(pause);
  page.pass();
  Object.assign(pause, { open: false });
  controls.enabled = true;
  page.pass(3);
  expect(ask().buttons).toBe(0);
  hold(Pad.RightTrigger, 0);
  hold(Pad.RightTrigger, 1);
  expect(ask().buttons).toBe(Btn.Fire);
});

it('con la pestaña oculta se suelta todo, sin esperar a otro cuadro', () => {
  const { hold, sticks, ask, page } = desk();
  sticks(1, 0, 0, 0);
  hold(Pad.RightTrigger, 1);
  expect(ask()).toMatchObject({ mx: 127, buttons: Btn.Fire });
  fire('visibilitychange');
  expect(ask()).toMatchObject({ mx: 127, buttons: Btn.Fire });
  page.document.hidden = true;
  fire('visibilitychange');
  expect(ask()).toMatchObject({ mx: 0, buttons: 0 });
  page.document.hidden = false;
  page.pass(3);
  expect(ask()).toMatchObject({ mx: 127, buttons: 0 });
});

it('sin haber movido una palanca apunta hacia donde mira el granjero, con su mira, y no adonde quedó el ratón', () => {
  const { tap, sticks, ask, drawn, page, body } = desk();
  expect([ask().ax, sight.at]).toEqual([-500, null]);
  tap(Pad.RightTrigger);
  expect([ask(), sight.at]).toMatchObject([{ ax: 10, ay: 190 }, [10, 190]]);
  // It is where they looked when they took it: what is aimed afterwards does not follow itself.
  drawn.aim = 0;
  page.pass();
  expect(ask()).toMatchObject({ ax: 10, ay: 190 });
  sticks(0, 0, -1, 0);
  expect([ask(), sight.at]).toMatchObject([{ ax: -160, ay: 20 }, [-160, 20]]);
  // With the mouse meanwhile, they look somewhere else.
  fire('wheel');
  page.pass();
  expect([isOn(body), ask().ax, sight.at]).toEqual([false, -500, null]);
  sticks(0, 0, 0, 0);
  tap(Pad.RightTrigger);
  expect(ask()).toMatchObject({ ax: 180, ay: 20 });
});

it('un ratón que tiembla en la mesa no cuenta, y el que alguien coge sí', () => {
  const { tap, body } = desk();
  tap(Pad.Select);
  expect(keyName('interact')).not.toBe('E');
  const move = (timeStamp: number, movementX: number, more = {}): void =>
    fire('pointermove', { timeStamp, movementX, movementY: 0, ...more });
  for (let i = 0; i < 20; i++) move(i * 400, i % 2 ? 2 : -2);
  move(9000, 50, { isTrusted: false });
  expect(isOn(body)).toBe(true);
  for (let i = 0; i < 4; i++) move(10_000 + i * 16, -2);
  expect([isOn(body), keyName('interact')]).toEqual([false, 'E']);
});

it('la palanca que ya estaba inclinada al abrirse un menú no elige nada hasta que vuelve al centro', () => {
  const { sticks, tap, opens, pause, volume, page } = desk();
  sticks(0, 1, 0, 0);
  opens(pause);
  page.pass(120);
  expect(page.focused).toBe('resume');
  // Nor does one that comes only halfway back.
  sticks(0, 0.5, 0, 0);
  sticks(0, 1, 0, 0);
  expect(page.focused).toBe('resume');
  sticks(0, 0, 0, 0);
  sticks(0, 1, 0, 0);
  expect(page.focused).toBe('pauseVolume');
  // The same in a page that opens over it.
  volume.open = true;
  page.pass(120);
  expect(page.focused).toBe('music');
  // The cross is always somebody's thumb.
  tap(Pad.Down);
  expect(page.focused).toBe('effects');
});

it('una palanca que se mantiene sigue por sí sola, y se para al soltarla', () => {
  const { sticks, tap, page } = desk({ plays: false });
  tap(Pad.Select);
  expect(page.focused).toBe('solo');
  sticks(0, 1, 0, 0);
  expect(page.focused).toBe('create');
  page.pass(20);
  expect(page.focused).toBe('create');
  page.pass(6);
  expect(page.focused).toBe('join');
  sticks(0, 0, 0, 0);
  sticks(0, -1, 0, 0);
  sticks(0, 0, 0, 0);
  page.pass(60);
  expect(page.focused).toBe('create');
});

it('el botón de volver cierra la pausa, y Start también, pero a las demás páginas solo el de volver', () => {
  const { opens, tap, pause, volume, page, typed } = desk();
  for (const button of [Pad.East, Pad.Start]) {
    opens(pause);
    page.pass();
    tap(button);
    expect(pause.open).toBe(false);
  }
  opens(volume);
  page.pass();
  tap(Pad.Start);
  expect(volume.open).toBe(true);
  tap(Pad.East);
  expect([volume.open, typed()]).toEqual([false, []]);
});

it('en la sala, el de volver señala «Salir» y no sale', () => {
  const { opens, tap, lobby, page } = desk();
  opens(lobby);
  tap(Pad.Select);
  expect(page.focused).toBe('go');
  tap(Pad.East);
  expect([page.focused, lobby.open]).toEqual(['leave', true]);
  tap(Pad.South);
  expect(lobby.querySelector('#leave')!.told).toEqual(['click']);
});

it('a «Cambiar» se llega desde encima y desde debajo de su línea, aunque esté en un extremo', () => {
  const { opens, tap, lobby, page } = desk();
  lobby.replaceChildren(
    button('copy', 100),
    new El('div', { id: 'going', rect: [0, 150, 560, 60] }, [button('whoOpen', 155, 420)]),
    button('normal', 240),
  );
  opens(lobby);
  lobby.querySelector('#normal')!.focus();
  tap(Pad.Up);
  expect(page.focused).toBe('whoOpen');
  tap(Pad.Up);
  expect(page.focused).toBe('copy');
  tap(Pad.Down);
  expect(page.focused).toBe('whoOpen');
});

it('al bajar a la fila de «Zarpar» se llega a él, aunque «Salir» quede más cerca', () => {
  const { opens, tap, lobby, page } = desk();
  const go = new El('button', { id: 'sail', rect: [0, 400, 100, 20], autofocus: true });
  lobby.replaceChildren(
    new El('input', { id: 'high', rect: [300, 340, 100, 20] }),
    new El('div', {}, [go, button('away', 400, 120)]),
  );
  opens(lobby);
  lobby.querySelector('#high')!.focus();
  tap(Pad.Down);
  expect(page.focused).toBe('sail');
  // Inside it, each one is where it is.
  tap(Pad.Right);
  expect(page.focused).toBe('away');
  tap(Pad.Left, Pad.Right, Pad.Up);
  expect(page.focused).toBe('high');
});

it('un volumen se mueve a los lados y se deja arriba o abajo', () => {
  const { opens, tap, volume, page } = desk();
  opens(volume);
  tap(Pad.Select);
  const music = volume.querySelector('#music')!;
  tap(Pad.Right, Pad.Right, Pad.Left);
  expect([music.value, page.focused]).toEqual(['6', 'music']);
  // Whoever listens to it hears each one.
  expect(music.told).toEqual(['input', 'change', 'input', 'change', 'input', 'change']);
  tap(Pad.South);
  expect(music.told).not.toContain('click');
  tap(Pad.Down);
  expect([music.value, page.focused]).toEqual(['6', 'effects']);
});

it('en la ruleta, el de volver borra de una en una y, sin nada que borrar, sale', () => {
  const { tap, menu, page } = desk({ plays: false });
  tap(Pad.Select, Pad.Down, Pad.Down);
  expect(page.focused).toBe('join');
  // Without a code there is nowhere to go.
  tap(Pad.South);
  const code = menu.querySelector('#code')!,
    isOpen = (): boolean => menu.querySelector('.wheel') !== null;
  expect([page.focused, isOpen()]).toEqual(['code', true]);
  tap(Pad.Down, Pad.Right, Pad.Up, Pad.Right, Pad.Down, Pad.Down);
  expect(code.value).toBe('A9B');
  tap(Pad.East);
  expect(code.value).toBe('A9');
  tap(Pad.Left, Pad.Left, Pad.East);
  expect(code.value).toBe('9');
  tap(Pad.East);
  expect([code.value, isOpen()]).toEqual(['', true]);
  tap(Pad.East);
  expect([isOpen(), page.focused]).toEqual([false, 'code']);
  tap(Pad.South, Pad.Down, Pad.South);
  expect([code.value, isOpen(), menu.querySelector('#join')!.told]).toEqual(['A', false, ['click']]);
});

it('mientras se cuenta cómo acaba el viaje, y mientras sale su árbol, ningún botón empieza otra partida', () => {
  const { opens, tap, lobby, typed, page } = desk();
  opens(lobby);
  page.pass();
  const again = lobby.querySelector('#go')!;
  for (const scene of ['filmed', 'told']) {
    lobby.className = scene;
    tap(Pad.South);
    expect([typed(), again.told]).toEqual([['Space'], []]);
  }
  lobby.classList.add('ready');
  // As the game does, which points at it.
  again.focus();
  tap(Pad.South);
  expect([typed(), again.told]).toEqual([[], ['click']]);
});

it('mientras se cuenta la escena, cualquier botón la salta y no hace nada más', () => {
  const { tap, prologue, typed, menu, page } = desk({ plays: false });
  prologue.isTold = true;
  tap(Pad.South);
  expect(typed()).toEqual(['Space']);
  expect(menu.querySelector('#solo')!.told).toEqual([]);
  prologue.isTold = false;
  page.pass();
  expect(page.focused).toBe('solo');
});
