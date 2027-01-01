import { flowerOf, PINK } from '../growth/pieces.ts';
import { still } from '../growth/living.ts';
import { nameWith, type Controls } from '../input.ts';
import { $, writeBy } from '../page.ts';
import type { FrameData } from '../render/moment.ts';
import type { View } from '../render/view.ts';
import { dress, familyOf, nameOnPad, redraw, signOf, writeWith, type Family, type Named } from './buttons.ts';
import { Foot, type Does } from './foot.ts';
import { Hands } from './hands.ts';
import { Menus } from './menus.ts';
import { Pad, Pads } from './pads.ts';
import { Sight } from './sight.ts';

/** What it needs of the page. */
export interface Desk {
  view: View;
  /** The scene that opens the game, which any button skips. */
  prologue: { readonly isTold: boolean };
  /** The game of now, once its code is here. */
  session: () => {
    controls: Controls;
    game: { readonly drawn: Pick<FrameData, 'x' | 'y' | 'aim'> | null } | null;
    /** How it gets to the game. Null: nobody has asked for one. */
    link: { readonly waits: boolean } | null;
  } | null;
  /** As the browser told of it when somebody pressed one of its buttons for the first time. */
  woken: Gamepad;
}

const MOVES: Does[number] = ['cross', 'Moverse'],
  GOES_BACK: Does[number] = ['east', 'Volver'];
/** What the foot of each page says. */
const MENU: Does = [MOVES, ['south', 'Elegir']],
  PAGE: Does = [...MENU, GOES_BACK],
  SLIDER: Does = [MOVES, ['across', 'Cambiar'], GOES_BACK],
  CODE: Does = [
    ['upright', 'Letra'],
    ['across', 'Sitio'],
    ['south', 'Unirse'],
    ['east', 'Borrar'],
  ],
  NAME: Does = CODE.map((one) => (one[0] === 'south' ? ['south', 'Listo'] : one));

/** The page of the controls, in place of the one of the keys. */
const CONTROLS: readonly (readonly [readonly Named[], string])[] = [
  [['leftStick'], 'Moverse'],
  [['rightStick'], 'Apuntar: cuanto más se inclina, más lejos'],
  [['rightTrigger'], 'Honda'],
  [['leftTrigger'], 'Usar cultivo'],
  [['rightBumper', 'across'], 'Elegir cultivo'],
  [['south'], 'Plantar, regar, cosechar, alimentar'],
  [['north'], 'Elegir mejora'],
  [['leftBumper', 'east'], 'Esquivar'],
  [['start'], 'Pausa y salir'],
];

/** Pixels that somebody who takes the mouse moves it, without stopping for longer than those ms. */
const MOVED = 6,
  REST = 300;

/** As if somebody had pressed that key: whoever listens to it does what it has to, and it is written only once. */
function type(code: string, key = code): void {
  const on = document.activeElement ?? document.body;
  for (const kind of ['keydown', 'keyup'])
    on.dispatchEvent(new KeyboardEvent(kind, { code, key, bubbles: true, cancelable: true }));
}

