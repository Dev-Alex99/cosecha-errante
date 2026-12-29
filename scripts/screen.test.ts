import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { storeText } from '../packages/client/src/alerts.ts';
import type { Game } from '../packages/client/src/game.ts';
import {
  ARENA_RX,
  ARENA_RY,
  BARN,
  Crop,
  Difficulty,
  EnemyKind,
  NESTS,
  PLOTS,
  type World,
} from '../packages/shared/src/index.ts';
import { unwatched, type OpenBrowser } from './ver/browser.ts';
import { Live, loaded } from './ver/live.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';

// What only a browser knows of the interface: where each thing ends up, and what the player can get to.

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const it = test.extend<{ live: Live }>({
  live: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await live.open();
    await use(live);
  },
});

/** What is in the menu: how far out of the window it is at the start and at the end of scrolling. */
const readMenu = () => {
  const menu = document.querySelector('#menu')!;
  const shown = [...menu.children].filter((one) => one.getClientRects().length > 0);
  const at = (end: number) => {
    menu.scrollTo(0, end);
    return shown.map((one) => one.getBoundingClientRect());
  };
  const [first, last] = [at(0)[0], at(menu.scrollHeight).at(-1)!];
  return {
    above: first.top < 0,
    below: last.bottom > innerHeight,
    aside: menu.scrollWidth > menu.clientWidth,
    scrolls: menu.scrollHeight > menu.clientHeight,
  };
};

const noticeOfMouse = (): boolean => document.querySelector('#needsMouse')!.checkVisibility();
/** As a browser with a mouse plugged in answers. Chrome only knows how to pretend that there is none. */
const plugMouse = (): void => {
  const ask = window.matchMedia.bind(window);
  window.matchMedia = (query) => ask(query === '(any-pointer: fine)' ? 'all' : query);
};

/** All the parts of the interface that stay on the screen while playing. */
const PARTS = ['beast', 'trip', 'alarm', 'mine', 'slots', 'hint'];

/** The longest that each part can say, with a full team. */
const fillScreen = (store: string): void => {
  const say = (sel: string, text: string): void => {
    document.querySelector(sel)!.textContent = text;
  };
  document.querySelector('#menu')!.toggleAttribute('hidden', true);
  document.querySelector('#hud')!.toggleAttribute('hidden', false);
  say('#clock', '¡La bestia no camina: tiene hambre!');
  say('#alarm', '¡10 plantas van al corazón! Acércate');
  say('#store', store);
  say('#hint', 'E · ¡Arrancar calabaza ya! (doble) · al suelo: no cabe');
  const team = Array.from({ length: 4 }, () => {
    const li = document.createElement('li');
    li.textContent = 'Maximiliano XX (reconectando)';
    return li;
  });
  document.querySelector('#team')!.replaceChildren(...team);
};

