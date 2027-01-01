import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// What there is to read or to move, in the menu and over a game, on what grows out of the beast.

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
    await use(live);
  },
});

const PAGES = [
  ['#openStory', '#story'],
  ['#openVolume', '#volume'],
  ['#openKeys', '#keys'],
  ['#openCredits', '#credits'],
] as const;

/** What is seen of a page, and of what is behind it. */
const read = (page: Page, name: string) =>
  page.evaluate((name) => {
    const box = document.querySelector<HTMLDialogElement>(name)!,
      { right, bottom } = box.querySelector('form button:last-child')!.getBoundingClientRect(),
      root = box.querySelector<HTMLCanvasElement>('.roots canvas:nth-child(2)');
    return {
      open: box.open,
      grown: box.classList.contains('grown') && box.classList.contains('carved'),
      root: root !== null && root.width > 60,
      fits: innerWidth >= right && innerHeight >= bottom && box.scrollHeight <= box.clientHeight,
      behind: [...document.querySelectorAll('.away')].map((el) => el.id),
      focus: document.activeElement?.id ?? '',
    };
  }, name);

describe.concurrent('the pages of the menu', { timeout: 60_000 }, () => {
  it('each one takes the place of the menu, whole on the screen, and gives it back', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    for (const [width, height] of [
      [1280, 720],
      [640, 360],
    ]) {
      await page.setViewport({ width, height });
      for (const [button, name] of PAGES) {
        await page.click(button);
        await expect
          .poll(() => read(page, name), { message: `${name} at ${width}` })
          .toMatchObject({ open: true, grown: true, root: true, fits: true, behind: ['menu'] });
        if (name === '#story') expect(await page.$$eval('#story p', (all) => all.length)).toBe(6);
        // The root of the menu has gone back to the beast.
        expect(await page.$$('#roots canvas')).toEqual([]);
        await page.keyboard.press('Escape');
        await expect
          .poll(() => read(page, name))
          .toMatchObject({ open: false, grown: false, root: false, behind: [], focus: button.slice(1) });
        await page.waitForSelector('#roots canvas');
      }
    }
    expect(await page.$$eval('#keys kbd', (all) => all.map((key) => key.textContent).slice(0, 9))).toEqual(
      'W,A,S,D,Clic,Clic der.,1,2,3'.split(','),
    );
    // The licence of the font asks to go wherever it goes.
    const licence = await page.$eval('#fontLicence', async (link) => {
      const answer = await fetch((link as HTMLAnchorElement).href);
      return { type: answer.headers.get('content-type'), text: await answer.text() };
    });
    expect(licence.type).toContain('text/plain');
    expect(licence.text).toContain('SIL Open Font License');
    // As with any window, a click where there is nothing takes it away.
    await page.click('#openKeys');
    await expect.poll(async () => (await read(page, '#keys')).grown).toBe(true);
    await page.mouse.click(600, 20);
    await page.waitForSelector('#keys:not([open])');
  });

  it('over a game, the volume takes the place of the pause and gives it back, and nothing is left when both go', async ({
    expect,
    live,
  }) => {
    await live.open();
    const { page, manager } = live;
    const { code } = await live.play(1);
    await page.keyboard.press('Escape');
    await expect
      .poll(() => read(page, '#pause'))
      .toMatchObject({ open: true, grown: true, root: true, fits: true, behind: ['menu'] });
    const seen = () => page.$eval('#beast', (el) => el.checkVisibility({ visibilityProperty: true }));
    expect(await seen()).toBe(false);
    await page.click('#pauseVolume');
    await expect.poll(() => read(page, '#volume')).toMatchObject({ grown: true, behind: ['menu', 'pause'] });
    await page.keyboard.press('Escape');
    await expect
      .poll(() => read(page, '#pause'))
      .toMatchObject({ grown: true, behind: ['menu'], focus: 'pauseVolume' });
    await page.keyboard.press('Escape');
    await expect.poll(seen).toBe(true);
    await page.keyboard.press('Escape');
    await page.click('#pauseVolume');
    await expect.poll(async () => (await read(page, '#volume')).grown).toBe(true);
    manager.rooms.get(code)!.host.world.hurtBeast(9999);
    await page.waitForSelector('#lobby[open]');
    for (const name of ['#pause', '#volume'])
      await expect.poll(() => read(page, name)).toMatchObject({ open: false, grown: false, root: false, behind: [] });
  });

  it('by touch, what each volume is moved with is as high as a fingertip, and none is over the next one', async ({
    expect,
    live,
  }) => {
    await live.open((page) => page.setViewport({ width: 844, height: 390, hasTouch: true, isMobile: true }));
    const { page } = live;
    for (const [width, height] of [
      [844, 390],
      [667, 375],
    ]) {
      await page.setViewport({ width, height, hasTouch: true, isMobile: true });
      await page.waitForSelector('#volumes input');
      await page.tap('#openVolume');
      await expect.poll(async () => (await read(page, '#volume')).grown).toBe(true);
      const { fits } = await read(page, '#volume');
      const rows = await page.$$eval('#volume .stalk', (all) =>
        all.map((one) => {
          const input = one.querySelector('input')!.getBoundingClientRect(),
            drawn = one.querySelector('canvas')!.getBoundingClientRect();
          return {
            top: input.top,
            bottom: input.bottom,
            off: Math.abs(input.top + input.bottom - drawn.top - drawn.bottom) / 2,
          };
        }),
      );
      expect(fits).toBe(true);
      expect(rows.length).toBeGreaterThan(2);
      for (const [i, { top, bottom, off }] of rows.entries()) {
        // What is 44 px high can measure 43.99999.
        expect(Number((bottom - top).toFixed(2))).toBeGreaterThanOrEqual(44);
        expect(off).toBeLessThan(1);
        expect(top).toBeGreaterThanOrEqual((rows[i - 1]?.bottom ?? 0) - 0.5);
      }
      await page.tap('#volume form button');
      await page.waitForSelector('#volume:not([open])');
    }
  });

  it('until its code comes, it is a window that says the same, and stays so while it is open', async ({
    expect,
    live,
  }) => {
    let give: (() => void) | null = null;
    live.meet((path, _, goOn) => (/\/assets\/pages-/.test(path) ? (give = goOn) : goOn()));
    await live.open(undefined, true);
    const { page } = live;
    await page.click('#openStory');
    await page.waitForSelector('#story[open]');
    expect(await page.$eval('#story', (el) => el.textContent)).toContain('Las colinas no nacen. Llegan.');
    await expect.poll(() => give !== null, { timeout: 20_000 }).toBe(true);
    give!();
    await page.waitForFunction(
      () =>
        window.__ce!.parts!.length > 2 &&
        !(window.__ce!.parts!.at(-1) as unknown as { missing: Map<string, unknown> }).missing.has('pages'),
    );
    expect(await read(page, '#story')).toMatchObject({ open: true, grown: false, behind: [] });
    await page.keyboard.press('Escape');
    await page.click('#openStory');
    await expect.poll(async () => (await read(page, '#story')).grown).toBe(true);
  });
});
