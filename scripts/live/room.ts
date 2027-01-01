import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { Building, Guest, Leg, RUINS, World, savedOf } from '../../packages/shared/src/index.ts';
import { gameScale, menuScale } from '../../packages/client/src/render/framing.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// The room, on what grows out of the beast: who is in it, in any window, and what is left of it when the game starts.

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

/** A page to which what grows around the room comes only when it is told to. */
const late = async (live: Live): Promise<() => void> => {
  let give: (() => void) | null = null;
  live.meet((path, _, goOn) => (/\/assets\/room-/.test(path) ? (give = goOn) : goOn()));
  // Without waiting for all the code, which is never going to be here.
  await live.open(undefined, true);
  await live.page.waitForFunction(() => window.__ce!.parts!.length > 2);
  return () => {
    if (give) give();
    else throw new Error('nobody has asked for the room');
  };
};
/** From then on, each way in which the screen has been: the menu, the room and where what sets off is. */
const watch = (page: Page) =>
  page.evaluate(() => {
    const ways: string[] = [];
    Object.assign(window, { ways });
    const look = (): void => {
      const lobby = document.querySelector<HTMLDialogElement>('#lobby')!,
        { left, top } = document.querySelector('#go')!.getBoundingClientRect(),
        way = lobby.open ? `${lobby.classList.contains('grown') ? 'grown' : 'window'} ${left},${top}` : 'closed';
      const menu = document.querySelector('#menu')!.checkVisibility() ? 'menu ' : '';
      if (ways.at(-1) !== menu + way) ways.push(menu + way);
      requestAnimationFrame(look);
    };
    look();
  });
const waysOf = (page: Page) => page.evaluate(() => (window as unknown as { ways: string[] }).ways);

const readRoom = () => {
  const box = document.querySelector<HTMLDialogElement>('#lobby')!;
  return {
    open: box.open,
    grown: box.classList.contains('grown') && box.classList.contains('carved'),
    seats: [...box.querySelectorAll('#seats li')].map((one) => one.textContent),
    flowers: box.querySelectorAll('#lobbySeats canvas').length,
    grows: box.querySelector('canvas') !== null,
    hud: document.querySelector('#hud')!.checkVisibility({ visibilityProperty: true }),
  };
};
/** Each name, and the colour of the petals of the flower that is over it. */
const ownersOf = () => {
  const middle = (el: Element): number => {
    const { left, width } = el.getBoundingClientRect();
    return left + width / 2;
  };
  const flowers = [...document.querySelectorAll<HTMLCanvasElement>('#lobbySeats canvas')];
  const colorOf = (el: HTMLCanvasElement): string => {
    // All that there is of its petals from the middle up, which is where the stalk does not go.
    const { data, width } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
    const middle = (width - 1) / 2,
      sum = [0, 0, 0];
    for (let y = 0; y < middle; y++)
      for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 4;
        if (Math.hypot(x - middle, y - middle) > 16 && data[at + 3] > 0)
          for (const c of [0, 1, 2]) sum[c] += data[at + c];
      }
    return sum.some((one) => one > 0) ? sum.join(' ') : 'bud';
  };
  return [...document.querySelectorAll('#lobby #seats li')].map((li) => {
    const over = flowers.filter((one) => Math.abs(middle(one) - middle(li)) < 6);
    return `${li.textContent}: ${over.map(colorOf).join(' y ')}`;
  });
};
/** Whether the root goes over any of those who wait. */
const coveredByRoot = () => {
  const { sight } = window.__ce!.view as unknown as { sight: { x: number; y: number; scale: number } };
  const covered: string[] = [];
  for (const root of document.querySelectorAll<HTMLCanvasElement>('#lobbyRoots canvas')) {
    // The shadow is seen through.
    if (root.classList.contains('shade')) continue;
    const box = root.getBoundingClientRect(),
      times = root.width / box.width,
      { data } = root.getContext('2d')!.getImageData(0, 0, root.width, root.height);
    for (const [x, y] of [-31, 31].flatMap((x) => [-31, 31].map((y) => [x, y])))
      for (let dx = -6; dx <= 6; dx += 2)
        for (let dy = -20; dy <= 0; dy += 2) {
          const px = Math.round(((x + dx - sight.x) * sight.scale - box.left) * times),
            py = Math.round(((y + dy - sight.y) * sight.scale - box.top) * times);
          if (px < 0 || py < 0 || px >= root.width || py >= root.height) continue;
          if (data[(py * root.width + px) * 4 + 3] > 0) covered.push(`${x},${y}`);
        }
  }
  return [...new Set(covered)];
};
/** How far its flower is from the middle of each name, and how much there is to scroll. */
const measureRoom = () => {
  const box = document.querySelector('#lobby')!,
    flowers = [...box.querySelectorAll('#lobbySeats canvas')];
  const middle = (el: Element): number => {
    const { left, width } = el.getBoundingClientRect();
    return left + width / 2;
  };
  return {
    far: Math.max(...[...box.querySelectorAll('#seats li')].map((li, i) => Math.abs(middle(li) - middle(flowers[i])))),
    scrolls: [box.scrollHeight - box.clientHeight, box.scrollWidth - box.clientWidth],
    behind: document.elementFromPoint(innerWidth - 5, 5) === box,
  };
};
/** The points that have grown, and how many of them are over what the room says. */
const overText = () => {
  const range = document.createRange();
  const said = document.querySelector('#lobbyText')!,
    pen = document.createElement('canvas').getContext('2d')!;
  range.selectNodeContents(said);
  const text = range.getBoundingClientRect();
  // Over its letters the font leaves some room, where there is nothing to read.
  pen.font = getComputedStyle(said).font;
  const { fontBoundingBoxAscent, actualBoundingBoxAscent } = pen.measureText(said.textContent),
    top = text.top + fontBoundingBoxAscent - actualBoundingBoxAscent;
  let drawn = 0,
    covered = 0;
  for (const el of document.querySelectorAll<HTMLCanvasElement>('#lobbyRoots canvas:not(.shade)')) {
    const box = el.getBoundingClientRect(),
      size = box.width / el.width,
      { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] === 0) continue;
      drawn++;
      const x = box.left + ((i >> 2) % el.width) * size,
        y = box.top + Math.floor((i >> 2) / el.width) * size;
      if (x >= text.left && x < text.right && y >= top && y < text.bottom) covered++;
    }
  }
  return { drawn, covered };
};
const scaleOf = (page: Page) => page.evaluate(() => (window.__ce!.view as unknown as { scale: number }).scale);

