import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { Building, Difficulty, EnemyKind, Phase, Upgrade, type World } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { overText } from '../ver/over.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** The window that tells a journey when it ends: who sees it, how it is used and what is there without its code. */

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

const text = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent);
/** Something bites the heart for the last time. */
function lose(world: World): void {
  world.chronicle().today(world).built.push(Building.Granary);
  world.hurtBeast(9999, EnemyKind.Tick);
}
const told = (page: Page): Promise<unknown> => page.waitForSelector('#lobby.told[open]', { timeout: 10_000 });
/** Those of the tree, by lines. */
const played = (page: Page): Promise<string[]> =>
  page.$$eval('#tale .who > div', (all) => all.map((el) => el.textContent));
/**
 * For what depends on how long the tree has been there: on a busy machine, from here anything takes longer than that. The
 * clock of the page stops, and only `pass` moves it. Whoever waits for `told` acts before any timer of the page does.
 */
const stopClock = (page: Page) =>
  page.evaluateHandle(() => {
    const box = document.querySelector('#lobby')!;
    let now = performance.now();
    performance.now = () => now;
    return {
      told: new Promise<void>((resolve) => {
        const look = new MutationObserver(() => {
          if (!box.matches('.told[open]')) return;
          look.disconnect();
          resolve();
        });
        look.observe(box, { attributes: true });
      }),
      pass: (ms: number) => void (now += ms),
      /** The real one again, which is further on. */
      goOn: () => void Reflect.deleteProperty(performance, 'now'),
    };
  });
const isWhole = (page: Page): Promise<boolean> =>
  page.$eval('#lobby', (el) => el.classList.contains('calm') && el.classList.contains('told'));