/** Somebody has picked up a gamepad. From now on all that the page has can be done with it. */
export function startPads({ view, prologue, session, woken }: Desk): void {
  const pads = new Pads({ press, touch: () => use(true), unknown, lost }),
    hands = new Hands(pads),
    menus = new Menus();
  let family: Family = 'any',
    /** Whether the last thing that somebody has touched is the gamepad. */
    isOn = false;
  const write = (el: Element, text: string): void => writeWith(family, el, text);
  const foot = new Foot(write);
  let sight: Sight | null = null;
  const body = document.body,
    [lobby, volume, cards] = ['#lobby', '#volume', '#cards'].map((sel) => $(sel)) as [
      HTMLDialogElement,
      HTMLDialogElement,
      HTMLElement,
    ];
  // In place of the line that the browser draws around what has the focus.
  body.style.setProperty('--bud', `url(${still(flowerOf(5, PINK, 5)).toDataURL()})`);

  const isPlaying = (): boolean => (session()?.controls.enabled ?? false) && !volume.open;
  /**
   * A scene is being told, or the tree of the end is still coming out: what is pressed is for that, as with the keys. See
   * prologue.ts, epilogue/stage.ts and growth/end.ts.
   */
  const isTelling = (): boolean => prologue.isTold || (lobby.open && lobby.matches('.filmed, .told:not(.ready)'));

  const controls = document.createElement('dl');
  controls.className = 'keys onPad';
  controls.append(
    ...CONTROLS.map(([names, does]) => {
      const one = document.createElement('div'),
        buttons = document.createElement('dt'),
        says = document.createElement('dd');
      write(buttons, names.map(signOf).join(''));
      says.textContent = does;
      one.append(buttons, says);
      return one;
    }),
  );
  $('#keys dl').after(controls);

  function use(on: boolean): void {
    const mine = on ? familyOf(pads.id) : family;
    if (on === isOn && mine === family) return;
    if (mine !== family) {
      family = mine;
      redraw(family);
      foot.forget();
    }
    dress(body, family);
    const changes = on !== isOn;
    isOn = on;
    if (changes) {
      body.classList.toggle('pad', on);
      nameWith(on ? nameOnPad : null);
      writeBy(on ? write : null);
      hands.forget();
      if (on) point(document.activeElement);
      else {
        menus.leave();
        foot.show(null, null);
      }
    }
  }

  let pointed: Element | null = null;
  function point(at: Element | null): void {
    pointed?.classList.remove('pointed');
    pointed = (at?.matches('[type="radio"]') && at.closest('label')) || at;
    pointed?.classList.add('pointed');
  }
  addEventListener('focusin', (e) => isOn && !cards.contains(e.target as Node) && point(e.target as Element));

  /** Which of the cards is going to be chosen, while there are some. */
  let card = -1,
    hand = '';
  const cardAt = (i: number): HTMLElement | undefined =>
    cards.querySelectorAll<HTMLElement>('button:not([hidden])').item(i) ?? undefined;
  function pointCard(to: number): void {
    const next = cardAt(to);
    if (to >= 0 && !next) return;
    for (const one of cards.querySelectorAll('.pointed')) one.classList.remove('pointed');
    next?.classList.add('pointed');
    card = to;
  }
  /** They open and close by themselves too, and another hand can take the place of one. */
  function watchCards(): void {
    const now = cards.hidden ? '' : (cards.dataset.hand ?? '');
    if (now === hand) return;
    hand = now;
    pointCard(now === '' ? -1 : 0);
  }

  /** While there are cards, the cross and two of the buttons are for them. The rest goes on playing. */
  function choose(button: number): boolean {
    if (cards.hidden) return false;
    watchCards();
    if (button === Pad.Left || button === Pad.Right) pointCard(Math.max(0, card + (button === Pad.Left ? -1 : 1)));
    else if (button === Pad.South) type(`Digit${card + 1}`);
    else if (button === Pad.East) type('Escape');
    else return false;
    return true;
  }
  function play(button: number): void {
    if (choose(button) || hands.press(button)) return;
    const { controls } = session()!;
    if (button === Pad.North) type('KeyQ');
    else if (button === Pad.West) type('KeyR');
    else if (button === Pad.Start) type('Escape');
    else if (button === Pad.RightBumper || button === Pad.Right) controls.turn(1);
    else if (button === Pad.Left) controls.turn(-1);
  }
  function press(button: number): void {
    use(true);
    // With a space they do nothing else than go on.
    if (isTelling()) type('Space', ' ');
    else if (isPlaying()) play(button);
    else menus.press(button);
    tellOfSound();
  }

  /** Browsers only let a page sound after a key or a click. In some of them, the buttons of a gamepad do not count. */
  let hasTold = false;
  function tellOfSound(): void {
    if (hasTold || prologue.isTold || navigator.userActivation?.hasBeenActive !== false) return;
    hasTold = true;
    foot.tell('Para que suene, toca una tecla o haz clic una vez: con el mando no basta en este navegador.');
  }
  function unknown(): void {
    foot.tell('Este navegador no reconoce el mando. Prueba con otro navegador, o juega con teclado y ratón.');
  }
  function lost(): void {
    hands.release();
    const isAlone = session()?.link?.waits ?? false;
    // Whoever plays with the keys does not notice that the one on the table has gone to sleep.
    if (isOn && isPlaying() && isAlone) {
      // The first one closes the cards, if there are any.
      if (!cards.hidden) type('Escape');
      type('Escape');
    }
    foot.tell('El mando se desconectó. Conéctalo y pulsa un botón, o sigue con el teclado.');
    use(false);
  }

  // What is under a mouse that had been left still did not hear that it was pressed (see pad.css), so it is pressed here.
  let isDeaf = false;
  addEventListener('pointerdown', (e) => void (isDeaf = e.isTrusted && isOn), { capture: true, passive: true });
  addEventListener('click', (e) => {
    if (!isDeaf || !e.isTrusted) return;
    isDeaf = false;
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('input, button, label, a');
    if (!under || under.contains(e.target as Node)) return;
    under.focus();
    under.click();
  });
  // Whoever goes back to the keyboard or to the mouse finds its names at once. What the page itself types is not that.
  for (const kind of ['keydown', 'pointerdown', 'wheel'] as const)
    addEventListener(kind, (e) => e.isTrusted && use(false), { capture: true, passive: true });
  // A table that shakes is nobody's hand, and something that moves under the mouse, neither.
  let way = 0,
    last = 0;
  addEventListener('pointermove', (e) => {
    if (!e.isTrusted) return;
    if (e.timeStamp - last > REST) way = 0;
    last = e.timeStamp;
    way += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (way > MOVED) use(false);
  });

  // Nobody is looked at with the tab hidden, and what was down is let go of, as with the keys.
  addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    pads.look(false);
    hands.release();
  });

  const at = { x: 0, y: 0 };
  let before = performance.now(),
    /** Whether the game was listening in the last frame. */
    played = false,
    mine: Controls | null = null,
    next = 0;
  function frame(now: number): void {
    next = 0;
    const dt = Math.max(0, Math.min(0.1, (now - before) / 1000));
    before = now;
    const isAny = pads.look(document.hasFocus());
    if (isAny) next = requestAnimationFrame(frame);
    hands.step(dt);
    const s = session();
    if (s && s.controls !== mine) {
      mine = s.controls;
      mine.also = (intent, from) => hands.add(intent, from, isOn);
    }
    const plays = isPlaying();
    // What is down when a menu opens is not for what comes after it.
    if (played && !plays) hands.release();
    if (!played && plays) menus.leave();
    played = plays;
    watchCards();
    const drawn = s?.game?.drawn;
    if (plays && isOn && drawn) {
      hands.face(drawn.aim);
      sight ??= new Sight(view.scene);
      hands.reach(drawn, at);
      sight.put(at.x, at.y);
    } else sight?.hide();
    const { lx, ly } = pads.sticks;
    menus.watch(lx, ly);
    if (!isOn) return;
    if (plays || isTelling()) return foot.show(null, null);
    menus.start();
    menus.step(dt, lx, ly, isDown);
    const { page, chosen } = menus;
    foot.show(saysOf(page, chosen), page);
  }
  const isDown = pads.isDown.bind(pads);
  function saysOf(page: HTMLElement | null, chosen: HTMLElement | null): Does | null {
    if (!page) return null;
    if (menus.wheel.isOpen) return chosen?.id === 'name' ? NAME : CODE;
    if (chosen?.matches('[type="range"]')) return SLIDER;
    return page.id === 'menu' || page.id === 'lobby' ? MENU : PAGE;
  }

  // Nothing is looked at while there is none.
  const wake = (): void => {
    if (next === 0) next = requestAnimationFrame(frame);
  };
  addEventListener('gamepadconnected', wake);
  wake();
  // It may have been pressed only to skip the scene, and let go while this was on its way.
  if (isTelling() && woken.buttons.some(({ pressed }) => pressed)) type('Space', ' ');
}
