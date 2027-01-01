import type { HTTPRequest, Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import type { Later } from '../../packages/client/src/download.ts';
import type { Game } from '../../packages/client/src/game.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, hurryParts, loaded } from '../ver/live.ts';
import { arrives, come, takesItsTime } from '../ver/scene.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** What is needed to play arrives after the menu: whoever is faster than the network, or has a bad one, gets in too. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

type Fate = 'arrives' | 'waits' | 'fails' | 'gone';
interface Door {
  live: Live;
  /** What happens from now on with the code of a game, and with whatever was waiting. The rest of the files arrive. */
  code: (fate: Fate) => void;
  /** `never`: the files that neither come nor fail. */
  open: (fate: Fate, never?: RegExp) => Promise<Page>;
  /** What the menu says, whether its buttons can be pressed and what is written in it. */
  menu: () => Promise<{ status: string; error: string; free: boolean; name: string; room: string }>;
}

/** When the scene was over and when something was asked for. `both`: that was not the only thing to look at. */
interface FirstVisit {
  over: number;
  asks: number;
  later: number;
  both: boolean;
}

const it = test.extend<{ door: Door }>({
  door: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    let now: Fate = 'arrives';
    const waiting: HTTPRequest[] = [];
    const meet = (request: HTTPRequest): void => {
      if (now === 'waits') waiting.push(request);
      else if (now === 'arrives') void request.continue();
      else void request.respond({ status: now === 'gone' ? 404 : 503 });
    };
    const code = (fate: Fate): void => {
      now = fate;
      for (const request of waiting.splice(0)) meet(request);
    };
    await use({
      live,
      code,
      async open(fate, never) {
        now = fate;
        await live.open(async (page) => {
          await page.setRequestInterception(true);
          page.on('request', (request) => {
            if (never?.test(request.url())) return;
            if (/\/assets\/(play|solo)-/.test(request.url())) meet(request);
            else void request.continue();
          });
        }, true);
        return live.page;
      },
      menu: () =>
        live.page.evaluate(() => {
          const text = (id: string) => document.querySelector(id)!.textContent;
          const written = (id: string) => document.querySelector<HTMLInputElement>(id)!.value;
          const { disabled } = document.querySelector<HTMLButtonElement>('#create')!;
          return {
            status: text('#status'),
            error: text('#error'),
            free: !disabled,
            name: written('#name'),
            room: written('#code'),
          };
        }),
    });
  },
});

/** Reloads, and does not wait for all the code: the address of a room does not say so. */
async function again(page: Page): Promise<void> {
  await page.evaluate(() => history.replaceState(null, '', '#partes'));
  await page.reload();
  await opens(page);
}

async function opens(page: Page): Promise<void> {
  await loaded(page);
  await hurryParts(page);
}

const LOADS = 'Cargando la partida…';
const RETURNS = 'Volviendo a tu partida…';
/** Somebody's room, to go into. */
async function roomOf({ live }: Door): Promise<string> {
  const { page } = live;
  await page.click('#create');
  await page.waitForSelector('#lobby[open]');
  return new URL(page.url()).searchParams.get('sala')!;
}
const inLobby = (page: Page) => page.waitForSelector('#lobby[open]');
const playersOf = ({ live }: Door, code: string): number => live.manager.rooms.get(code)!.host.world.players.size;

