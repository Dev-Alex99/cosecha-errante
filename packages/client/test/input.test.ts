import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Btn, USUAL_SEEDS, type CropKind } from '@ce/shared';
import { Controls, cropName, isPressed, keyName, nameWith, onNames, unname, withName } from '../src/input.ts';

/** The page without a browser. Everything happens on the surface of the game. */
function desk() {
  const page = new EventTarget(),
    surface = Object.assign(new EventTarget(), { touched: true, contains: () => surface.touched });
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  const controls = new Controls(surface as unknown as HTMLElement, (x, y) => ({ x: x / 2, y: y / 2 }));
  controls.enabled = true;
  /** Whether the page still does what it does by itself with it. */
  const send = (type: string, data: object): boolean => {
    const event = Object.assign(new Event(type, { cancelable: true }), data);
    return page.dispatchEvent(event);
  };
  const over = { touched: true, contains: () => over.touched };
  return {
    controls,
    surface,
    over,
    send,
    key: (type: 'keydown' | 'keyup', code: string) => send(type, { code }),
    pointer: (type: string, button: number, buttons: number, at = { clientX: 0, clientY: 0 }) =>
      send(type, { button, buttons, ...at }),
  };
}

let d: ReturnType<typeof desk>;
beforeEach(() => {
  d = desk();
});

it('da la intención completa, con la mira en el mundo', () => {
  d.key('keydown', 'KeyD');
  d.key('keydown', 'ArrowUp');
  d.key('keydown', `Digit${USUAL_SEEDS.length}`);
  d.pointer('pointerdown', 0, 1, { clientX: 100, clientY: -60 });
  expect(d.controls.sample()).toEqual({
    mx: 90,
    my: -90,
    ax: 50,
    ay: -30,
    buttons: Btn.Fire,
    crop: USUAL_SEEDS.at(-1),
  });
});

it('en línea recta va igual de rápido que en diagonal, y otra tecla no cambia el cultivo', () => {
  d.key('keydown', `Digit2`);
  d.key('keydown', 'KeyA');
  expect(d.controls.sample()).toMatchObject({ mx: -127, my: 0, crop: 1 });
  d.key('keyup', 'KeyA');
  d.key('keydown', 'KeyS');
  expect(d.controls.sample()).toMatchObject({ mx: 0, my: 127, crop: 1 });
});

it('las teclas de los cultivos son de las cartas mientras hay unas abiertas, y ni así cambian de cultivo al soltarlas tarde', () => {
  const chosen: number[] = [];
  let open = true;
  d.controls.choosesElse = (choice) => {
    if (open) chosen.push(choice);
    return open;
  };
  d.key('keydown', 'Digit3');
  open = false;
  // The key is still down when the cards go away.
  d.send('keydown', { code: 'Digit3', repeat: true });
  expect([chosen, d.controls.sample().crop]).toEqual([[2], 0]);
  d.key('keydown', 'Digit2');
  expect([chosen, d.controls.sample().crop]).toEqual([[2], 1]);
});

it('las teclas y la rueda eligen entre los cultivos que lleva la bestia', () => {
  const other = 7 as CropKind;
  d.key('keydown', 'Digit2');
  d.controls.carry([0, other, 2]);
  expect(d.controls.sample().crop, 'el que tenía en la mano se ha quedado en casa').toBe(0);
  d.key('keydown', 'Digit2');
  expect(d.controls.sample().crop).toBe(other);
  const turn = (deltaY: number): number => {
    d.send('wheel', { deltaY });
    return d.controls.sample().crop;
  };
  expect([turn(1), turn(1), turn(-1), turn(-1)]).toEqual([2, 0, 2, other]);
  d.controls.carry([0, other, 2]);
  expect(d.controls.sample().crop, 'sigue en la mano').toBe(other);
  // With a card open, the wheel is the page's.
  d.controls.enabled = false;
  d.send('wheel', { deltaY: 1 });
  d.controls.enabled = true;
  expect(d.controls.sample().crop).toBe(other);
});

it('la página no se desplaza con las teclas del juego, y las demás siguen con lo suyo', () => {
  expect(['Space', 'ArrowDown', 'KeyW'].map((code) => d.key('keydown', code))).toEqual([false, false, false]);
  expect(d.key('keydown', 'Tab')).toBe(true);
});

