import { Btn, Crop, EnemyKind, Leg, PLAYER, PLOTS, Phase, Stage, type EnemyView } from '@ce/shared';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { nameWith, type Controls, type Intent } from '../src/input.ts';
import { writeBy } from '../src/page.ts';
import { startTouch, type Desk } from '../src/touch/start.ts';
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

/** Far from everything there is to do. */
const FAR_AWAY = { x: 10, y: 20 };

/** The page, and a game that goes on in it, in the hands of somebody with a phone. */
function desk() {
  const stage = new El('div', { id: 'stage' }),
    card = new El('button', { id: 'card' }),
    hud = new El('div', { id: 'hud' }, [new El('div', { id: 'ready' }), new El('div', { id: 'cards' }, [card])]),
    body = new El('body', { id: 'body' }, [stage, hud]);
  const page = pageWith(body);
  const size = (width: number, height: number): void => {
    vi.stubGlobal('innerWidth', width);
    vi.stubGlobal('innerHeight', height);
  };
  size(844, 390);
  const controls = {
    enabled: true,
    crop: Crop.Corn as number,
    also: new Set() as Controls['also'],
    take: vi.fn<(choice: number) => void>(),
  };
  const drawn = { ...FAR_AWAY, aim: Math.PI };
  const latest = {
    phase: Phase.Playing as number,
    leg: Leg.Road,
    food: 50,
    stock: [3, 3, 3, 3],
    plots: PLOTS.map(() => ({ stage: Stage.Empty as number, crop: Crop.Corn, frozen: false })),
    enemies: new Map<number, EnemyView>(),
    players: [{ id: 0, hp: 40, run: 0, guarded: false }],
  };
  const stats = { mouthReach: 0, appetite: 0 };
  const hand = vi.fn<(moment: string, crop: number) => void>(),
    hold = vi.fn<(on: boolean) => void>();
  const session = {
    controls,
    game: { latest, drawn, me: 0, own: { farm: null, village: {}, stats } },
    hud: { icons: { paint() {} }, says: { fit() {} }, hand, standing: null, said: null, about: null },
    hold,
  };
  const view = { byTouch: false, scene: {} };
  startTouch({ view, session: () => session, isPhone: true } as unknown as Desk);
  page.pass();

  const on = (zone: string): El => body.querySelector(`[data-zone="${zone}"]`)!;
  const finger = (type: string, pointerId: number, target: El | null, clientX = 0, clientY = 0): void =>
    fire(type, { pointerType: 'touch', pointerId, target, clientX, clientY });
  return {
    page,
    body,
    card,
    controls,
    drawn,
    latest,
    stats,
    hand,
    hold,
    view,
    size,
    on,
    down: (id: number, target: El, x = 0, y = 0) => finger('pointerdown', id, target, x, y),
    move: (id: number, x: number, y: number) => finger('pointermove', id, null, x, y),
    /** It leaves with that under it. */
    up: (id: number, under: El | null = null): void => {
      page.document.elementFromPoint = () => under;
      finger('pointerup', id, under);
    },
    cancel: (id: number) => finger('pointercancel', id, null),
    /** A thumb walks to the right and the other one shoots upwards. */
    both: (): void => {
      finger('pointerdown', 1, stage, 100, 300);
      finger('pointermove', 1, null, 200, 300);
      finger('pointerdown', 2, on('fire'), 700, 300);
      finger('pointermove', 2, null, 700, 200);
    },
    /** What the game would send now. The mouse was never moved. */
    ask: (): Intent => {
      const intent = { mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 };
      for (const also of controls.also) also(intent, drawn);
      return intent;
    },
    typed: (): string[] => body.told.splice(0),
  };
}
const isOn = (body: El): boolean => body.classList.contains('touch');
const NOTHING = { mx: 0, my: 0, buttons: 0 };

beforeEach(() => void (sight.at = null));
afterEach(() => {
  nameWith(() => null);
  writeBy(null);
});

it.each(['blur', 'visibilitychange'])('with %s nothing goes on by itself', (type) => {
  const { both, ask, move } = desk();
  both();
  expect(ask()).toMatchObject({ mx: 127, buttons: Btn.Fire });
  fire(type);
  move(1, 250, 300);
  expect(ask()).toMatchObject(NOTHING);
});

it('what was down when a menu opens does nothing after it', () => {
  const { both, ask, controls, page } = desk();
  both();
  page.pass();
  controls.enabled = false;
  page.pass();
  controls.enabled = true;
  page.pass();
  expect(ask()).toMatchObject(NOTHING);
});

