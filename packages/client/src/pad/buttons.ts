import { INK, RAMPS } from '../art/palette.ts';
import { Growth } from '../growth/brush.ts';
import { still } from '../growth/living.ts';
import type { Action } from '../input.ts';

// What each button of the gamepad looks like among the words. By where it is, which is the same in all of them: what is
// written on it changes from one maker to another, and only those that are known by their name wear it.

/** What can be named: each one is a character that no font has, so that what is said is still plain text. */
const NAMED = [
  'south',
  'east',
  'west',
  'north',
  'leftTrigger',
  'rightTrigger',
  'leftBumper',
  'rightBumper',
  'leftStick',
  'rightStick',
  'start',
  'cross',
  'across',
  'upright',
] as const;
export type Named = (typeof NAMED)[number];
const FIRST = 0xe000;
export const signOf = (name: Named): string => String.fromCharCode(FIRST + NAMED.indexOf(name));
/** Any of them. */
export const SIGNS = new RegExp(`([${signOf(NAMED[0])}-${signOf(NAMED.at(-1)!)}])`);
export const isSign = (text: string): boolean => text.length === 1 && SIGNS.test(text);

/** For whoever listens to the page. */
const SAID: Readonly<Record<Named, string>> = {
  south: 'Botón de abajo',
  east: 'Botón de la derecha',
  west: 'Botón de la izquierda',
  north: 'Botón de arriba',
  leftTrigger: 'Gatillo izquierdo',
  rightTrigger: 'Gatillo derecho',
  leftBumper: 'Botón superior izquierdo',
  rightBumper: 'Botón superior derecho',
  leftStick: 'Palanca izquierda',
  rightStick: 'Palanca derecha',
  start: 'Botón de pausa',
  cross: 'Cruceta',
  across: 'Cruceta, a los lados',
  upright: 'Cruceta, arriba y abajo',
};

/** What each action is called with a gamepad. Without a line here, it still has only its key. */
const NAMES: Readonly<Partial<Record<Action, Named | null>>> = {
  // The four of them are one stick: see the page of the controls.
  up: 'leftStick',
  left: null,
  down: null,
  right: null,
  fire: 'rightTrigger',
  use: 'leftTrigger',
  dash: 'leftBumper',
  interact: 'south',
  upgrade: 'north',
  ready: 'west',
  choose: 'rightBumper',
  pause: 'start',
};
/** Null: as with the keyboard. */
export function nameOnPad(action: Action): string | null {
  const name = NAMES[action];
  return name === undefined ? null : name === null ? '' : signOf(name);
}

/** Whose they are, by what is written on their buttons. `any`: nobody knows, and only their place is drawn. */
export type Family = 'any' | 'sony' | 'microsoft' | 'nintendo';
/** The number of each maker, as Chrome writes it ("Vendor: 054c") and as Firefox and Safari do ("054c-09cc-"). */
const MAKERS: readonly (readonly [RegExp, Family])[] = [
  [/054c|playstation|dualshock|dualsense/i, 'sony'],
  // Those of Valve have the same letters in the same places.
  [/045e|28de|x-?box|xinput/i, 'microsoft'],
  [/057e|nintendo|joy-con/i, 'nintendo'],
];
export const familyOf = (id: string): Family => MAKERS.find(([looks]) => looks.test(id))?.[1] ?? 'any';

const { linen, root } = RAMPS;
const [SHADE, OFF, FACE, LIT] = [root[0], linen[1], linen[3], linen[4]];
/** The other three around the one that is pressed: seen on the purple of the menus and on the green of a leaf, without being taken for it. */
const OTHERS = linen[2];