it('pulsar un botón de la página no dispara, y mover el ratón no suelta nada', () => {
  d.surface.touched = false;
  d.pointer('pointerdown', 0, 1);
  expect(d.controls.sample().buttons).toBe(0);
  d.pointer('pointerup', 0, 0);
  d.surface.touched = true;
  d.pointer('pointerdown', 0, 1);
  d.controls.sample();
  d.pointer('pointermove', -1, 0);
  expect(d.controls.sample().buttons).toBe(Btn.Fire);
});

it('sobre las cartas el botón principal es de ellas, y el otro usa el cultivo como siempre', () => {
  d.surface.touched = false;
  const { over } = d;
  d.controls.over = over as unknown as HTMLElement;
  const buttons = (): number => {
    d.controls.sample();
    return d.controls.sample().buttons;
  };
  d.pointer('pointerdown', 0, 1);
  expect(buttons()).toBe(0);
  // The other one comes with a move, and the first one is still not for the game.
  d.pointer('pointermove', 2, 3);
  expect(buttons()).toBe(Btn.Use);
  d.pointer('pointerup', 0, 0);
  // The browser does not open its menu there either, and it does over the rest of the page.
  expect(d.send('contextmenu', {})).toBe(false);
  over.touched = false;
  expect(d.send('contextmenu', {})).toBe(true);
  d.pointer('pointerdown', 2, 2);
  expect(buttons()).toBe(0);
  // Whoever gets there shooting goes on, and stops on letting go.
  d.pointer('pointerup', 2, 0);
  d.surface.touched = true;
  d.pointer('pointerdown', 0, 1);
  d.surface.touched = false;
  over.touched = true;
  d.pointer('pointermove', -1, 1);
  expect(buttons()).toBe(Btn.Fire);
  d.pointer('pointerup', 0, 0);
  expect(buttons()).toBe(0);
  d.controls.enabled = false;
  d.pointer('pointerdown', 2, 2);
  d.controls.enabled = true;
  expect(buttons()).toBe(0);
});

it('un toque más corto que un tick no se pierde ni se repite', () => {
  d.key('keydown', 'Space');
  d.key('keyup', 'Space');
  d.pointer('pointerdown', 2, 2);
  d.pointer('pointerup', 2, 0);
  expect(d.controls.sample().buttons).toBe(Btn.Dash | Btn.Use);
  expect(d.controls.sample().buttons).toBe(0);
});

describe('el disparo no se queda pegado', () => {
  it.each([
    ['al levantar el dedo', 'pointerup', { button: 0, buttons: 0 }],
    ['si el navegador se queda con el lápiz', 'pointercancel', { button: 0, buttons: 0, pointerType: 'pen' }],
    ['si la ventana pierde el foco', 'blur', {}],
  ])('%s', (_, type, data) => {
    d.pointer('pointerdown', 0, 1);
    d.pointer('pointermove', -1, 1);
    d.controls.sample();
    expect(d.controls.sample().buttons).toBe(Btn.Fire);
    d.send(type, data);
    expect(d.controls.sample().buttons).toBe(0);
  });

  it('un dedo que se va de la pantalla no suelta el ratón', () => {
    d.pointer('pointerdown', 0, 1);
    d.controls.sample();
    d.send('pointercancel', { button: 0, buttons: 0, pointerType: 'touch' });
    expect(d.controls.sample().buttons).toBe(Btn.Fire);
  });

  it('con los dos botones del ratón a la vez, cada uno cuenta mientras está pulsado', () => {
    const buttons = (): number => {
      d.controls.sample();
      return d.controls.sample().buttons;
    };
    d.pointer('pointerdown', 0, 1);
    expect(buttons()).toBe(Btn.Fire);
    // With one down, browsers tell of the other one with a move.
    d.pointer('pointermove', 2, 3);
    expect(buttons()).toBe(Btn.Fire | Btn.Use);
    d.pointer('pointermove', 0, 2);
    expect(buttons()).toBe(Btn.Use);
    d.pointer('pointerup', 2, 0);
    expect(buttons()).toBe(0);
  });
});

it('mientras no se juega, no se hace nada, y lo pulsado entonces no sale después', () => {
  d.key('keydown', 'KeyD');
  d.controls.enabled = false;
  d.pointer('pointerdown', 0, 1);
  d.key('keydown', 'KeyE');
  expect(d.controls.sample()).toMatchObject({ mx: 0, my: 0, buttons: 0 });
  d.key('keyup', 'KeyD');
  d.controls.enabled = true;
  expect(d.controls.sample()).toMatchObject({ mx: 0, buttons: 0 });
});

