import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import type { Hud } from '../../packages/client/src/hud.ts';
import {
  ARENA_RX,
  BEAST,
  Biome,
  DAY_TICKS,
  PLOTS,
  SAP,
  EnemyKind,
  Leg,
  RUINS,
  STOP,
  TICK_RATE,
} from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { findCollisions, resize, settled } from '../ver/filled.ts';
import { Live } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// The interface grows with its window: what it is like when the window changes with everything there, and in the small ones.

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

interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
}
/** Where each thing is, in parts of the window. */
const readPlaces = (sels: string[]): Record<string, Place> =>
  Object.fromEntries(
    sels.map((sel) => {
      const { left, top, width, height } = document.querySelector(sel)!.getBoundingClientRect();
      return [
        sel,
        { left: left / innerWidth, top: top / innerHeight, width: width / innerWidth, height: height / innerHeight },
      ];
    }),
  );
/** What is not in the same place of its window, or not as large, as it was in another one of the same shape. */
const notAs = (before: Record<string, Place>, now: Record<string, Place>, where: string): string[] =>
  Object.entries(before).flatMap(([sel, place]) =>
    (Object.keys(place) as (keyof Place)[])
      .filter((side) => Math.abs(place[side] - now[sel][side]) > 0.012)
      .map((side) => `${where} ${sel} ${side}: ${now[sel][side].toFixed(3)}, and it was ${place[side].toFixed(3)}`),
  );

describe.concurrent('a window that changes', { timeout: 60_000 }, () => {
  it('the large letters, what the beast says, the life of a boss and the edges grow with it', async ({
    expect,
    live,
  }) => {
    await live.forget();
    const { page } = live;
    await resize(page, 1280, 720);
    const { world } = await live.play(0);
    await page.waitForSelector('#lesson.on');
    Object.assign(world, { leg: Leg.LastNight, night: true, clock: 0, distance: BEAST.journey, beastHp: BEAST.hp });
    world.enemies = [];
    world.spawnEnemy(EnemyKind.LastQueen, 0, -60, true);
    await page.waitForSelector('#bane.on', { timeout: 20_000 });
    await page.evaluate(() => {
      // Only what is said here: others climb over too, each time by another edge.
      const { hud } = window.__ce!.game as unknown as { hud: Hud };
      const warn = hud.warn.bind(hud);
      hud.warn = () => true;
      Object.assign(window, { warn });
    });
    /** With the whole of it again, and once all has come to its place. */
    const say = async (): Promise<void> => {
      await page.evaluate((x) => {
        const { hud } = window.__ce!.game as unknown as { hud: Hud };
        hud.says.begin();
        hud.banner('No amanece hasta que caiga', 60, 'Noche 2');
        (window as unknown as { warn: Hud['warn'] }).warn([{ x, y: 0, side: 'right' }]);
      }, ARENA_RX);
      await page.waitForSelector('#title.show');
    };
    await say();
    await settled(page);
    const all = ['#title > canvas', '#bane', '.front.right', '#beast', '#when', '#slots'];
    const before = await page.evaluate(readPlaces, all),
      words = await page.$eval('#lesson', (el) => el.getBoundingClientRect().width);
    const wrong: string[] = [];
    for (const [width, height] of [
      [1920, 1080],
      [2560, 1440],
      [1280, 720],
    ]) {
      await say();
      await resize(page, width, height);
      const now = await page.evaluate(readPlaces, all);
      // It goes where the world is, and the camera is still on its way.
      now['.front.right'].top = before['.front.right'].top;
      wrong.push(...notAs(before, now, `${width}x${height}`));
      // It may have gone to another place, but it is as much larger and inside.
      const lesson = await page.$eval('#lesson', (el) => {
        const { left, right, width } = el.getBoundingClientRect(),
          leaf = el.querySelector('.leaf')!.getBoundingClientRect();
        return { width, isIn: left >= 0 && right <= innerWidth, isOnLeaf: leaf.left <= left && leaf.right >= right };
      });
      expect(lesson).toMatchObject({ isIn: true, isOnLeaf: true });
      expect(lesson.width / words / (width / 1280)).toBeCloseTo(1, 1);
    }
    expect(wrong).toEqual([]);
  });

  it('what the beast says at the edge does not go out of it', async ({ expect, live }) => {
    await live.forget();
    const { page } = live;
    await resize(page, 1280, 720);
    const { world } = await live.play(0);
    // From there its mouth is not seen: it points at it from the edge.
    await page.waitForSelector('#lesson.on');
    Object.assign(world.players.get(0)!.mover, { x: -240, y: 0 });
    await settled(page);
    const read = (): Promise<number> =>
      page.$eval('#lesson', (el) => innerWidth - el.querySelector('.leaf')!.getBoundingClientRect().right);
    await expect.poll(read).toBeLessThan(130);
    await resize(page, 1920, 1080);
    await settled(page);
    expect(await read()).toBeGreaterThanOrEqual(0);
    expect(await read()).toBeLessThan(195);
  });

  it('the map grows with it too, and goes where there is no room for it', async ({ expect, live }) => {
    const { page } = live;
    await resize(page, 1280, 720);
    await live.play(0);
    await page.waitForFunction(() => window.__ce!.game !== null);
    const isOut = (): Promise<boolean> =>
      page.$eval('#journey', (el) => el.classList.contains('show') && el.getBoundingClientRect().width > 0);
    await page.evaluate(
      ([x, y, z]) => {
        const { hud } = window.__ce!.game as unknown as { hud: Hud };
        const see = (): void =>
          hud.says.map!.see(
            { phase: 1, leg: 0, progress: 0, clock: 0 },
            { lands: [x, y, z], stretch: 1, village: { works: {} } as never },
          );
        see();
        hud.says.hush();
        if (!hud.says.map!.cross()) throw new Error('it does not fit');
      },
      [Biome.Forest, Biome.Volcano, Biome.Ice],
    );
    const before = await page.evaluate(readPlaces, ['#journey']);
    await resize(page, 1920, 1080);
    expect(notAs(before, await page.evaluate(readPlaces, ['#journey']), '1920x1080')).toEqual([]);
    expect(await isOut()).toBe(true);
    await resize(page, 700, 720);
    await expect.poll(isOut).toBe(false);
  });

  it('with the zoom of the browser the game still takes all of it, and no more', async ({ expect, live }) => {
    const { page } = live;
    await live.play(0);
    const read = async (width: number, height: number, deviceScaleFactor: number) => {
      await page.setViewport({ width, height, deviceScaleFactor });
      await settled(page);
      return page.evaluate(() => {
        const { width, height } = document.querySelector('#stage canvas')!.getBoundingClientRect();
        return [width - innerWidth, height - innerHeight].map(Math.abs).every((more) => more < 1);
      });
    };
    // The same 1920x1080 pixels of the screen, at 100%, 90% and 125%.
    expect([await read(1920, 1080, 1), await read(2133, 1200, 0.9), await read(1536, 864, 1.25)]).toEqual([
      true,
      true,
      true,
    ]);
  });

  it('with the fingers it does not grow, and with the mouse again it does', async ({ expect, live }) => {
    const { page } = live;
    await page.setViewport({ width: 1920, height: 1080, hasTouch: true });
    await live.play(0);
    const pixel = (): Promise<string> =>
      page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--px').trim());
    await expect.poll(pixel).toBe('3px');
    await page.touchscreen.tap(30, 300);
    await page.waitForSelector('body.touch #touch');
    await expect.poll(pixel).toBe('2px');
    await page.mouse.click(400, 300);
    await expect.poll(pixel).toBe('3px');
  });
});