describe.concurrent('entering before the code of a game has arrived', { timeout: 60_000 }, () => {
  it.for(['#create', '#solo'])('%s answers at once and starts by itself', async (button, { expect, door }) => {
    const page = await door.open('waits');
    await page.type('#name', 'Ana');
    await page.click(button);
    expect(await door.menu()).toEqual({ status: LOADS, error: '', free: true, name: 'Ana', room: '' });
    door.code('arrives');
    await inLobby(page);
    expect(await page.$eval('#team', (el) => el.textContent)).toContain('Ana');
    expect((await door.menu()).status).toBe('');
  });

  it('from a link to a room: if it fails it says so, keeps what was written, and the next try gets in', async ({
    expect,
    door,
  }) => {
    const { live } = door;
    await door.open('arrives');
    const code = await roomOf(door);
    // Another one, who has only the link.
    const context = await live.browser.createBrowserContext();
    try {
      const page = await context.newPage();
      await page.setRequestInterception(true);
      let now: Fate = 'fails';
      const waiting: HTTPRequest[] = [];
      page.on('request', (request) => {
        if (now === 'arrives' || !/\/assets\/play-/.test(request.url())) void request.continue();
        else if (now === 'waits') waiting.push(request);
        else void request.respond({ status: 503 });
      });
      await page.goto(`${live.page.url()}#partes`);
      await opens(page);
      const read = (id: string) => page.$eval(id, (el) => (el as HTMLInputElement).value);
      await page.type('#name', 'Bea');
      // It does not fail before anybody has read that it was on its way.
      now = 'waits';
      await page.click('#join');
      expect(await page.$eval('#status', (el) => el.textContent)).toBe(LOADS);
      now = 'fails';
      for (const request of waiting) void request.respond({ status: 503 });
      await page.waitForFunction(() => document.querySelector('#error')!.textContent !== '', { timeout: 30_000 });
      expect(await page.$eval('#error', (el) => el.textContent)).toMatch(/^No se pudo cargar .* prueba otra vez\.$/);
      expect([await read('#name'), await read('#code')]).toEqual(['Bea', code]);
      now = 'arrives';
      await page.click('#join');
      await inLobby(page);
      expect(playersOf(door, code)).toBe(2);
    } finally {
      await context.close();
    }
  });

  it('reloading in the middle of a game goes back to the same seat, also if it took a while', async ({
    expect,
    door,
  }) => {
    const page = await door.open('arrives');
    const { code, world } = await door.live.play(0);
    door.code('waits');
    await again(page);
    // Whoever does not want to wait can start something else.
    expect(await door.menu()).toMatchObject({ status: RETURNS, error: '', free: true, room: code });
    const { tick } = world;
    door.code('arrives');
    await expect.poll(door.live.tick).toBeGreaterThan(tick);
    expect(playersOf(door, code)).toBe(1);
  });

  it('reloading without a network says how to go back, and the seat is still there', async ({ expect, door }) => {
    const page = await door.open('arrives');
    const { code } = await door.live.play(0);
    door.code('fails');
    await again(page);
    await page.waitForFunction(() => document.querySelector('#error')!.textContent !== '', { timeout: 30_000 });
    expect((await door.menu()).error).toMatch(/recarga la página para volver/);
    door.code('arrives');
    await page.reload();
    await expect.poll(door.live.tick).toBeGreaterThan(0);
    expect(playersOf(door, code)).toBe(1);
  });

  it.for(['the network comes back', 'they join their own room'])(
    'whoever could not go back does when %s, and takes up one seat',
    async (how, { expect, door }) => {
      const page = await door.open('arrives');
      const { code } = await door.live.play(0);
      door.code('fails');
      await again(page);
      await page.waitForFunction(() => document.querySelector('#error')!.textContent !== '', { timeout: 30_000 });
      door.code('arrives');
      if (how === 'they join their own room') await page.click('#join');
      else await page.evaluate(() => dispatchEvent(new Event('online')));
      await expect.poll(door.live.tick).toBeGreaterThan(0);
      expect(playersOf(door, code)).toBe(1);
    },
  );

  it('whoever wanted to play alone can make a room if what they wait for does not come', async ({ expect, door }) => {
    const page = await door.open('arrives', /\/assets\/solo-/);
    await opens(page);
    await page.waitForFunction(() => window.__ce!.parts!.length > 2);
    await page.click('#solo');
    expect(await door.menu()).toMatchObject({ status: LOADS, free: true });
    await page.click('#create');
    await inLobby(page);
    expect(await page.$eval('#lobbyTitle', (el) => el.textContent)).toMatch(/^Sala /);
  });

  it('a code that was written is still there after a reload, until it has been used', async ({ expect, door }) => {
    const page = await door.open('arrives');
    const code = await roomOf(door);
    const context = await door.live.browser.createBrowserContext();
    try {
      const other = await context.newPage();
      await other.goto(new URL('/#partes', page.url()).href);
      await opens(other);
      await other.type('#code', code);
      await other.reload();
      await opens(other);
      const written = () => other.$eval('#code', (el) => (el as HTMLInputElement).value);
      expect(await written()).toBe(code);
      await other.click('#join');
      await inLobby(other);
      expect(await other.evaluate(() => sessionStorage.getItem('ce:code'))).toBe(null);
    } finally {
      await context.close();
    }
  });

  it.for([
    ['is blocked', '#create'],
    ['is blocked', '#solo'],
    ['is full', '#create'],
    ['is full', '#solo'],
  ] as const)(
    'with what the browser keeps for a page, which %s, %s starts a game',
    async ([how, button], { expect, door }) => {
      const { live } = door,
        failed: unknown[] = [];
      await live.open(async (page) => {
        page.on('pageerror', (error) => failed.push(error));
        await page.evaluateOnNewDocument((isBlocked) => {
          const no = (): never => {
            throw new DOMException('no', isBlocked ? 'SecurityError' : 'QuotaExceededError');
          };
          if (!isBlocked) Storage.prototype.setItem = no;
          else for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { get: no });
        }, how === 'is blocked');
      }, true);
      const { page } = live;
      await opens(page);
      await page.type('#name', 'Ana');
      await page.type('#code', 'AB');
      await page.click(button);
      await inLobby(page);
      expect(await page.$eval('#team', (el) => el.textContent)).toContain('Ana');
      await page.click('#go');
      await expect.poll(live.tick).toBeGreaterThan(0);
      // What the page cannot keep holds while it is open.
      await page.waitForFunction(() => (window.__ce!.game as unknown as Game)['controls'].enabled);
      await page.keyboard.press('Escape');
      const said = new Set<string | null>();
      for (let i = 0; i < 2; i++) {
        await page.click('#pauseGuide');
        said.add(await page.$eval('#pauseGuide', (el) => el.textContent));
      }
      expect(said).toEqual(new Set(['Quitar la guía', 'Repetir la guía']));
      expect(failed).toEqual([]);
    },
  );

  it('the first time of all, the beast asks for something once the scene that opens the game is over, and with no map', async ({
    expect,
    door,
  }) => {
    const { live } = door;
    await live.open();
    await live.forget();
    const { page } = live;
    // In a smaller one there is no room for the map.
    await page.setViewport({ width: 1280, height: 720 });
    await takesItsTime(page);
    await come(page);
    await arrives(page);
    await page.evaluate(() => {
      const seen: FirstVisit = { over: 0, asks: 0, later: 0, both: false };
      Object.assign(window, { seen });
      (function look(): void {
        const has = (sel: string) => document.querySelector(sel) !== null,
          now = performance.now(),
          { isTold } = window.told().prologue;
        if (!isTold) seen.over ||= now;
        if (has('#lesson.on')) {
          if (seen.asks === 0) seen.both = isTold || has('#banner.show > span');
          seen.asks ||= now;
        }
        seen.both ||= has('#journey.show');
        // What came out with it would be there by then.
        if (seen.asks > 0 && now - seen.asks > 500) seen.later = now;
        else requestAnimationFrame(look);
      })();
    });
    await page.keyboard.press('Space');
    await page.waitForFunction(() => !window.told().prologue.isTold);
    await page.click('#solo');
    await inLobby(page);
    await page.click('#go');
    const seen = await page.waitForFunction(() => {
      const all = (window as unknown as { seen: FirstVisit }).seen;
      return all.later > 0 && all;
    });
    const { over, asks, both } = (await seen.jsonValue()) as FirstVisit;
    expect(both).toBe(false);
    // What sounded in it has died away.
    expect(asks - over).toBeGreaterThan(1000);
  });

  it('whoever does what the beast asks for first, and only walks towards it, gets to feed it', async ({
    expect,
    door: { live },
  }) => {
    await live.open();
    await live.forget();
    const { page } = live;
    const { world } = await live.play(0);
    const me = world.players.get(0)!;
    const units = (): number => world.stock.reduce((a, b) => a + b);
    const asks = () => page.$eval('#lesson.on', (el) => el.textContent).catch(() => '');
    await expect.poll(asks, { timeout: 15_000 }).toMatch(/Acércate, que tengo hambre$/);
    const said = await page.evaluateHandle(() => {
      const el = document.querySelector('#lesson > span')!,
        texts: string[] = [];
      new MutationObserver(() => texts.push(el.textContent)).observe(el, { childList: true });
      return texts;
    });
    await page.keyboard.down('KeyD');
    // All the way, until the edge of the shell does not let them go on.
    await expect.poll(() => me.mover.x, { timeout: 15_000 }).toBeGreaterThan(287);
    await expect.poll(asks).toMatch(/^E · Dame .+, que tengo hambre$/);
    // It did not ask them to come closer again on their way there.
    expect(await said.jsonValue()).toHaveLength(1);
    const before = units();
    await page.keyboard.press('KeyE');
    await expect.poll(units).toBe(before - 1);
    await page.keyboard.up('KeyD');
  });

  it('whoever changes their mind while they go back gets only what they asked for last', async ({ expect, door }) => {
    const page = await door.open('arrives');
    const { code } = await door.live.play(0);
    door.code('waits');
    await again(page);
    await page.click('#solo');
    door.code('arrives');
    await inLobby(page);
    expect(await page.$eval('#lobbyTitle', (el) => el.textContent)).toBe('Jugar solo');
    expect([...door.live.manager.rooms.keys()]).toEqual([code]);
  });

  it.for(['#create', '#solo', '#join'])(
    'with a newer version since the menu was opened, %s reloads and goes on to what was asked for',
    async (button, { expect, door }) => {
      const page = await door.open('arrives');
      await opens(page);
      await page.waitForFunction(() => (window.__ce!.parts as Later<string>[]).every((one) => !one['running']));
      const { reloads } = door.live.publish();
      await page.type('#name', 'Ana');
      let code = '';
      if (button === '#join') {
        // Somebody's room, made without the page.
        code = await door.live.friendsRoom();
        // An invitation that was changed for another code does not win over it after the reload.
        await page.evaluate(() => history.replaceState(null, '', '?sala=ZZZZ#partes'));
        await page.type('#code', code);
      }
      await page.click(button);
      await inLobby(page);
      expect(reloads()).toBe(1);
      expect(await page.$eval('#team', (el) => el.textContent)).toContain('Ana');
      if (code) expect(playersOf(door, code)).toBe(2);
      expect(await page.evaluate(() => sessionStorage.getItem('ce:wish'))).toBe(null);
    },
  );

  it.for([
    ['the server says that it still has the rest', false],
    ['the server does not say anything of the rest', true],
  ] as const)(
    'in a version that the server no longer has, not even after reloading once, it says so: %s',
    async ([, isSilent], { expect, door }) => {
      const page = await door.open('gone');
      let menus = 0;
      page.on('request', (request) => void (menus += Number(request.isNavigationRequest())));
      // Why each file did not come, in case it says something else.
      const warned: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'warn') warned.push(message.text());
      });
      await opens(page);
      // The code is given up while the page still waits for that answer.
      if (isSilent)
        door.live.meet((path, _answer, give) => {
          if (menus > 0 || !path.endsWith('.js')) give();
        });
      await page.click('#create');
      await page.waitForFunction(() => document.querySelector('#error')?.textContent !== '', { timeout: 60_000 });
      const { error } = await door.menu();
      expect(error, warned.join('\n')).toBe('Hay una versión nueva del juego. Recarga la página.');
      expect(menus).toBe(1);
    },
  );

  it('with a server that does not answer, it starts all the same', async ({ expect, door }) => {
    const page = await door.open('arrives');
    await page.waitForFunction(() => (window.__ce!.parts as Later<string>[]).slice(0, 2).every((one) => one.isDone));
    door.live.meet(() => {});
    await page.click('#solo');
    await inLobby(page);
    expect((await door.menu()).status).toBe('');
  });

  it('alone, the menu is enough: from then on it works without a network', async ({ expect, door }) => {
    const page = await door.open('arrives');
    await page.waitForFunction(() => (window.__ce!.parts as Later<string>[]).slice(0, 2).every((one) => one.isDone));
    await page.setOfflineMode(true);
    await page.click('#solo');
    await inLobby(page);
    await page.click('#go');
    await expect.poll(door.live.tick).toBeGreaterThan(30);
  });
});