it('lo pulsado justo antes de dejar de jugar no sale al volver, aunque nadie lo haya leído entretanto', () => {
  d.key('keydown', 'KeyD');
  d.key('keydown', 'Space');
  d.pointer('pointerdown', 0, 1);
  d.controls.enabled = false;
  d.controls.enabled = true;
  expect(d.controls.sample()).toMatchObject({ mx: 0, buttons: 0 });
  // Whoever still holds the key says so again, as keyboards do.
  d.key('keydown', 'KeyD');
  expect(d.controls.sample()).toMatchObject({ mx: 127, buttons: 0 });
  // To go on playing is not to start again.
  d.controls.enabled = true;
  expect(d.controls.sample().mx).toBe(127);
});

it('lo pulsado antes de ocultar la pestaña no sale al volver', () => {
  d.key('keydown', 'KeyD');
  d.key('keydown', 'Space');
  d.pointer('pointerdown', 0, 1);
  d.send('visibilitychange', {});
  expect(d.controls.sample()).toMatchObject({ mx: 0, buttons: 0 });
});

it('las pistas nombran las teclas de verdad', () => {
  expect([keyName('interact'), keyName('pause')]).toEqual(['E', 'Esc']);
  expect((['fire', 'use', 'dash'] as const).map(keyName)).toEqual(['Clic', 'Clic der.', 'Espacio']);
  expect(keyName('choose')).toMatch(/^1 2 /);
});

it('una tecla de un solo uso no cuenta si sigue pulsada ni si es del navegador: Ctrl+R recarga la página', () => {
  const press = { code: 'KeyR', repeat: false, ctrlKey: false, metaKey: false };
  expect(isPressed('ready', press)).toBe(true);
  for (const other of [{ code: 'KeyT' }, { repeat: true }, { ctrlKey: true }, { metaKey: true }])
    expect(isPressed('ready', { ...press, ...other })).toBe(false);
});

it('con un mando a la vez, todo cuenta, y los nombres son los suyos hasta que se suelta', () => {
  const at = { x: 40, y: 30 };
  d.key('keydown', 'KeyD');
  d.key('keydown', 'KeyE');
  d.controls.also.add((intent, from) => {
    intent.buttons |= Btn.Fire;
    [intent.ax, intent.ay] = [from.x + 10, from.y];
  });
  expect(d.controls.sample(at)).toMatchObject({ mx: 127, ax: 50, ay: 30, buttons: Btn.Interact | Btn.Fire });
  d.controls.turn(1);
  expect(d.controls.sample(at).crop).toBe(USUAL_SEEDS[1]);
  const names: Parameters<typeof nameWith>[0] = (action) =>
    action === 'interact' ? 'abajo' : action === 'choose' ? 'otro' : null;
  nameWith(names);
  expect([keyName('interact'), keyName('dash'), cropName(2)]).toEqual(['abajo', 'Espacio', 'otro']);
  unname(names);
  expect([keyName('interact'), cropName(2)]).toEqual(['E', '3']);
  // With the fingers it is the button that says it, and nothing goes before.
  expect(withName('interact', 'Regar')).toBe('E · Regar');
  let told = 0;
  onNames(() => told++);
  nameWith(names, true);
  nameWith(names, true);
  expect(withName('interact', 'Regar')).toBe('Regar');
  // Whoever writes them is told once, also when only that changes.
  nameWith(names);
  expect([withName('interact', 'Regar'), told]).toEqual(['abajo · Regar', 2]);
  nameWith(names, true);
  unname(() => null);
  expect(withName('interact', 'Regar')).toBe('Regar');
  unname(names);
  expect(withName('interact', 'Regar')).toBe('E · Regar');
});

it('un dedo no es un ratón: ni dispara ni mueve la mira', () => {
  d.pointer('pointerdown', 0, 1, { clientX: 100, clientY: -60 });
  d.pointer('pointerup', 0, 0, { clientX: 100, clientY: -60 });
  d.controls.sample();
  d.send('pointerdown', { button: 0, buttons: 1, clientX: 20, clientY: 20, pointerType: 'touch' });
  expect(d.controls.sample()).toMatchObject({ buttons: 0, ax: 50, ay: -30 });
});