describe.concurrent('the end of a journey', { timeout: 60_000 }, () => {
  it('a key completes it without choosing anything, and the next one plays again', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const { world } = await live.play(1);
    const clock = await stopClock(page);
    const pressed = clock.evaluate(async ({ told, pass, goOn }) => {
      await told;
      const press = (): { heard: boolean; whole: boolean } => {
        const key = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
        const heard = !document.activeElement!.dispatchEvent(key);
        return { heard, whole: document.querySelector('#lobby')!.classList.contains('calm') };
      };
      const all = [press()];
      pass(690);
      all.push(press());
      pass(10);
      all.push(press());
      goOn();
      return all;
    });
    lose(world);
    // Whoever was still fighting has not asked for anything.
    const early = { heard: true, whole: false };
    expect(await pressed).toEqual([early, early, { heard: true, whole: true }]);
    await page.waitForSelector('#lobby.ready');
    // Whoever hears it is told first what this is.
    expect(await page.$$eval('#lobbyTitle, #tale', (all) => all.map((el) => el.id))).toEqual(['lobbyTitle', 'tale']);
    expect(await text(page, '#tale .story')).toContain('los parásitos');
    expect(await page.$$eval('#tale .who', (all) => all.length)).toBe(2);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('go');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('leave');
    await page.keyboard.press('Escape');
    expect(await page.$('#lobby[open]')).not.toBeNull();
    // For the next one it can be made harder, here as well.
    await page.click('#difficulty label:last-child');
    await expect.poll(() => world.difficulty).toBe(Difficulty.Hard);
    await page.focus('#go');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#lobby:not([open])');
    expect(await page.$eval('#lobby', (el) => el.className)).not.toContain('told');
    expect(await text(page, '#tale')).toBe('');
  });

  it.for([
    ['tapping Space', 'Space', false],
    ['holding Space', 'Space', true],
    ['holding Enter', 'Enter', true],
  ] as const)('the keys of the game choose nothing: %s', async ([, key, isHeld], { expect, live }) => {
    await live.open();
    const { page } = live;
    const { code, world } = await live.play(1);
    lose(world);
    await told(page);
    const taps: Promise<void>[] = [];
    if (isHeld) {
      await sleep(800);
      // The first one completes it, and the others are those that the keyboard repeats.
      for (let i = 0; i < 40; i++) {
        await page.keyboard.down(key);
        await sleep(50);
      }
      await page.keyboard.up(key);
    } else
      // Nobody waits for the page between one and the next one: they would come too far apart from each other.
      for (let i = 0; i < 10; i++) {
        await sleep(300);
        taps.push(page.keyboard.press(key));
      }
    await Promise.all(taps);
    // What it would have asked for has had time to get there.
    await sleep(200);
    expect(await isWhole(page)).toBe(true);
    expect(live.manager.rooms.get(code)!.host.world).toBe(world);
    await live.playAgain();
  });

  it('a click that was a shot chooses nothing either', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const { code, world } = await live.play(1);
    const { members } = live.manager.rooms.get(code)!;
    const all = ['#go', '#difficulty label:last-child', '#leave'];
    const clock = await stopClock(page);
    const shots = clock.evaluate(async ({ told, pass, goOn }, sels) => {
      await told;
      const { classList } = document.querySelector('#lobby')!;
      const shoot = (): { mouse: boolean[]; whole: boolean; ready: boolean } => {
        const mouse = sels.map((sel) => {
          const el = document.querySelector<HTMLElement>(sel)!;
          const { x, y } = el.getBoundingClientRect();
          // What a mouse would find there, and then whoever does not use one.
          const found = el.contains(document.elementFromPoint(x + 9, y + 9));
          el.click();
          return found;
        });
        // As a click does where there is nothing.
        (document.activeElement as HTMLElement).blur();
        return { mouse, whole: classList.contains('calm'), ready: classList.contains('ready') };
      };
      const first = shoot();
      pass(700);
      const second = shoot();
      goOn();
      return [first, second];
    }, all);
    lose(world);
    const nothing = { mouse: [false, false, false], ready: false };
    // The first of the second ones completes it, and there are two more.
    expect(await shots).toEqual([
      { ...nothing, whole: false },
      { ...nothing, whole: true },
    ]);
    await sleep(200);
    expect(live.manager.rooms.get(code)!.host.world).toBe(world);
    expect([world.difficulty, members.size]).toEqual([Difficulty.Normal, 2]);
    await page.waitForSelector('#lobby.ready');
    // And yet the keyboard goes on from there.
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('go');
    await page.click(all[1]);
    await expect.poll(() => world.difficulty).toBe(Difficulty.Hard);
    await page.click('#leave');
    await expect.poll(() => members.size).toBe(1);
  });

  it('the tree is of those who played it, whoever leaves or comes later', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const { code, world } = await live.play(1);
    lose(world);
    await told(page);
    const [mine] = await played(page);
    expect(mine).toMatch(/.\(tú\)$/);
    expect(await played(page)).toEqual([mine, 'Bea']);
    live.leaveLast();
    await expect.poll(() => played(page)).toEqual([mine, 'Bea(se fue)']);
    expect(await text(page, '#tale .others')).toBe('');
    await live.joinRoom(code, 'Eva');
    await expect.poll(() => text(page, '#tale .others')).toBe('También en la sala: Eva');
    expect(await played(page)).toEqual([mine, 'Bea(se fue)']);
    // It has gone on growing meanwhile.
    expect(await isWhole(page)).toBe(false);
  });

  it('whoever comes later is not among them, and is told which difficulty there is', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const code = await live.friendsRoom();
    await live.joinRoom(code, 'Dani');
    const { host } = live.manager.rooms.get(code)!;
    host.command(0, { t: 'start' });
    lose(host.world);
    host.command(0, { t: 'difficulty', difficulty: Difficulty.Hard });
    live.leaveLast();
    await expect.poll(() => host.playerCount).toBe(1);
    await page.type('#name', 'Eva');
    await page.type('#code', code);
    await page.click('#join');
    await told(page);
    await expect.poll(() => text(page, '#tale .others')).toBe('También en la sala: Eva (tú)');
    expect(await played(page)).toEqual(['Bea', 'Alguien(se fue)']);
    const seen = await page.$$eval('#difficulty :is(legend, b)', (all) =>
      all.filter((el) => el.checkVisibility()).map((el) => el.textContent),
    );
    expect(seen).toEqual(['Dificultad · la elige Bea', 'Alta']);
    const radio = (await page.$('#difficulty input:checked'))!;
    expect(await page.accessibility.snapshot({ root: radio })).toMatchObject({
      role: 'radio',
      name: expect.stringContaining('Alta'),
      checked: true,
      disabled: true,
    });
  });

  it('in the smallest window, the longest names and the biggest numbers fit', async ({ expect, live }) => {
    await live.open((page) => page.setViewport({ width: 640, height: 360 }));
    const { page } = live;
    const long = 'W'.repeat(14);
    await page.type('#name', long);
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const code = new URL(page.url()).searchParams.get('sala')!;
    for (let i = 1; i < 4; i++) await live.joinRoom(code, long);
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    const { world } = live.manager.rooms.get(code)!.host;
    for (const one of world.players.values()) one.upgrades = [Upgrade.GoodHand, Upgrade.HardGrain, Upgrade.BigRation];
    Object.assign(world.chronicle().today(world), { shot: 9999, fed: 9999 });
    lose(world);
    await told(page);
    const rights = await page.$$eval('#tale .who > div, #tale .who > span, #tale .choices > *', (all) =>
      all.map((el) => {
        // As wide as what is inside, whatever its box says.
        const inside = document.createRange();
        inside.selectNodeContents(el);
        return (el.matches('div') ? el.lastElementChild! : inside).getBoundingClientRect().right;
      }),
    );
    expect(Math.max(...rights)).toBeLessThanOrEqual(640);
    // Those on the left do not get to the middle.
    const left = await page.$eval('#tale .who > div', (el) => el.getBoundingClientRect().right);
    expect(left).toBeLessThan(230);
    const icons = await page.$$eval('#tale .who > div', (all) =>
      all.map((el) => new Set([...el.querySelectorAll('canvas')].map((one) => one.getBoundingClientRect().top)).size),
    );
    expect(icons).toEqual([1, 1, 1, 1]);
    expect(await text(page, '#tale .choices > b')).toBe('9999 disparados, 9999 para la bestia');
    // And the tree does not go over any of it, however it ended.
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    for (const phase of [Phase.Lost, Phase.Won]) {
      world.phase = phase;
      await page.reload();
      await page.waitForSelector(phase === Phase.Won ? '#lobby.won.ready' : '#lobby.told.ready');
      const { drawn, covered } = await page.evaluate(overText);
      expect(drawn).toBeGreaterThan(0);
      expect(covered).toEqual([]);
      // Nobody is drawn over anybody else, nor over what is told.
      const faces = await page.evaluate(() => {
        const boxes = (sel: string) =>
            [...document.querySelectorAll(sel)]
              .map((el) => el.getBoundingClientRect())
              .filter(({ width }) => width > 0),
          people = boxes('#tale > canvas.said'),
          words = boxes('#tale .stays > *, #tale .who > *');
        const meets = (a: DOMRect, b: DOMRect): boolean =>
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        return {
          people: people.length,
          met: people.flatMap((one, i) => [...people.slice(i + 1), ...words].filter((other) => meets(one, other)))
            .length,
        };
      });
      expect(faces).toEqual({ people: 4, met: 0 });
    }
  });

  it('whoever reloads reads the same', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const { world } = await live.play(0);
    lose(world);
    await told(page);
    const first = await text(page, '#tale');
    await page.reload();
    await loaded(page);
    await told(page);
    expect(await text(page, '#tale')).toBe(first);
    // There was only one in the room: whoever hears it is told so as well, and only once.
    world.phase = Phase.Won;
    await page.reload();
    await loaded(page);
    await page.waitForSelector('#lobby.won');
    expect(await text(page, '#lobbyTitle')).toBe('¡Llegaste!');
    expect(await text(page, '#tale .story')).toMatch(/^Cruzaste /);
    expect(await page.$eval('#lobbyText', (el) => el.checkVisibility())).toBe(false);
  });

  it('for whoever asks for calm it is whole from the start', async ({ expect, live }) => {
    await live.open((page) => page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]));
    const { page } = live;
    const { world } = await live.play(0);
    lose(world);
    await told(page);
    expect(await isWhole(page)).toBe(true);
    await live.playAgain();
  });

  it('without its code it still says how it ended, and lets go on', async ({ expect, live }) => {
    const errors: unknown[] = [];
    live.meet((path, answer, give) => {
      if (/\/end-[^/]*\.js$/.test(path)) answer.writeHead(404).end();
      else give();
    });
    await live.open(async (page) => void page.on('pageerror', (error) => errors.push(error)));
    const { page } = live;
    const { world } = await live.play(0);
    lose(world);
    await page.waitForSelector('#lobby[open]');
    expect(await page.$eval('#lobbyTitle', (el) => el.checkVisibility())).toBe(true);
    expect(await text(page, '#lobbyTitle')).toBe('La bestia cayó');
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    expect(errors).toEqual([]);
  });
});
