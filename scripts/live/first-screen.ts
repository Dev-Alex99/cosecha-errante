import { afterAll, beforeAll, describe, test } from 'vitest';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// The menu in windows of any size, with and without villages, and for whoever has no mouse.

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
  const shown = [...menu.children].filter((one) => one.id !== 'roots' && one.checkVisibility());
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

describe.concurrent('the first screen', { timeout: 60_000 }, () => {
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
    expect(await page.$eval('#menu', (el) => el.className)).toBe('carved');
    // Without anything to look for.
    expect(seen.map(({ scrolls }) => scrolls)).toEqual(sizes.map(() => false));
  });

  it('with villages, all that can be chosen in the menu is still seen at once in any window', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await page.evaluate(() => {
      const known = ['ABCDEFGH', 'WMWMWMWM', 'K7PQ3RST'].map((code) => ({
        code,
        seat: 0,
        token: 'x',
        levels: 15,
        next: 3,
        at: Date.now() - 365 * 24 * 3600 * 1000,
      }));
      localStorage.setItem('ce:villages', JSON.stringify(known));
    });
    await page.reload();
    await loaded(page);
    const sizes = [
      [640, 360],
      [960, 540],
      [1280, 720],
    ];
    const seen = [];
    for (const [width, height] of sizes) {
      await page.setViewport({ width, height });
      seen.push(await page.evaluate(readMenu));
    }
    expect(seen).toMatchObject(sizes.map(() => ({ above: false, below: false, aside: false, scrolls: false })));
    // The name is still carved, in one row.
    expect(await page.$eval('#menu', (el) => el.className.split(' ').toSorted())).toEqual(['carved', 'short']);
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
});
