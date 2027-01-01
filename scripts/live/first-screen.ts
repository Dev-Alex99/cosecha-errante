import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

/** For each thing to choose, how far its flower is from its place, in pixels, and whether it is open. */
const readFlowers = () => {
  const unit = Math.min(innerWidth / 1280, innerHeight / 720);
  const flowers = [...document.querySelectorAll<HTMLCanvasElement>('#roots canvas')]
    // The buds are smaller, and stay under them.
    .filter(({ width, height }) => width === height && width > 15)
    .map((el) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
      return { x: left + width / 2, y: top + height / 2, open: data.some((value) => value > 0) };
    });
  return [...document.querySelectorAll('#play button:not(.away)')].map((button, i) => {
    const { left, top, height } = button.getBoundingClientRect(),
      { x, y, open } = flowers[i];
    return { far: Math.round(Math.hypot(x - (left - 26 * unit), y - (top + height / 2))), open };
  });
};

/** From the first thing that the page shows until a game takes its place: where each thing that can be pressed has been. */
const watchPlaces = (): void => {
  const places: Record<string, string[]> = {};
  const look = (): void => {
    const menu = document.querySelector('#menu');
    if (menu?.matches('[hidden], .away')) return;
    requestAnimationFrame(look);
    for (const [i, one] of [...(menu?.querySelectorAll<HTMLElement>('button, input') ?? [])].entries()) {
      if (!one.checkVisibility({ visibilityProperty: true })) continue;
      // What is under the mouse moves a little on purpose, but not its place.
      const { offsetLeft, offsetTop, offsetHeight } = one,
        at = `${offsetLeft},${offsetTop} ${offsetHeight}`,
        been = (places[one.id || `${i} ${one.textContent}`] ??= []);
      if (been.at(-1) !== at) been.push(at);
    }
  };
  look();
  Object.assign(window, { places });
};
const readPlaces = (): Record<string, string[]> => (window as unknown as { places: Record<string, string[]> }).places;
/** Three villages, which are the most that are shown without asking for the rest. */
const keepVillages = (): void => {
  const known = ['ABCDEFGH', 'WMWMWMWM', 'K7PQ3RST'].map((code) => ({
    code,
    seat: 0,
    token: 'x',
    levels: 15,
    next: 3,
    at: Date.now() - 365 * 24 * 3600 * 1000,
  }));
  localStorage.setItem('ce:villages', JSON.stringify(known));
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
    await page.evaluate(keepVillages);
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

  it('each thing that can be chosen has its flower beside it, which opens with the focus', async ({ expect, live }) => {
    const { page } = live;
    const open = async () => (await page.evaluate(readFlowers)).map((one) => one.open);
    const farthest = async () => Math.max(...(await page.evaluate(readFlowers)).map(({ far }) => far));
    await expect.poll(open).toEqual([true, false, false]);
    await page.focus('#create');
    await expect.poll(open).toEqual([false, true, false]);
    await page.hover('#join');
    await expect.poll(open).toEqual([false, false, true]);
    await page.setViewport({ width: 640, height: 360 });
    await expect.poll(farthest).toBeLessThan(6);
    // The notice moves all that is under it, and it can come and go with the menu open.
    const topOf = () => page.$eval('#solo', (el) => el.getBoundingClientRect().top);
    const before = await topOf();
    await page.$eval('#needsMouse', (el) => void ((el as HTMLElement).hidden = false));
    expect(Math.abs((await topOf()) - before)).toBeGreaterThan(10);
    await expect.poll(farthest).toBeLessThan(6);
    await page.$eval('#needsMouse', (el) => void ((el as HTMLElement).hidden = true));
    await expect.poll(farthest).toBeLessThan(6);
  });

  it('without the drawings there is no game, but the controls can still be read', async ({ expect, live }) => {
    const { page } = live;
    await page.setRequestInterception(true);
    page.on('request', (request) =>
      /\.(png|webp|avif)$/.test(new URL(request.url()).pathname)
        ? void request.respond({ status: 404 })
        : void request.continue(),
    );
    await page.reload();
    await page.waitForSelector('#unsupported:not([hidden])');
    for (const [button, dialog] of [
      ['#openKeys', '#keys'],
      ['#openCredits', '#credits'],
      ['#openVolume', '#volume'],
    ]) {
      await page.click(button);
      await page.waitForSelector(`${dialog}[open]`);
      expect((await page.$eval(dialog, (el) => el.textContent)).trim()).not.toBe('');
      await page.click(`${dialog} form > button`);
      await page.waitForSelector(`${dialog}:not([open])`);
    }
  });

  for (const [who, width, height] of [
    ['whoever is new', 1280, 720],
    ['whoever is new', 640, 360],
    ['whoever has villages', 1280, 720],
    ['whoever has villages', 640, 360],
  ] as const)
    it(`nothing that can be pressed moves until the game starts, for ${who} in ${width}x${height}`, async ({
      expect,
      live,
    }) => {
      const { page } = live;
      await page.setViewport({ width, height });
      if (who === 'whoever has villages') await page.evaluate(keepVillages);
      await page.evaluateOnNewDocument(watchPlaces);
      await page.setCacheEnabled(false);
      const FILES = { letters: /\.woff2$/, drawings: /\/start-[^/]*\.webp$/, solo: /\/solo-[^/]*\.js$/ };
      const late = new Set(Object.values(FILES)),
        kept: { path: string; give: () => void }[] = [];
      // The page comes in two pieces, and the browser paints the first one: up to the last thing that can be pressed.
      const html = readFileSync(join(dist, 'index.html'), 'utf8'),
        cut = html.indexOf('</button>', html.indexOf('id="openCredits"'));
      let finish: (() => void) | null = null;
      live.meet((path, answer, give) => {
        if (path === '/') {
          answer.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
          answer.write(html.slice(0, cut));
          finish = () => answer.end(html.slice(cut));
        } else if ([...late].some((file) => file.test(path))) kept.push({ path, give });
        else give();
      });
      const arrive = async (what: keyof typeof FILES): Promise<void> => {
        const mine = (): typeof kept => kept.filter(({ path }) => FILES[what].test(path));
        await expect.poll(() => mine().length).toBeGreaterThan(0);
        // It may be asked for once more.
        late.delete(FILES[what]);
        for (const { give } of mine()) give();
      };
      // Without waiting for all the parts.
      await page.evaluate(() => void (location.hash = 'partes'));
      const opens = page.reload({ waitUntil: 'domcontentloaded' });
      await expect.poll(() => finish).not.toBeNull();
      // It is asked in each frame: when it says yes, the buttons have had theirs.
      await page.waitForFunction(() => document.readyState === 'loading' && !!document.querySelector('#openCredits'));
      finish!();
      await opens;
      const says = (): Promise<string> => page.$eval('#status', (el) => el.textContent);
      const press = async (): Promise<void> => {
        await page.click('#solo');
        await expect.poll(says).toBe('Cargando la partida…');
      };
      // Before there is anything that can answer, which does as soon as it can.
      await press();
      await arrive('letters');
      await page.waitForFunction(() => document.fonts.status === 'loaded');
      await arrive('drawings');
      await loaded(page);
      await arrive('solo');
      await page.waitForFunction(() => !!window.__ce!.game);
      const places = await page.evaluate(readPlaces);
      expect(Object.keys(places).length).toBeGreaterThan(7);
      expect(Object.entries(places).filter(([, been]) => been.length > 1)).toEqual([]);
    });

  it('however long what it says is, nothing else gets wider, and all of it is in the window', async ({
    expect,
    live: { page },
  }) => {
    await page.setViewport({ width: 640, height: 360 });
    const wide = () => page.$$eval('#play input', (all) => all.map((one) => one.getBoundingClientRect().width));
    const before = await wide();
    // None that the page says by itself is as long as this one.
    await page.$eval('#error', (el) => (el.textContent = 'Revisa tu red y recarga la página. '.repeat(4)));
    expect(await wide()).toEqual(before);
    const { right, height } = await page.$eval('#error', (el) => {
      const box = el.getBoundingClientRect();
      return { right: box.right, height: box.height };
    });
    expect(right).toBeLessThan(640);
    expect(height).toBeGreaterThan(30);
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
