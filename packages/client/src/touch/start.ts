import { CROPS, Phase, choreAt, type Chore, type CropKind } from '@ce/shared';
import { CROP_CARDS } from '../entities/index.ts';
import type { Game } from '../game.ts';
import { nameWith, unname, type Action, type Controls } from '../input.ts';
import { $, typeKey } from '../page.ts';
import { Sight } from '../pad/sight.ts';
import { playerOf } from '../render/moment.ts';
import type { View } from '../render/view.ts';
import type { Session } from '../session.ts';
import { Board } from './board.ts';
import { PickBox } from './pick.ts';
import { Fingers, type Zone } from './fingers.ts';
import { nearest } from './nearest.ts';

/** What it needs of the page. */
export interface Desk {
  view: View;
  /** The game of now, once its code is here. */
  session: () => Pick<Session, 'controls' | 'game' | 'hud' | 'hold'> | null;
  /** There is nothing else to play with: its buttons are there from the start. */
  isPhone: boolean;
}

/** What is said of each thing that has a button. The rest is touched itself. */
const NAMES: Readonly<Partial<Record<Action, string>>> = {
  // The four of them are always said together.
  up: 'Pulgar izquierdo',
  left: '',
  down: '',
  right: '',
  fire: 'Honda',
  use: 'Cultivo',
  dash: 'Bota',
  interact: 'Botón',
  choose: 'Tócalo',
  upgrade: 'un toque',
};
const nameOnScreen = (action: Action): string | null => NAMES[action] ?? null;

/** Narrower than this and upright, there is no room to play. In px. */
const NARROW = 600;

/** Somebody has touched the screen. From now on a whole game can be played with two thumbs. */
export function startTouch({ view, session, isPhone }: Desk): void {
  const fingers = new Fingers({
    nearest(weapon, from) {
      const s = session(),
        latest = s?.game?.latest;
      return latest ? nearest(latest, weapon, s!.controls.crop as CropKind, from) : null;
    },
    lands: () => CROPS[session()!.controls.crop as CropKind].reach.lands,
    refuse: () => session()!.hud.hand('denied', session()!.controls.crop),
  });
  const stage = $('#stage'),
    hud = $('#hud'),
    at = { x: 0, y: 0 };
  let board: Board | null = null,
    sight: Sight | null = null,
    mine: Controls | null = null,
    /** Whether the last thing that somebody has touched is the screen. */
    isOn = false,
    played = false,
    next = 0;
  // It can also be touched, and does the same as its key.
  $('#ready').dataset.key = 'KeyR';
  const pick = new PickBox();
  const turn = document.createElement('div');
  turn.id = 'turn';
  turn.setAttribute('role', 'status');
  document.body.append(turn);

  function look(): void {
    fingers.face(session()?.game?.drawn?.aim ?? 0);
  }
  function use(on: boolean): void {
    // Somebody may have had a gamepad meanwhile, with other names.
    if (on) nameWith(nameOnScreen, true);
    if (on === isOn) return;
    isOn = on;
    view.byTouch = on;
    document.body.classList.toggle('touch', on);
    if (on) {
      look();
      next ||= requestAnimationFrame(frame);
    } else {
      unname(nameOnScreen);
      fingers.release();
      sight?.hide();
      askToTurn(false);
    }
    session()?.hud.says.fit();
  }

  /** What each finger that does not play has gone down on: it is pressed if it also leaves there. */
  const pressed = new Map<number, HTMLElement>();
  function down(e: PointerEvent): void {
    if (e.pointerType !== 'touch') return use(false);
    use(true);
    const on = e.target as Element,
      s = session();
    const button = on.closest<HTMLElement>('[data-key], #cards button');
    if (button) pressed.set(e.pointerId, button);
    if (button || !s?.controls.enabled) return;
    const zone = on.closest<HTMLElement>('[data-zone]')?.dataset.zone as Zone | undefined,
      slot = on.closest('.slot');
    if (slot) s.controls.take([...slot.parentElement!.children].indexOf(slot));
    else if (zone) fingers.down(e.pointerId, zone, e.clientX, e.clientY);
    else if (stage.contains(on) && e.clientX < innerWidth / 2) fingers.down(e.pointerId, 'walk', e.clientX, e.clientY);
  }
  function up(e: PointerEvent): void {
    fingers.up(e.pointerId);
    const button = pressed.get(e.pointerId);
    pressed.delete(e.pointerId);
    if (!button || !button.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
    if (button.dataset.key) typeKey(button.dataset.key);
    else button.click();
  }
  const quiet = { capture: true, passive: true } as const;
  addEventListener('pointerdown', down, quiet);
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') fingers.move(e.pointerId, e.clientX, e.clientY);
    else if (e.isTrusted && e.movementX !== 0) use(false);
  });
  addEventListener('pointerup', up);
  addEventListener('pointercancel', ({ pointerId }) => {
    fingers.cancel(pointerId);
    pressed.delete(pointerId);
  });
  // The browser only makes a click of the first finger, and the other thumb is already walking: here `up` does it for all.
  hud.addEventListener('touchend', (e) => e.cancelable && e.preventDefault(), { passive: false });
  // The keyboard that comes out to write a name is not that of somebody who plays with it.
  addEventListener('keydown', (e) => e.isTrusted && !e.repeat && session()?.controls.enabled && use(false), quiet);
  // A finger that stays still asks for nothing of the browser.
  addEventListener('contextmenu', (e) => isOn && session()?.controls.enabled && e.preventDefault());
  for (const type of ['blur', 'visibilitychange'] as const) addEventListener(type, () => fingers.release());

  /** What interacting does where they are. */
  function choreOf({ latest, drawn, own, me }: Game, crop: CropKind): Chore | null {
    if (!latest || !drawn) return null;
    const eater = own.stats.appetite > 0 ? playerOf(latest, me) : undefined;
    return choreAt(own.farm ?? latest, own.village, drawn.x, drawn.y, crop, own.stats, eater);
  }

  let turns = false;
  function askToTurn(on: boolean): void {
    if (on === turns) return;
    turns = on;
    turn.textContent = on ? 'Gira el teléfono para jugar' : '';
    session()?.hold(on);
  }

  function frame(): void {
    next = isOn ? requestAnimationFrame(frame) : 0;
    const s = session(),
      game = s?.game;
    if (!isOn || !s || !game?.latest) return;
    const { controls } = s;
    if (controls !== mine) {
      mine = controls;
      look();
      controls.also.add((intent, from) => isOn && fingers.add(intent, from));
      board = new Board(s.hud.icons, (crop) => CROP_CARDS[crop].pickup.lie.clip);
      board.el.append(pick.el);
      hud.append(board.el);
    }
    askToTurn(game.latest.phase === Phase.Playing && innerWidth < NARROW && innerHeight > innerWidth);
    const plays = controls.enabled;
    // What was down when a menu opens is not for what comes after it.
    if (played && !plays) fingers.release();
    played = plays;
    const crop = controls.crop as CropKind;
    board!.show(fingers, crop, game.own.farm ?? game.latest, choreOf(game, crop));
    pick.show(s.hud, game.latest);
    if (plays && game.drawn && fingers.aims) {
      sight ??= new Sight(view.scene);
      fingers.reach(game.drawn, at);
      sight.put(at.x, at.y);
    } else sight?.hide();
  }
  if (isPhone) use(true);
}
