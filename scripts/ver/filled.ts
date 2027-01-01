import type { Page } from 'puppeteer-core';
import { clockText } from '../../packages/client/src/alerts.ts';
import type { Hand } from '../../packages/client/src/cards.ts';
import type { Standing } from '../../packages/client/src/upgrades.ts';
import { UPGRADE_CARDS, type OfferedId } from '../../packages/client/src/entities/gifts.ts';
import { ENEMY_CARDS } from '../../packages/client/src/entities/index.ts';
import { handsOf } from '../../packages/client/src/hands.ts';
import '../../packages/client/test/all-cards.ts';
import {
  BOSSES,
  Biome,
  Boon,
  Leg,
  Phase,
  USUAL_SEEDS,
  Upgrade,
  World,
  runState,
  type Snapshot,
} from '../../packages/shared/src/index.ts';

// The most that the interface can say, and whether its parts still fit. Those that run in the page use nothing from here.

const longest = (texts: string[]): string => texts.reduce((a, b) => (b.length > a.length ? b : a));
/** The longest that the clock says while a boss is up, and that is said of what one does. */
export const OF_A_BOSS = {
  clock: longest(
    BOSSES.flatMap(({ kind }) =>
      [0, 50].flatMap((food) =>
        [0, 30].map((left) => {
          const enemies = new Map([[1, { kind }]]);
          const now = { phase: Phase.Playing, leg: Leg.LastNight, night: true, food, enemies } as unknown as Snapshot;
          return clockText(now, left);
        }),
      ),
    ),
  ),
  tip: longest(
    BOSSES.flatMap(({ kind }) =>
      Object.values(ENEMY_CARDS[kind].words!.tips).map((tip) =>
        typeof tip === 'function' ? tip(USUAL_SEEDS) : (tip ?? ''),
      ),
    ),
  ),
};

/** Every card that the game has, as it is written for somebody who has nothing yet. */
const hands = ((): Hand<unknown>[] => {
  const world = new World(1);
  world.addPlayer(0);
  const roads = Object.values(Biome).filter((biome) => biome !== Biome.Forest);
  return handsOf(runState(world, 0), 0, {
    standing: { offer: Object.values(Upgrade).filter((id) => id in UPGRADE_CARDS) } as unknown as Standing,
    council: { mine: null, choice: Object.values(Boon) },
    crossroads: { mine: null, roads, goes: null },
  });
})();
/** Of each thing to choose, the cards that say the most, as many as come together. */
export const LONGEST_HANDS = hands.map(({ key, title, cards }) => ({
  key,
  title,
  cards: cards
    .map(({ name, text, aside = '' }) => ({ name, text, aside }))
    .toSorted((a, b) => b.text.length - a.text.length)
    .slice(0, 3),
}));

/** Three upgrades that say as much as any, offered together. */
export const LONGEST_OFFER = Object.values(Upgrade)
  .filter((id) => id in UPGRADE_CARDS && id !== Upgrade.Trial)
  .toSorted((a, b) => UPGRADE_CARDS[b as OfferedId].text.length - UPGRADE_CARDS[a as OfferedId].text.length)
  .slice(0, 3);

/** The longest that each part can say, with a full team. Of the cards, what is given. */
export const fillScreen = (store: string, hand: (typeof LONGEST_HANDS)[number]): void => {
  const say = (sel: string, text: string): void => {
    document.querySelector(sel)!.textContent = text;
  };
  document.querySelector('#menu')!.toggleAttribute('hidden', true);
  document.querySelector('#hud')!.toggleAttribute('hidden', false);
  say('#clock', '¡La bestia no camina: tiene hambre!');
  say('#alarm', '¡10 plantas van al corazón! Acércate');
  say('#store', store);
  say('#hint', 'E · ¡Arrancar calabaza ya! (doble) · al suelo: no cabe');
  const icons = Array.from({ length: 3 }, () => document.createElement('canvas'));
  document.querySelector('#taken')!.replaceChildren(...icons);
  say('#sapText', 'Q · Elige una mejora (3)');
  document.querySelector('#sap')!.classList.add('waits');
  document.querySelectorAll('#cards button').forEach((button, i) => {
    const card = hand.cards.at(i);
    button.toggleAttribute('hidden', !card);
    button.querySelector('b')!.textContent = card?.name ?? '';
    const { text = '', aside = '' } = card ?? {};
    button.querySelector('small')!.innerHTML = text.replace(aside, `<span>${aside}</span>`);
  });
  say('#council', 'Q · Pides Tierras heladas · Próxima tierra: Volcán');
  const cards = document.querySelector<HTMLElement>('#cards')!;
  cards.ariaLabel = hand.title;
  cards.dataset.hand = hand.key;
  for (const id of ['#sap', '#council', '#cards']) document.querySelector(id)!.toggleAttribute('hidden', false);
  const team = Array.from({ length: 4 }, () => {
    const li = document.createElement('li');
    li.textContent = 'Maximiliano XX (reconectando)';
    return li;
  });
  document.querySelector('#team')!.replaceChildren(...team);
};

/** The game sees the new size of its window in the next frame, and then the interface gets its own. */
export const resize = async (page: Page, width: number, height: number): Promise<void> => {
  await page.setViewport({ width, height });
  await page.evaluate(async () => {
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  });
};

export const findCollisions = (ids: string[]): string[] => {
  const boxes = ids.map((id) => ({ id, box: document.querySelector(`#${id}`)!.getBoundingClientRect() }));
  return boxes.flatMap(({ id, box: a }, i) => [
    ...(a.width === 0 || a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight
      ? [`${id} out of the window`]
      : []),
    ...boxes
      .slice(i + 1)
      .filter(({ box: b }) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
      .map((other) => `${id} over ${other.id}`),
  ]);
};

/** The camera gets there little by little, in frames: a busy machine draws few of them in a given time. */
export const settled = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { view } = window.__ce!;
    const frame = () => new Promise(requestAnimationFrame);
    // The first one that knows the new size.
    await frame();
    await frame();
    // It moves in whole pixels: near the end some frames go by without any.
    for (let still = 0, before = { x: NaN, y: NaN }; still < 10;) {
      await frame();
      const now = view.screenToWorld(0, 0);
      still = now.x === before.x && now.y === before.y ? still + 1 : 0;
      before = now;
    }
  });