/** Without what is still on its way to how it has to be seen. */
const still = (page: Page) => page.addStyleTag({ content: '*, *::before, *::after { transition: none !important }' });

describe.concurrent('what is read at a glance', { timeout: 60_000 }, () => {
  it('the clock has its leaf, which is seen through, and gives way to the large letters but at the end', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await live.play(0);
    await still(page);
    const read = (classes: string, trip = '', title = ''): Promise<[string, number, number]> =>
      page.evaluate(
        ([classes, trip, title]) => {
          // As the game leaves them, without waiting for each thing to happen: nobody writes on these copies.
          const hud = document.querySelector('#hud')!,
            copy = hud.cloneNode(true) as HTMLElement;
          copy.querySelector('#when')!.className = classes;
          copy.querySelector('#trip')!.className = trip;
          copy.querySelector('#title')!.className = title;
          hud.replaceWith(copy);
          const when = copy.querySelector('#when')!,
            leaf = getComputedStyle(when, '::before'),
            seen = [
              leaf.borderImageSource === 'none' ? 'none' : 'leaf',
              Number(leaf.opacity),
              Number(getComputedStyle(when).opacity),
            ] as [string, number, number];
          copy.replaceWith(hud);
          return seen;
        },
        [classes, trip, title],
      );
    await resize(page, 1280, 720);
    expect([await read(''), await read('', 'veiled'), await read('', '', 'show')]).toEqual([
      ['leaf', 0.85, 1],
      ['leaf', 0.3, 1],
      ['leaf', 0.85, 1],
    ]);
    await resize(page, 640, 360);
    expect([(await read('', '', 'show'))[2], (await read('soon', '', 'show'))[2], (await read(''))[2]]).toEqual([
      0, 1, 1,
    ]);
  });

  it('each leaf that is lost stays there, dry, and the crop that is chosen does not hide how many there are', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    const { world } = await live.play(0);
    world.players.get(0)!.hp = 45;
    await page.waitForSelector('.bar.me b.off');
    await still(page);
    for (const [width, height] of [
      [1920, 1080],
      [640, 360],
    ]) {
      await resize(page, width, height);
      const seen = await page.evaluate(() => {
        const leaves = [...document.querySelectorAll('.bar.me b')].map(
          (leaf) =>
            [...leaf.querySelectorAll('canvas')].filter(
              (one) => one.checkVisibility({ opacityProperty: true }) && one.getBoundingClientRect().width > 4,
            ).length,
        );
        const chosen = document.querySelector('.slot.on')!,
          count = document.createRange();
        count.selectNodeContents(chosen.querySelector('b')!);
        const a = count.getBoundingClientRect();
        const flowers = [...chosen.querySelectorAll(':scope > .flower')].map((one) => one.getBoundingClientRect());
        return {
          leaves: leaves.filter((n) => n === 0).length,
          flowers: flowers.length,
          over: flowers.filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            .length,
        };
      });
      expect(seen).toEqual({ leaves: 0, flowers: 1, over: 0 });
    }
  });

  it('in each card, the number, the picture and the name are beside each other, and its hint has its own leaf', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    const { world } = await live.play(0);
    for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    Object.assign(world.players.get(0)!.mover, { x: PLOTS[0].x, y: PLOTS[0].y + 12 });
    await page.waitForSelector('#sap.waits');
    await page.keyboard.press('KeyQ');
    await page.waitForSelector('#cards:not([hidden]) button:not([hidden]) > canvas');
    await page.waitForSelector('#hint:not(:empty)');
    await still(page);
    const wrong: string[] = [];
    for (const [width, height] of [
      [1920, 1080],
      [1280, 720],
      [800, 500],
      [800, 400],
      [640, 360],
    ]) {
      await resize(page, width, height);
      const { beside, hint } = await page.evaluate(() => {
        const box = (el: Element): DOMRect => el.getBoundingClientRect(),
          over = (a: DOMRect, b: DOMRect): boolean =>
            a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const el = document.querySelector('#hint')!,
          leaf = getComputedStyle(el, '::before');
        return {
          beside: [...document.querySelectorAll('#cards button:not([hidden])')].map((card) => {
            const [key, picture, name] = ['kbd', ':scope > canvas', 'b'].map((sel) => box(card.querySelector(sel)!));
            return !over(key, picture) && !over(key, name) && !over(picture, name);
          }),
          // As wide as what it goes around, or not there.
          hint:
            box(el).width === 0 ? 1 : (parseFloat(leaf.width) + 2 * parseFloat(leaf.borderLeftWidth)) / box(el).width,
        };
      });
      if (beside.length !== 3 || beside.includes(false)) wrong.push(`${width}x${height}: ${beside.join()}`);
      if (Math.abs(hint - 1) > 0.1) wrong.push(`${width}x${height}: the leaf of the hint, ${hint} times as wide as it`);
    }
    expect(wrong).toEqual([]);
    // Through what has so much to read, whoever is behind is seen better than the land.
    const [land, somebody] = await page.evaluate(() =>
      ['veiled', 'veiled peopled'].map((classes) => {
        const cards = document.querySelector('#cards')!;
        cards.className = classes;
        return Number(getComputedStyle(cards.querySelector('button')!, '::before').opacity);
      }),
    );
    expect([land, somebody]).toEqual([0.8, 0.55]);
  });

  it('at the village, its name is not over the clock though there is little time left', async ({ expect, live }) => {
    const { page } = live;
    const { world } = await live.play(0);
    await resize(page, 640, 360);
    // Less than ten seconds before they leave, as whoever gets there late.
    Object.assign(world, { leg: Leg.Descent, enemies: [], food: 90, clock: STOP.arrives - 2, village: RUINS });
    await page.waitForSelector('#title.show', { timeout: 20_000 });
    world.clock = DAY_TICKS - 9 * TICK_RATE;
    await still(page);
    const over = await page.evaluate(findCollisions, ['title', 'when']);
    const isSeen = await page.$eval('#when', (el) => el.checkVisibility({ opacityProperty: true }));
    expect(isSeen && over.includes('title over when')).toBe(false);
  });
});