it('a button is pressed by the finger that also leaves there', () => {
  const { body, card, down, up, cancel, typed } = desk();
  const pause = body.querySelector('[data-key="Escape"]')!;
  down(1, pause);
  up(1, pause);
  expect(typed()).toEqual(['Escape']);
  down(2, pause);
  up(2, body);
  down(3, pause);
  cancel(3);
  up(3, pause);
  expect(typed()).toEqual([]);
  down(4, card);
  up(4, body);
  expect(card.told).toEqual([]);
  down(5, card);
  up(5, card);
  expect(card.told).toEqual(['click']);
});

it('a mouse that moves takes the buttons away, and one that the browser makes up does not', () => {
  const { both, body, view, ask } = desk();
  both();
  fire('pointermove', { pointerType: 'mouse', movementX: 0 });
  expect([isOn(body), view.byTouch]).toEqual([true, true]);
  fire('pointermove', { pointerType: 'mouse', movementX: 3 });
  expect([isOn(body), view.byTouch]).toEqual([false, false]);
  // And the mouse aims.
  expect(ask()).toEqual({ mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 });
});

it('so does a key, but not one that was already down when the finger landed', () => {
  const { body, both, ask } = desk();
  both();
  fire('keydown', { code: 'KeyW', repeat: true });
  expect([isOn(body), ask().buttons]).toEqual([true, Btn.Fire]);
  fire('keydown', { code: 'KeyW', repeat: false });
  expect(isOn(body)).toBe(false);
});

it('where somebody aims is seen on the ground, for as long as they do', () => {
  const { page, down, move, up, on } = desk();
  down(1, on('fire'), 700, 300);
  page.pass();
  expect(sight.at).toBeNull();
  move(1, 700, 200);
  page.pass();
  expect(sight.at).toEqual([FAR_AWAY.x, FAR_AWAY.y - 170]);
  up(1);
  page.pass();
  expect(sight.at).toBeNull();
});

it('upright it asks to be turned, and whoever takes a keyboard plays on', () => {
  const { body, page, size, hold } = desk();
  const turn = body.querySelector('#turn')!;
  size(390, 844);
  page.pass(2);
  expect([turn.textContent, hold.mock.calls]).toEqual(['Gira el teléfono para jugar', [[true]]]);
  fire('keydown', { code: 'KeyD', repeat: false });
  expect([turn.textContent, hold.mock.calls]).toEqual(['', [[true], [false]]]);
});

it('a touch on the crop with nobody within reach keeps it, and its box says so', () => {
  const { down, up, on, ask, hand, latest } = desk();
  const tap = (): number => {
    down(1, on('use'), 700, 300);
    up(1);
    return ask().buttons;
  };
  expect([tap(), hand.mock.calls]).toEqual([0, [['denied', Crop.Corn]]]);
  const tick = { id: 1, kind: EnemyKind.Tick, x: 60, y: 20, hp: 1, state: 'walk' };
  latest.enemies.set(1, tick as unknown as EnemyView);
  expect([tap(), hand.mock.calls.length]).toEqual([Btn.Use, 1]);
});

it('with no weapon under a finger the farmer looks where they did, and then where they walk', () => {
  const { ask, down, move, body, drawn } = desk();
  expect(ask()).toMatchObject({ ax: FAR_AWAY.x - 170, ay: FAR_AWAY.y });
  down(1, body.querySelector('#stage')!, 100, 200);
  move(1, 100, 300);
  expect(ask()).toMatchObject({ ax: FAR_AWAY.x, ay: FAR_AWAY.y + 170 });
  // Somebody plays with the keys for a while, and turns round.
  fire('keydown', { code: 'KeyD', repeat: false });
  drawn.aim = 0;
  down(2, body, 700, 100);
  expect(ask()).toMatchObject({ ax: FAR_AWAY.x + 170, ay: FAR_AWAY.y });
});

it('the button says that whoever goes as the glutton can eat, and only while it does something to them', () => {
  const { latest, stats, on, page } = desk();
  const says = (): [string, boolean] => {
    page.pass();
    return [on('interact').querySelector('b')!.textContent, on('interact').classList.contains('off')];
  };
  expect(says()).toEqual(['', true]);
  stats.appetite = 1;
  expect(says()).toEqual(['Comer', false]);
  latest.players[0].hp = PLAYER.hp;
  expect(says()).toEqual(['', true]);
});

it('the button says what is done there, also under the ice', () => {
  const { drawn, latest, on, page } = desk();
  const says = (): string => {
    page.pass();
    return on('interact').querySelector('b')!.textContent;
  };
  expect(says()).toBe('');
  Object.assign(drawn, { x: PLOTS[0].x, y: PLOTS[0].y });
  expect(says()).toBe('Plantar');
  latest.plots[0].frozen = true;
  expect(says()).toBe('Deshelar');
  latest.plots[0].frozen = false;
  latest.plots[0].stage = Stage.Dry;
  expect(says()).toBe('Regar');
});