/** Each letter, in three columns. */
const LETTERS: Readonly<Record<string, string>> = {
  A: '.#. #.# ### #.# #.#',
  B: '##. #.# ##. #.# ##.',
  L: '#.. #.. #.. #.. ###',
  R: '##. #.# ##. #.# #.#',
  T: '### .#. .#. .#. .#.',
  X: '#.# #.# .#. #.# #.#',
  Y: '#.# #.# .#. .#. .#.',
  Z: '### ..# .#. #.. ###',
  1: '.#. ##. .#. .#. ###',
  2: '##. ..# .#. #.. ###',
};
const SHAPES: Readonly<Record<string, string>> = {
  south: '#...# .#.#. ..#.. .#.#. #...#',
  east: '.###. #...# #...# #...# .###.',
  west: '##### #...# #...# #...# #####',
  north: '...#... ..#.#.. ..#.#.. .#...#. .#...#. #######',
};
type Face = 'south' | 'east' | 'west' | 'north';
type Shoulder = 'leftTrigger' | 'rightTrigger' | 'leftBumper' | 'rightBumper';
const FACES: Readonly<Record<'microsoft' | 'nintendo', Readonly<Record<Face, string>>>> = {
  microsoft: { south: 'A', east: 'B', west: 'X', north: 'Y' },
  nintendo: { south: 'B', east: 'A', west: 'Y', north: 'X' },
};
const SHOULDERS: Readonly<Record<Family, Readonly<Record<Shoulder, string>>>> = {
  any: { leftTrigger: 'L', rightTrigger: 'R', leftBumper: 'L', rightBumper: 'R' },
  sony: { leftTrigger: 'L2', rightTrigger: 'R2', leftBumper: 'L1', rightBumper: 'R1' },
  microsoft: { leftTrigger: 'LT', rightTrigger: 'RT', leftBumper: 'LB', rightBumper: 'RB' },
  nintendo: { leftTrigger: 'ZL', rightTrigger: 'ZR', leftBumper: 'L', rightBumper: 'R' },
};

const fill = (on: Growth, x: number, y: number, wide: number, high: number, color: string): void => {
  for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) on.dot(x + i, y + j, color);
};
function print(on: Growth, rows: string, x: number, y: number): void {
  rows.split(' ').forEach((row, j) => Array.from(row).forEach((one, i) => one === '#' && on.dot(x + i, y + j, INK)));
}
function spell(on: Growth, word: string, x: number, y: number): void {
  Array.from(word).forEach((letter, i) => print(on, LETTERS[letter], x + 4 * i, y));
}
const isFace = (name: Named): name is Face => name in FACES.nintendo;
const isShoulder = (name: Named): name is Shoulder => name in SHOULDERS.any;

/** Where each of the four is, from the middle. */
const AROUND = { south: [0, 5], east: [5, 0], west: [-5, 0], north: [0, -5] } as const;
/** The four of them, with that one lit. */
function place(name: Face): Growth {
  const on = new Growth(17, 17);
  for (const [dx, dy] of Object.values(AROUND)) on.disc(8 + dx, 8 + dy, 3, INK);
  for (const [dx, dy] of Object.values(AROUND)) on.disc(8 + dx, 8 + dy, 2, OTHERS);
  const [x, y] = AROUND[name];
  on.disc(8 + x, 8 + y, 3, INK);
  on.disc(8 + x, 8 + y, 2.3, LIT);
  return on;
}
function round(name: Face, family: Exclude<Family, 'any'>): Growth {
  const on = new Growth(15, 16);
  on.disc(7, 8, 7, INK);
  on.disc(7, 7, 7, INK);
  on.disc(7, 8, 6, SHADE);
  on.disc(7, 7, 6, FACE);
  fill(on, 5, 1, 5, 1, LIT);
  if (family !== 'sony') spell(on, FACES[family][name], 6, 5);
  else if (name === 'north') print(on, SHAPES.north, 4, 3);
  else print(on, SHAPES[name], 5, 5);
  return on;
}
/** Seen from the front: the trigger is the tall one, and each one falls to its side. */
function shoulder(name: Shoulder, family: Family): Growth {
  const word = SHOULDERS[family][name],
    isTall = name.endsWith('Trigger'),
    isRight = name.startsWith('right');
  const wide = word.length > 1 ? 15 : 13,
    top = isTall ? 1 : 4;
  const on = new Growth(wide + 2, 15);
  const row = (y: number, from: number, more: number, color: string): void => {
    const cut = Math.max(0, (isTall ? 4 : 3) - (from - top));
    fill(on, 1 - more + (isRight ? 0 : cut), y, wide + 2 * more - cut, 1, color);
  };
  for (let y = top - 1; y <= 14; y++) row(y, Math.max(top, y), 1, INK);
  for (let y = top; y <= 13; y++) row(y, y, 0, y === top ? LIT : y > 11 ? SHADE : FACE);
  spell(on, word, 1 + ((wide - 4 * word.length + 1) >> 1), 6);
  return on;
}
function stick(letter: string): Growth {
  const on = new Growth(17, 17);
  on.disc(8, 8, 8, INK);
  on.disc(8, 8, 7, OFF);
  on.disc(8, 9, 5, INK);
  on.disc(8, 8, 5, FACE);
  spell(on, letter, 7, 6);
  return on;
}
function cross(across: boolean, upright: boolean): Growth {
  const on = new Growth(17, 17);
  fill(on, 5, 0, 7, 17, INK);
  fill(on, 0, 5, 17, 7, INK);
  fill(on, 6, 1, 5, 15, upright ? LIT : OFF);
  fill(on, 1, 6, 15, 5, across ? LIT : OFF);
  fill(on, 6, 6, 5, 5, OFF);
  return on;
}
function start(): Growth {
  const on = new Growth(17, 13);
  fill(on, 1, 0, 15, 13, INK);
  fill(on, 0, 1, 17, 11, INK);
  fill(on, 1, 2, 15, 9, SHADE);
  fill(on, 1, 1, 15, 9, FACE);
  for (const y of [3, 5, 7]) fill(on, 5, y, 7, 1, INK);
  return on;
}
/** One of them, as the gamepads of that family have it. */
export function drawingOf(name: Named, family: Family): Growth {
  if (isFace(name)) return family === 'any' ? place(name) : round(name, family);
  if (isShoulder(name)) return shoulder(name, family);
  if (name === 'start') return start();
  if (name === 'leftStick' || name === 'rightStick') return stick(name === 'leftStick' ? 'L' : 'R');
  return cross(name !== 'upright', name !== 'across');
}