const findCollisions = (ids: string[]): string[] => {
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

/** Where to put a nest so that it is behind that part: as near to the middle of the shell as the part reaches. */
const findSpot = (id: string) => {
  const { view } = window.__ce!;
  const { left, top, right, bottom } = document.querySelector(`#${id}`)!.getBoundingClientRect();
  const a = view.screenToWorld(left, top),
    b = view.screenToWorld(right, bottom);
  const y = Math.max(a.y, Math.min(b.y, 0));
  // Its feet are at its place, and all of it is above them.
  return { x: Math.max(a.x, Math.min(b.x, 0)), y: y > 0 ? y + 12 : y };
};

/** How a part of the interface is on the screen, by what the browser shows and not by what the game believes. */
const readPart = (id: string) => {
  const { view, game } = window.__ce!;
  const part = document.querySelector(`#${id}`)!;
  const { left, top, right, bottom } = part.getBoundingClientRect();
  const a = view.screenToWorld(left, top),
    b = view.screenToWorld(right, bottom);
  // The drawing of a nest: 35 units wide and 26 tall, with its feet a little under its place.
  const covers =
    right > left &&
    [...game!.latest!.enemies.values()].some(({ x, y }) => x + 17 > a.x && x - 17 < b.x && y + 4 > a.y && y - 22 < b.y);
  const all = [part, ...part.querySelectorAll('*')];
  const alpha = (one: Element): number => {
    const [, , , last = '1'] = getComputedStyle(one).backgroundColor.match(/[\d.]+/g)!;
    return Number(last) * Number(getComputedStyle(one).opacity);
  };
  /** What fills a bar says how much there is left. */
  const isFill = (one: Element): boolean => one.tagName === 'I';
  const opacity = (one: Element | null): number =>
    one ? Number(getComputedStyle(one).opacity) * opacity(one.parentElement) : 1;
  const written = all.filter((one) => one.children.length === 0 && one.textContent.trim() !== '');
  return {
    covers,
    /** Whether what is behind is seen through them. */
    background: all.filter((one) => !isFill(one) && one.tagName !== 'B').every((one) => alpha(one) <= 0.35),
    fills: all.filter(isFill).every((one) => alpha(one) >= 0.5 && alpha(one) < 0.8),
    /** The least visible thing that has to be read. */
    text: Math.min(...written.map(opacity)),
  };
};

/** Which menus are open, and which button or option has the focus. */
const readMenus = () => {
  const { activeElement } = document;
  return {
    open: [...document.querySelectorAll('dialog[open]')].map(({ id }) => id),
    focus: activeElement === document.body ? '' : ((activeElement?.id || activeElement?.textContent) ?? ''),
  };
};
const readDifficulty = () => {
  const box = document.querySelector<HTMLFieldSetElement>('#difficulty')!;
  return {
    says: box.querySelector('legend')!.textContent,
    chosen: box.querySelector('label:has(:checked) b')!.textContent,
    canChoose: !box.disabled,
  };
};
/** All that has to stand still: the game itself, what the page knows of it, the clock and the farmer. */
const readAlone = () => {
  const game = window.__ce!.game as unknown as Game;
  const { host } = game['link'] as unknown as { host: { world: World } };
  const { x, y } = game['mover'];
  return {
    ticks: [host.world.tick, game.latest!.tick, game['seq']],
    clock: document.querySelector('#clock')!.textContent,
    at: [x, y],
    crop: game['crop'],
    difficulty: host.world.difficulty,
    hushed: window.__ce!.sound.player['hushed'],
  };
};

describe.concurrent('the menus of a game', { timeout: 60_000 }, () => {
  it('alone, all of it stops with the menu open and goes on where it was, without a mouse', async ({
    expect,
    live: { page },
  }) => {
    const menus = () => page.evaluate(readMenus);
    const { keyboard } = page;
    await page.focus('#solo');
    await keyboard.press('Enter');
    await expect.poll(menus).toEqual({ open: ['lobby'], focus: 'go' });
    expect(await page.evaluate(readDifficulty)).toEqual({ says: 'Dificultad', chosen: 'Normal', canChoose: true });
    // Twice, because browsers insist when a page does not let go of the player.
    for (let i = 0; i < 2; i++) await keyboard.press('Escape');
    expect((await menus()).open).toEqual(['lobby']);
    await keyboard.down('Shift');
    await keyboard.press('Tab');
    await keyboard.up('Shift');
    await keyboard.press('ArrowDown');
    await expect.poll(async () => (await page.evaluate(readAlone)).difficulty).toBe(Difficulty.Hard);
    expect((await page.evaluate(readDifficulty)).chosen).toBe('Alta');
    await keyboard.press('Tab');
    await keyboard.press('Enter');
    await expect.poll(menus).toEqual({ open: [], focus: '' });
    await expect.poll(() => page.$eval('#banner.show', (el) => el.textContent)).toBe('Dificultad alta');

    await keyboard.down('KeyD');
    const { at: start } = await page.evaluate(readAlone);
    await expect.poll(async () => (await page.evaluate(readAlone)).at[0]).toBeGreaterThan(start[0] + 10);
    await keyboard.press('Escape');
    expect(await menus()).toEqual({ open: ['pause'], focus: 'Seguir' });
    expect(await page.$eval('#pause', (el) => el.textContent)).toMatch(/Pausa\s+Dificultad alta/);
    const stopped = await page.evaluate(readAlone);
    expect(stopped.hushed).toBe(true);
    await keyboard.up('KeyD');
    // It would shoot, plant, walk and choose another crop. The click takes the focus away, and the next Tab brings it back.
    await page.mouse.click(20, 200);
    for (const key of ['KeyE', 'KeyW', 'Digit2'] as const) await keyboard.press(key);
    await sleep(500);
    expect(await page.evaluate(readAlone)).toEqual(stopped);

    // What was drawn stays, and a window that changes has it drawn again.
    await page.setViewport({ width: 900, height: 500 });
    await expect.poll(() => page.$eval('#stage canvas', (el) => el.clientWidth)).toBe(900);
    expect(await page.evaluate(readAlone)).toEqual(stopped);

    // With the volumes over it, there is something to hear and the game is still stopped.
    for (const button of ['Seguir', 'pauseVolume']) {
      await keyboard.press('Tab');
      expect((await menus()).focus).toBe(button);
    }
    await keyboard.press('Enter');
    expect((await menus()).open.toSorted()).toEqual(['pause', 'volume']);
    expect(await page.evaluate(readAlone)).toEqual({ ...stopped, hushed: false });
    await keyboard.press('Escape');
    await expect.poll(menus).toEqual({ open: ['pause'], focus: 'pauseVolume' });
    await expect.poll(() => page.evaluate(readAlone)).toEqual(stopped);

    await keyboard.press('Escape');
    await expect.poll(menus).toEqual({ open: [], focus: '' });
    const ticks = async (): Promise<number> => (await page.evaluate(readAlone)).ticks[0];
    await expect.poll(ticks).toBeGreaterThan(stopped.ticks[0] + 10);
    const after = await page.evaluate(readAlone);
    expect(after).toMatchObject({ at: stopped.at, crop: stopped.crop, hushed: false });
  });

  it('in a room the game goes on, says so, and leaving gives the seat back', async ({ expect, live }) => {
    const { page, manager } = live;
    const { code, world } = await live.play(1);
    const me = world.players.get(0)!;
    await page.keyboard.press('Escape');
    expect(await page.evaluate(readMenus)).toEqual({ open: ['pause'], focus: 'Seguir' });
    expect(await page.$eval('#pause', (el) => el.textContent)).toMatch(
      new RegExp(`La partida sigue\\s+Sala ${code} · Dificultad normal`),
    );
    const { tick } = world,
      { x } = me.mover;
    await page.keyboard.down('KeyD');
    await expect.poll(() => world.tick).toBeGreaterThan(tick + 15);
    await expect.poll(live.tick).toBeGreaterThan(tick + 15);
    await page.keyboard.up('KeyD');
    expect([me.mover.x, me.absent]).toEqual([x, false]);
    // The game ends meanwhile: the results take the place of the menu.
    world.hurtBeast(9999);
    await expect.poll(() => page.evaluate(readMenus)).toEqual({ open: ['lobby'], focus: 'go' });
    await page.keyboard.press('Enter');
    await page.waitForSelector('#lobby:not([open])');
    await page.keyboard.press('Escape');
    for (let i = 0; i < 2; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(readMenus)).toEqual({ open: ['pause'], focus: 'pauseLeave' });
    await page.keyboard.press('Enter');
    await expect.poll(() => manager.rooms.get(code)!.members.size).toBe(1);
    await page.waitForFunction(() => !!window.__ce && document.querySelector('#menu')!.checkVisibility());
    expect(new URL(page.url()).search).toBe('');
  });

  it('in a room everybody sees the difficulty and who chooses it, also whoever comes in late', async ({
    expect,
    live,
    onTestFinished,
  }) => {
    const { page, manager } = live;
    const difficulty = (of: Page) => of.evaluate(readDifficulty);
    await page.goto(new URL('/?dificultad=alta', page.url()).href);
    await loaded(page);
    await page.type('#name', 'Ana');
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    await expect
      .poll(() => difficulty(page))
      .toEqual({ says: 'Dificultad · la eliges tú', chosen: 'Alta', canChoose: true });
    const { host } = [...manager.rooms.values()][0];

    const other = await opened.browser.createBrowserContext();
    onTestFinished(() => other.close());
    const late = await unwatched(await other.newPage());
    await late.goto(page.url());
    await loaded(late);
    await late.click('#join');
    await late.waitForSelector('#lobby[open]');
    const seen = { says: 'Dificultad · la elige Ana', canChoose: false };
    await expect.poll(() => difficulty(late)).toEqual({ ...seen, chosen: 'Alta' });
    await page.click('#difficulty label');
    await expect.poll(() => difficulty(late)).toEqual({ ...seen, chosen: 'Normal' });
    expect(host.world.difficulty).toBe(Difficulty.Normal);
    // Nobody has to look for the button, in a low window or in a narrow one.
    for (const [width, height] of [
      [1280, 720],
      [844, 390],
      [390, 844],
    ]) {
      await late.setViewport({ width, height });
      const hidden = await late.$eval('#lobby', (el) => el.scrollHeight - el.clientHeight);
      expect(hidden, `${width}x${height}`).toBe(0);
    }
    // Whoever chose it is gone, and it is up to the other one.
    await page.click('#leave');
    await expect
      .poll(() => difficulty(late))
      .toEqual({ says: 'Dificultad · la eliges tú', chosen: 'Normal', canChoose: true });
  });
});

describe.concurrent('the screen', { timeout: 60_000 }, () => {
  it('all of the menu can be reached in any window', async ({ expect, live }) => {
    const { page } = live;
    const sizes = [
      [320, 320],
      [390, 844],
      [844, 390],
      [1280, 720],
      [1920, 1080],
    ];
    const seen = [];
    for (const [width, height] of sizes) {
      await page.setViewport({ width, height });
      seen.push(await page.evaluate(readMenu));
    }
    const whole = { above: false, below: false, aside: false };
    expect(seen).toMatchObject(sizes.map(() => whole));
    // Common windows show it at once.
    expect(seen.map(({ scrolls }) => scrolls)).toEqual([true, false, true, false, false]);
  });

  it('whoever only has a touch screen is told what is missing, and whoever also has a mouse is not', async ({
    expect,
    live: { page },
  }) => {
    expect(await page.evaluate(noticeOfMouse)).toBe(false);
    await page.setViewport({ width: 844, height: 390, hasTouch: true, isMobile: true });
    await page.reload();
    await loaded(page);
    expect(await page.evaluate(noticeOfMouse)).toBe(true);
    await page.evaluateOnNewDocument(plugMouse);
    await page.reload();
    await loaded(page);
    expect(await page.evaluate(noticeOfMouse)).toBe(false);
  });

  it('the frames per second are only for whoever asks', async ({ expect, live, onTestFinished }) => {
    const readStats = (page: Page): Promise<string> => page.$eval('#stats', (el) => el.textContent);
    const other = await opened.browser.createBrowserContext();
    onTestFinished(() => other.close());
    const asked = await unwatched(await other.newPage());
    await asked.goto(new URL('/?fps', live.page.url()).href);
    await expect.poll(() => readStats(asked)).toMatch(/^\d+ fps$/);
    // It has been open for longer than the one that already shows them.
    expect(await readStats(live.page)).toBe('');
  });

  it('with all there is to say at once, no part of the interface is over another', async ({
    expect,
    live: { page },
  }) => {
    // The slots are made on loading; the rest is what the game would write in them.
    await page.evaluate(fillScreen, storeText([BARN, 0, 0], true));
    const wrong: string[] = [];
    for (const [width, height] of [
      [1920, 1080],
      [1280, 720],
      [1279, 720],
      [1101, 620],
      [1024, 768],
      [844, 390],
      [821, 500],
      [820, 500],
      [770, 500],
      [761, 500],
      [760, 500],
      [390, 844],
    ]) {
      await page.setViewport({ width, height });
      wrong.push(...(await page.evaluate(findCollisions, PARTS)).map((what) => `${width}x${height} ${what}`));
    }
    expect(wrong).toEqual([]);
  });

  it('what the clock says moves nothing: the browser would keep a note of each time', async ({
    expect,
    live: { page },
  }) => {
    const places = await page.evaluate(() => {
      document.querySelector('#menu')!.toggleAttribute('hidden', true);
      document.querySelector('#hud')!.toggleAttribute('hidden', false);
      return ['Día 1 · anochece en 9s', 'Noche 12 · amanece en 34s', '¡La bestia no camina: tiene hambre!'].map(
        (text) => {
          const clock = document.querySelector('#clock')!;
          clock.textContent = text;
          const { x, y, width, height } = clock.getBoundingClientRect();
          return `${x} ${y} ${width} ${height}`;
        },
      );
    });
    expect(new Set(places).size).toBe(1);
  });

  it.for([
    [1280, 720],
    [1920, 1080],
  ])(
    'at %ix%i the interface leaves the nests free, and what gets behind is seen',
    async ([width, height], { expect, live }) => {
      const { page } = live;
      await page.setViewport({ width, height });
      const { world } = await live.play(0);
      const { mover } = world.players.get(0)!;
      const ring = Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * 2 * Math.PI;
        return { x: Math.cos(a) * ARENA_RX * NESTS.ring, y: Math.sin(a) * ARENA_RY * NESTS.ring };
      });
      const put = async (spots: { x: number; y: number }[]): Promise<void> => {
        world.enemies = [];
        for (const { x, y } of spots) world.spawnEnemy(EnemyKind.Nest, x, y);
        const { tick } = world;
        await expect.poll(live.tick).toBeGreaterThan(tick + 6);
      };
      await put(ring);
      // The camera is still on its way to the player when the game starts.
      let before = '';
      const hasStopped = async (): Promise<boolean> => {
        const last = before;
        before = await page.evaluate(() => JSON.stringify(window.__ce!.view.screenToWorld(0, 0)));
        return before === last;
      };
      await expect.poll(hasStopped, { interval: 200 }).toBe(true);
      const over = await Promise.all(PARTS.map((id) => page.evaluate(readPart, id)));
      expect(PARTS.filter((_, i) => over[i].covers)).toEqual([]);
      await page.evaluate(fillScreen, storeText([BARN, 0, 0], true));
      // With all there is to say some reach the nests: they are seen through all but the alarm, which never fades.
      const inTheWay = async (): Promise<string[]> => {
        const full = await Promise.all(PARTS.map((id) => page.evaluate(readPart, id)));
        return PARTS.filter((_, i) => full[i].covers && !(full[i].background && full[i].fills && full[i].text === 1));
      };
      await expect.poll(inTheWay).toEqual(['alarm']);

      // From the other side of the shell the camera leaves each part over something. The ground is full of what does not
      // fit, so that the store says all it can.
      world.dropPickup(Crop.Corn, 0, 0);
      for (const [id, player] of [
        ['beast', { x: 120, y: 130 }],
        ['trip', { x: -120, y: 130 }],
        ['mine', { x: 120, y: -130 }],
        ['slots', { x: -120, y: -130 }],
        ['hint', { x: PLOTS[0].x, y: PLOTS[0].y }],
      ] as const) {
        Object.assign(mover, player);
        const look = async () => {
          await put([await page.evaluate(findSpot, id)]);
          return page.evaluate(readPart, id);
        };
        // Its background goes away and what there is to read stays.
        await expect.poll(look, { message: id }).toEqual({ covers: true, background: true, fills: true, text: 1 });
      }

      // What cannot wait stays as it is.
      Object.assign(mover, { x: 40, y: 30 });
      await put([{ x: 45, y: -150 }]);
      world.spawnEnemy(EnemyKind.Corn, -150, 60)!.state = 'loose';
      await expect
        .poll(() => page.evaluate(readPart, 'alarm'))
        .toMatchObject({ covers: true, background: false, text: 1 });
    },
  );
});