describe.concurrent('the room', { timeout: 60_000 }, () => {
  it('shows who is in each seat, in any window, and it is gone when the game starts', async ({ expect, live }) => {
    const { page, manager } = live;
    await page.setViewport({ width: 1280, height: 720 });
    await page.type('#name', 'Ana María');
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const free = 'libre';
    const waiting = { open: true, grown: true, flowers: 4, grows: true, hud: false };
    const room = () => page.evaluate(readRoom);
    await expect.poll(room).toEqual({ ...waiting, seats: ['Ana María (tú)', free, free, free] });
    // The whole beast is behind it, as in the menu.
    await expect.poll(() => scaleOf(page)).toBeCloseTo(menuScale(1280, 720));
    const code = new URL(page.url()).searchParams.get('sala')!;
    for (let i = 0; i < 3; i++) await live.joinRoom(code);
    await expect.poll(room).toEqual({ ...waiting, seats: ['Ana María (tú)', 'Bea', 'Bea', 'Bea'] });
    for (const [width, height] of [
      [640, 360],
      [390, 844],
      [844, 390],
      [960, 540],
      [1920, 1080],
      [1280, 720],
    ]) {
      await page.setViewport({ width, height });
      const now = () => page.evaluate(measureRoom);
      await expect.poll(async () => (await now()).far, { message: `${width}x${height}` }).toBeLessThan(4);
      expect(await now(), `${width}x${height}`).toMatchObject({ scrolls: [0, 0], behind: true });
      // Standing up, the beast is under all that is written.
      if (width > height)
        await expect.poll(() => page.evaluate(coveredByRoot), { message: `${width}x${height}` }).toEqual([]);
    }
    // Its flower closes, and there is a bud again.
    live.leaveLast();
    await expect.poll(room).toEqual({ ...waiting, seats: ['Ana María (tú)', 'Bea', 'Bea', free] });
    await page.click('#go');
    await expect.poll(room).toMatchObject({ open: false, grown: false, grows: false, hud: true });
    await expect.poll(() => scaleOf(page)).toBeCloseTo(gameScale(1280, 720, 1));
    // How it ended takes its place, with its own tree: nothing of the room is left, and nobody plays under it.
    manager.rooms.get(code)!.host.world.hurtBeast(9999);
    await expect.poll(room).toEqual({ open: true, grown: false, seats: [], flowers: 0, grows: true, hud: false });
    expect(await page.$eval('#lobby', (box) => box.classList.contains('told'))).toBe(true);
  });

  it('when somebody in the middle leaves, each one keeps their own flower, and it is said who it was', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await page.setViewport({ width: 1280, height: 720 });
    await page.type('#name', 'Ana');
    await page.click('#create');
    await page.waitForSelector('#lobby.carved');
    const code = new URL(page.url()).searchParams.get('sala')!;
    const news = () => page.$eval('#lobbyNews', (el) => el.textContent);
    expect(await news()).toBe('');
    for (const name of ['Bea', 'Ciro', 'Dora']) {
      await live.joinRoom(code, name);
      await expect.poll(news).toBe(`Ha entrado ${name}.`);
    }
    const owners = () => page.evaluate(ownersOf);
    let last: string[] = [];
    const isOpen = async () => {
      const before = last;
      last = await owners();
      return last.every((one, i) => /: \d+ \d+ \d+$/.test(one) && one === before[i]);
    };
    await expect.poll(isOpen, { interval: 200 }).toBe(true);
    const [ana, , ciro, dora] = last;
    expect(new Set([ana, ciro, dora].map((one) => one.split(': ')[1])).size).toBe(3);
    // Also on the way: the name goes with the flower.
    await page.evaluate(() => {
      const strays: string[] = [];
      Object.assign(window, { strays });
      const middle = (el: Element): number => {
        const { left, width } = el.getBoundingClientRect();
        return left + width / 2;
      };
      const look = (): void => {
        const [, second, third] = document.querySelectorAll('#lobby #seats li');
        const flowers = [...document.querySelectorAll('#lobbySeats canvas')].map(middle);
        if (second.textContent === 'Ciro')
          for (const li of [second, third])
            if (!flowers.some((x) => Math.abs(x - middle(li)) < 6)) strays.push(li.textContent);
        requestAnimationFrame(look);
      };
      look();
    });
    live.leaves(0);
    await expect.poll(owners).toEqual([ana, ciro, dora, 'libre: bud']);
    expect(await news()).toBe('Se ha ido Bea.');
    expect(await page.evaluate(() => (window as unknown as { strays: string[] }).strays)).toEqual([]);
  });

  describe('when what grows around it comes late', () => {
    const slow = test.extend<{ live: Live }>({
      live: async ({ onTestFinished }, use) => {
        const live = new Live(opened.browser, dist);
        onTestFinished(() => live.close());
        await use(live);
      },
    });

    slow('it opens a moment later, already as it is going to be', async ({ expect, live }) => {
      const comes = await late(live),
        { page } = live;
      await watch(page);
      await page.click('#create');
      await expect.poll(() => live.manager.rooms.size).toBe(1);
      comes();
      await page.waitForSelector('#lobby.grown.carved');
      // Never as a window, nor without the menu before.
      const ways = async () => [...new Set((await waysOf(page)).map((way) => way.replace(/ -?[\d.]+,.*/, '')))];
      await expect.poll(ways).toEqual(['menu closed', 'grown']);
    });

    slow('it is a window, and nothing in it moves when that comes', async ({ expect, live }) => {
      const comes = await late(live),
        { page } = live;
      await page.click('#create');
      await page.waitForSelector('#lobby[open]');
      expect(await page.evaluate(readRoom)).toMatchObject({ grown: false, hud: true });
      // It comes in with a short move of its own.
      await page.$eval('#lobby', (el) => Promise.all(el.getAnimations().map(({ finished }) => finished)));
      await watch(page);
      comes();
      await page.waitForFunction(
        () => !(window.__ce!.parts!.at(-1) as unknown as { missing: Map<string, unknown> }).missing.has('room'),
      );
      const frames = () => new Promise((resolve) => setTimeout(resolve, 300));
      await page.evaluate(frames);
      expect(await waysOf(page)).toEqual([expect.stringMatching(/^window /)]);
      await page.click('#go');
      await page.waitForSelector('#lobby:not([open])');
    });
  });

  it('it grows once, and not again while its window comes in', async ({ expect, live: { page } }) => {
    await page.evaluate(() => {
      const seen = { shades: 0 };
      Object.assign(window, { seen });
      new MutationObserver((all) => {
        for (const { addedNodes } of all)
          for (const one of addedNodes) if ((one as Element).classList.contains('shade')) seen.shades++;
      }).observe(document.querySelector('#lobbyRoots')!, { childList: true });
    });
    await page.click('#create');
    // Its last flower is there.
    await page.waitForFunction(() => document.querySelectorAll('#lobbySeats canvas').length === 4);
    await page.waitForFunction(() => document.querySelector('#lobby')!.getAnimations().length === 0);
    expect(await page.evaluate(() => (window as unknown as { seen: { shades: number } }).seen.shades)).toBe(1);
  });

  it('no flower opens before its stalk is there', async ({ expect, live: { page } }) => {
    await page.evaluate(() => {
      const seen = { opened: 0, grown: 0 };
      Object.assign(window, { seen });
      const isDrawn = (el: HTMLCanvasElement): boolean =>
        el
          .getContext('2d')!
          .getImageData(0, 0, el.width, el.height)
          .data.some((value) => value > 0);
      const look = (now: number): void => {
        const all = [...document.querySelectorAll<HTMLCanvasElement>('#lobbyRoots canvas')];
        const flowers = all.filter(({ width, height }) => width === height && width > 15),
          stalks = all.filter(({ width, height }) => width !== height && width < 60 && height < 80);
        if (seen.opened === 0 && flowers.some(isDrawn)) seen.opened = now;
        if (seen.grown === 0 && stalks.length > 0 && stalks.every(isDrawn)) seen.grown = now;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.click('#solo');
    const seen = () => page.evaluate(() => (window as unknown as { seen: { opened: number; grown: number } }).seen);
    await expect.poll(async () => (await seen()).opened).toBeGreaterThan(0);
    const { opened: at, grown } = await seen();
    expect(grown).toBeGreaterThan(0);
    expect(at).toBeGreaterThan(grown);
  });

  it('what sets off is on the screen with all that a room can say', async ({ expect, live: { page } }) => {
    await page.setViewport({ width: 640, height: 360 });
    await page.click('#create');
    await page.waitForSelector('#lobby.carved');
    // A journey under way whose players, all of them with the longest name, are coming back.
    await page.evaluate(() => {
      document
        .querySelectorAll('#lobby #seats li')
        .forEach((li, i) => (li.textContent = `Maximiliana Wu${i === 0 ? ' (tú)' : ' (reconectando)'}`));
      document.querySelector('#lobbyText')!.textContent =
        'La bestia descansa en el pueblo, antes de la etapa 3.\nComparte el código o este enlace:';
      document.querySelector('#lobbyLink')!.textContent = 'https://cosecha.example.com/?sala=WMWM-WMWM';
      document.querySelector('#go')!.textContent = 'Seguir el viaje';
      document.querySelector<HTMLElement>('#anew')!.hidden = false;
      document.querySelector('#difficulty')!.classList.add('fixed');
      document.querySelector('#lobbyNotice')!.textContent = 'Se perdió la conexión. Reconectando…';
    });
    const bottom = () => page.$eval('#go', (el) => el.getBoundingClientRect().bottom);
    await expect.poll(bottom).toBeLessThanOrEqual(360);
    expect(await page.$eval('#lobby', (el) => el.scrollTop)).toBe(0);
    // The difficulty stays at the edge, or its stalk would go over what is read to get to it.
    const left = (what: string) => page.$eval(what, (el) => el.getBoundingClientRect().left);
    expect(await left('#difficulty label:has(:checked)')).toBeCloseTo(await left('#go'));
  });

  it('the link and the code are copied with a click, and marked if the browser does not let it', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await page.click('#create');
    await page.waitForSelector('#lobby.shared');
    const url = page.url(),
      code = new URL(url).searchParams.get('sala');
    await page.evaluate(() => {
      const copied: string[] = [];
      Object.assign(window, { copied });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text: string) => void copied.push(text) },
      });
    });
    const says = (id: string) => page.$eval(id, (el) => el.textContent);
    await page.click('#copyLink');
    await expect.poll(() => says('#copyLink')).toBe('Copiado');
    await page.click('#copyCode');
    await expect.poll(() => says('#copyCode')).toBe('Copiado');
    expect(await page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual([url, code]);
    await expect.poll(() => says('#copyLink')).toBe('Copiar enlace');
    // As over http, where there is none.
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await page.click('#copyLink');
    await expect.poll(() => says('#copyLink')).toBe('Cópialo a mano');
    expect(await page.evaluate(() => getSelection()!.toString())).toBe(url);
  });

  it('alone there are no seats, and its difficulty opens its flower', async ({ expect, live: { page } }) => {
    await page.click('#solo');
    await page.waitForSelector('#lobby[open]');
    const open = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLCanvasElement>('#lobbyRoots canvas')]
          .filter(({ width, height }) => width === height && width > 15)
          .map((el) =>
            el
              .getContext('2d')!
              .getImageData(0, 0, el.width, el.height)
              .data.some((value) => value > 0),
          ),
      );
    // The two difficulties, and what sets off.
    await expect.poll(open).toEqual([true, false, true]);
    await page.click('#difficulty label:last-child');
    await expect.poll(open).toEqual([false, true, true]);
    expect(await page.evaluate(readRoom)).toMatchObject({ seats: [], flowers: 0, grown: true });
    await page.focus('#difficulty :checked');
    await page.keyboard.press('ArrowUp');
    await expect.poll(open).toEqual([true, false, true]);
    await page.click('#go');
    await expect.poll(() => page.evaluate(readRoom)).toMatchObject({ open: false, grows: false, hud: true });
  });

  it.for([
    { width: 1280, height: 720 },
    { width: 640, height: 360 },
  ])(
    'nothing that grows goes over what is said of a journey that waits, at $width x $height',
    async (size, { expect, live: { page } }) => {
      const w = new World(5);
      w.addPlayer(0);
      w.start();
      w.leg = Leg.Village;
      await page.evaluate((text) => localStorage.setItem('ce:village', text), JSON.stringify(savedOf(w)));
      await page.setViewport(size);
      await page.reload();
      await loaded(page);
      await page.click('#solo');
      await page.waitForSelector('#lobby.carved');
      expect(await page.$eval('#lobbyTitle', (el) => el.textContent)).toBe('Tu viaje te espera');
      let before = 0;
      // Until nothing grows any more.
      await expect
        .poll(
          async () => {
            const { drawn } = await page.evaluate(overText),
              still = drawn > 0 && drawn === before;
            before = drawn;
            return still;
          },
          { interval: 400, timeout: 20_000 },
        )
        .toBe(true);
      expect((await page.evaluate(overText)).covered).toBe(0);
      expect(await page.$eval('#go', (el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(size.height);
    },
  );

  it('what could not be is whole on the screen, also in a low window full of villages', async ({
    expect,
    live: { page },
  }) => {
    await page.evaluate(() => {
      const known = ['ABCDEFGH', 'WMWMWMWM', 'K7PQ3RST'].map((code) => ({
        code,
        seat: 0,
        token: 'x',
        levels: 15,
        next: 3,
        at: Date.now(),
      }));
      localStorage.setItem('ce:villages', JSON.stringify(known));
    });
    await page.setViewport({ width: 640, height: 360 });
    await page.reload();
    await loaded(page);
    // As long as the longest of them.
    await page.type('#code', 'AB');
    await page.evaluate(() => {
      new MutationObserver(([{ target }], me) => {
        me.disconnect();
        (target as HTMLElement).textContent = 'El servidor no puede abrir ahora los pueblos guardados. '.repeat(3);
      }).observe(document.querySelector('#error')!, { childList: true });
    });
    await page.click('#join');
    const bottom = () => page.$eval('#error', (el) => [el.textContent.length > 100, el.getBoundingClientRect().bottom]);
    await expect.poll(async () => (await bottom())[0]).toBe(true);
    await page.click('#join');
    expect((await bottom())[1]).toBeLessThanOrEqual(360);
  });

  it('with an inn each one chooses who they go as, sees it on them, and everybody knows who goes as whom', async ({
    expect,
    live: { page, manager },
  }) => {
    await page.setViewport({ width: 640, height: 360 });
    await page.click('#create');
    await page.waitForSelector('#lobby.shared');
    expect(await page.$('#guests:not([hidden])'), 'nothing to choose').toBeNull();
    const { host } = manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!;
    host.world.setVillage({ ...RUINS, works: { [Building.Inn]: { level: 1, given: [], relic: false } } });
    const told = () =>
      page.evaluate(() => {
        const box = document.querySelector('#guests');
        return {
          chosen: box?.querySelector('label:has(:checked) b')?.textContent,
          line: box?.querySelector('p')?.textContent,
          fits: document.querySelector('#go')!.getBoundingClientRect().bottom <= innerHeight,
          painted: [...(box?.querySelectorAll('canvas') ?? [])].map((one) =>
            one
              .getContext('2d')!
              .getImageData(0, 0, one.width, one.height)
              .data.reduce((sum, value) => sum + Number(value > 0), 0),
          ),
        };
      });
    await expect.poll(told).toMatchObject({ chosen: 'Como siempre', fits: true });
    // Once their drawings are here, each of the others has more on them than whoever goes as always.
    await expect
      .poll(async () => {
        const [usual, ...others] = (await told()).painted;
        return usual > 0 && others.length === 2 && others.every((one) => one > usual);
      })
      .toBe(true);
    await page.click('#guests label:nth-of-type(3)');
    await expect
      .poll(told)
      .toMatchObject({ chosen: 'El arriero', line: expect.stringContaining('desde lejos'), fits: true });
    expect(host.world.players.get(0)!.guest).toBe(Guest.Muleteer);
    await page.click('#go');
    await expect.poll(() => page.evaluate(readRoom)).toMatchObject({ open: false });
    expect(host.world.players.get(0)!.guest).toBe(Guest.Muleteer);
  });
});
