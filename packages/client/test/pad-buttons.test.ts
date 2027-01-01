import { expect, it } from 'vitest';
import type { Growth } from '../src/growth/brush.ts';
import { KEYS, type Action } from '../src/input.ts';
import { drawingOf, familyOf, isSign, nameOnPad, signOf, type Family } from '../src/pad/buttons.ts';

it('conoce de quién es el mando por su número, como lo escribe cada navegador', () => {
  const ids = [
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'sony'],
    ['054c-09cc-Wireless Controller', 'sony'],
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'microsoft'],
    ['045e-0b13-Xbox Wireless Controller', 'microsoft'],
    ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'nintendo'],
    ['USB Gamepad (Vendor: 0079 Product: 0006)', 'any'],
    ['', 'any'],
  ] as const;
  expect(ids.map(([id]) => familyOf(id))).toEqual(ids.map(([, family]) => family));
});

it('cada acción de la partida tiene su botón, salvo las que se hacen en un menú', () => {
  const without = (Object.keys(KEYS) as Action[]).filter((action) => nameOnPad(action) === null);
  expect(without).toEqual(['mute', 'volume']);
  // The four ways of walking are one stick, which is said once.
  expect((['up', 'left', 'down', 'right'] as const).map(nameOnPad).join('')).toBe(signOf('leftStick'));
  expect(isSign(nameOnPad('fire')!)).toBe(true);
});

it('ningún dibujo se confunde con otro de su familia', () => {
  const names = ['south', 'east', 'west', 'north', 'leftTrigger', 'rightTrigger', 'leftBumper', 'rightBumper'] as const;
  const others = ['leftStick', 'rightStick', 'start', 'cross', 'across', 'upright'] as const;
  const pixels = ({ width, pixels }: Growth): string => `${width}:${pixels.join()}`;
  for (const family of ['any', 'sony', 'microsoft', 'nintendo'] satisfies Family[]) {
    const drawn = [...names, ...others].map((name) => pixels(drawingOf(name, family)));
    expect({ family, drawn: new Set(drawn).size }).toEqual({ family, drawn: drawn.length });
  }
});

it('el mismo botón se dibuja como lo lleva cada marca, y sin marca, por su sitio', () => {
  const drawn = (['any', 'sony', 'microsoft', 'nintendo'] as const).map((family) =>
    drawingOf('south', family).pixels.join(),
  );
  expect(new Set(drawn).size).toBe(4);
  // The letters change places between two of them.
  expect(drawn[2]).toBe(drawingOf('east', 'nintendo').pixels.join());
});