const painted = new Map<string, { url: string; wide: number; high: number }>();
function pictureOf(name: Named, family: Family): { url: string; wide: number; high: number } {
  const key = `${family} ${name}`;
  let picture = painted.get(key);
  if (!picture) {
    const drawing = drawingOf(name, family);
    picture = { url: `url(${still(drawing).toDataURL()})`, wide: drawing.width, high: drawing.height };
    painted.set(key, picture);
  }
  return picture;
}

/** The ones that pad.css puts by itself, without any words. */
export function dress(el: HTMLElement, family: Family): void {
  for (const name of ['south', 'leftTrigger', 'rightBumper'] as const) {
    const { url, wide, high } = pictureOf(name, family);
    el.style.setProperty(`--${name}`, url);
    el.style.setProperty(`--${name}-wide`, String(wide));
    el.style.setProperty(`--${name}-high`, String(high));
  }
}

function draw(sign: HTMLElement, name: Named, family: Family): void {
  const { url, wide, high } = pictureOf(name, family);
  sign.style.setProperty('--sign', url);
  sign.style.setProperty('--w', String(wide));
  sign.style.setProperty('--h', String(high));
}
const nameOfSign = (sign: string): Named => NAMED[sign.charCodeAt(0) - FIRST];
/** All those that are on the page, for whoever changes to a gamepad with others. */
export function redraw(family: Family): void {
  for (const sign of document.querySelectorAll<HTMLElement>('.sign')) draw(sign, nameOfSign(sign.textContent), family);
}

/** Puts `text` in `el`, with the drawing of each button over its sign. What `el` says, as text, is still `text`. */
export function writeWith(family: Family, el: Element, text: string): void {
  if (!SIGNS.test(text)) {
    el.textContent = text;
    return;
  }
  el.replaceChildren(
    ...text
      .split(SIGNS)
      .filter((part) => part !== '')
      .map((part) => {
        if (!isSign(part)) return part;
        const name = nameOfSign(part),
          sign = document.createElement('i');
        sign.className = 'sign';
        sign.role = 'img';
        sign.ariaLabel = SAID[name];
        sign.textContent = part;
        draw(sign, name, family);
        return sign;
      }),
  );
}
