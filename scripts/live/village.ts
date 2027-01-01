import { mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import type { Game } from '../../packages/client/src/game.ts';
import type { View } from '../../packages/client/src/render/view.ts';
import { goesAs } from '../../packages/client/src/who-texts.ts';
import { villagesIn } from '../../packages/server/src/villages.ts';
import {
  Biome,
  Building,
  EnemyKind,
  Feat,
  Guest,
  Leg,
  Phase,
  RUINS,
  STOP,
  Upgrade,
  type GameHost,
  type World,
} from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { overText, settled } from '../ver/over.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// Going away from the village and coming back another day, with the real server and the browser that remembers it.

const DIR = resolve(import.meta.dirname, '../../.verify');
let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const it = test.extend<{ live: Live }>({
  live: async ({ onTestFinished }, use) => {
    const folder = mkdtempSync(`${DIR}/pueblos-`);
    const villages = villagesIn(folder, () => {});
    const live = new Live(opened.browser, dist, villages);
    onTestFinished(async () => {
      await live.close();
      await villages.settled();
      rmSync(folder, { recursive: true, force: true });
    });
    await live.open();
    await use(live);
  },
});

/** The last thing before the beast lies down, in the first stretch. */
const NEARLY = { leg: Leg.Descent, clock: STOP.arrives - 2, enemies: [], food: 90 };
const text = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent);
const lobby = (page: Page): Promise<unknown> => page.waitForSelector('#lobby[open]');

/** With its inn whole, and one of the hats. */
const HOSTED = {
  ...RUINS,
  works: { [Building.Inn]: { level: 2, given: [], relic: false } },
  feats: [Feat.Queen],
};

/** What the tree says under who to go as, for the next one. */
const overTale = (): string[] => {
  const boxes = (sel: string) =>
    [...document.querySelectorAll(sel)].flatMap((el) => {
      const inside = document.createRange();
      inside.selectNodeContents(el);
      return [...inside.getClientRects()].map((box) => ({ says: el.textContent, box }));
    });
  const choices = boxes('#going p:first-of-type').filter(({ box }) => box.width > 0);
  return boxes('#tale .said, #difficulty').flatMap(({ says, box }) =>
    choices.some(
      ({ box: { left, right, top, bottom } }) =>
        left < box.right && right > box.left && top < box.bottom && bottom > box.top,
    )
      ? says
      : [],
  );
};

describe.concurrent('a village that is kept', { timeout: 60_000 }, () => {
  it('a room gets a code at the village, and the menu goes back to it, in the same seat', async ({ expect, live }) => {
    const { page } = live;
    const { code: room, world } = await live.play(1);
    Object.assign(world, { ...NEARLY, village: { ...world.village, relics: [Biome.Forest] } });
    world.players.get(0)!.upgrades = [Upgrade.HeavyPulp];
    await page.waitForFunction(() => localStorage.getItem('ce:villages') !== null);
    await page.keyboard.press('Escape');
    const says = await text(page, '#pauseVillage');
    const code = /pueblo=([A-Z2-9]{8})$/.exec(says)![1];
    expect(says).toContain(`${code.slice(0, 4)}-${code.slice(4)}`);
    await page.click('#pauseLeave');
    await page.waitForSelector('.village button');
    expect(await text(page, '#latest')).toMatch(/sigue en la etapa 2 · 0 obras · hoy/);
    // The other one goes away too, and nothing is left but the file.
    live.manager.shutdown();
    live.manager['closing'] = false;
    expect(live.manager.rooms.size).toBe(0);

    await loaded(page);
    await page.click('.village button');
    await lobby(page);
    expect(await text(page, '#go')).toBe('Seguir el viaje');
    expect(await text(page, '#lobbyText')).toContain('Quedan 2 etapas');
    expect(await page.$eval('#difficulty', (el) => (el as HTMLFieldSetElement).disabled)).toBe(true);
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    const [again] = live.manager.rooms.values();
    expect(again.code).not.toBe(room);
    expect(again.host.world).toMatchObject({ phase: Phase.Playing, leg: Leg.Village });
    expect(again.host.world.players.get(0)!.upgrades).toEqual([Upgrade.HeavyPulp]);
  });

  it('what each building asks for waits until the letters that say where they are have gone', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    const { world } = await live.play(0);
    await page.evaluate(() => {
      const seen = { titles: 0, both: 0, asks: 0 };
      Object.assign(window, { seen });
      const look = (): void => {
        const { village } = (window.__ce!.view as unknown as View).beast,
          houses = village ? village['houses'] : [];
        seen.asks = houses.flatMap(({ wants }) => wants.sprites).filter(({ visible }) => visible).length;
        const isTitled = document.querySelector('#banner.under.show') !== null;
        seen.titles += Number(isTitled);
        seen.both += Number(isTitled && seen.asks > 0);
        requestAnimationFrame(look);
      };
      look();
    });
    const seen = () => page.evaluate(() => (window as unknown as { seen: Record<string, number> }).seen);
    Object.assign(world, NEARLY);
    await page.waitForSelector('#banner.under.show');
    await expect.poll(async () => (await seen()).asks, { timeout: 20_000 }).toBeGreaterThan(20);
    const { titles, both } = await seen();
    expect(titles).toBeGreaterThan(0);
    expect(both).toBe(0);
  });

  it.for(['.village button', '#join'])(
    'with a newer version since the menu was opened, %s reloads and goes on to the same seat of the village',
    async (button, { expect, live }) => {
      const { page } = live;
      const { world } = await live.play(0);
      Object.assign(world, { ...NEARLY, village: { ...world.village, relics: [Biome.Forest] } });
      world.players.get(0)!.upgrades = [Upgrade.HeavyPulp];
      await page.waitForFunction(() => localStorage.getItem('ce:villages') !== null);
      await page.keyboard.press('Escape');
      await page.click('#pauseLeave');
      await page.waitForSelector('.village button');
      const code = (await text(page, '.village b')).slice(-9);
      if (button === '#join') await page.goto(`${new URL(page.url()).origin}/#pueblo=${code}`);
      await loaded(page);
      const { reloads } = live.publish();
      await page.click(button);
      await lobby(page);
      expect(reloads()).toBe(1);
      expect(await text(page, '#go')).toBe('Seguir el viaje');
      const [room] = live.manager.rooms.values();
      expect(room.host.world.players.get(0)!.upgrades).toEqual([Upgrade.HeavyPulp]);
    },
  );

  it('a link opens it in a browser that had never been there, and one that does not exist is told', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    const { world } = await live.play(0);
    Object.assign(world, { ...NEARLY, village: { ...world.village, relics: [Biome.Forest] } });
    await expect.poll(() => page.evaluate(() => localStorage.getItem('ce:villages'))).toContain('code');
    const link = await page.evaluate(() => {
      const [{ code }] = JSON.parse(localStorage.getItem('ce:villages')!) as [{ code: string }];
      localStorage.clear();
      sessionStorage.clear();
      return `${location.origin}/#pueblo=${code}`;
    });
    await page.goto(link);
    await loaded(page);
    await page.click('#join');
    // It is still open, so it is the same one.
    await expect.poll(live.tick).toBeGreaterThan(0);
    expect(live.manager.rooms.size).toBe(1);

    await page.goto(link.replace(/\w{8}$/, 'ZZZZ-ZZZZ'));
    await loaded(page);
    await page.evaluate(() => {
      const known = { code: 'ZZZZZZZZ', seat: 0, token: '', at: Date.now(), levels: 0, next: null };
      localStorage.setItem('ce:villages', JSON.stringify([known]));
    });
    await page.click('#join');
    await expect.poll(() => text(page, '#error')).toContain('no está en el servidor');
    // The menu shows the last ones, and the rest are one click away.
    await page.evaluate(() => {
      const [one] = JSON.parse(localStorage.getItem('ce:villages')!) as object[];
      const more = ['AAAAAAAA', 'BBBBBBBB', 'CCCCCCCC'].map((code) => ({ ...one, code }));
      localStorage.setItem('ce:villages', JSON.stringify([one, ...more]));
    });
    await page.reload();
    await loaded(page);
    expect(await page.$$('.village .away')).toHaveLength(3);
    await page.click('#villages > button');
    expect(await page.$$('.village .away')).toHaveLength(4);
    await page.evaluate(() => {
      const [one] = JSON.parse(localStorage.getItem('ce:villages')!) as object[];
      localStorage.setItem('ce:villages', JSON.stringify([one]));
    });
    await page.reload();
    await loaded(page);
    // Only who plays decides that they do not want its code any more: the server may find it tomorrow.
    expect(await page.$$('.village .away')).toHaveLength(1);
    await page.click('.village .away');
    expect(await page.$$('.village .away')).toHaveLength(1);
    await page.click('.village .away');
    expect(await page.$$('.village .away')).toHaveLength(0);
    expect(await page.evaluate(() => localStorage.getItem('ce:villages'))).toBe('[]');
    await page.$eval('#code', (el) => ((el as HTMLInputElement).value = 'ABCD-EFG0'));
    await page.click('#join');
    expect(await text(page, '#error')).toContain('Ningún código lleva 0');
  });

  it('alone, the browser keeps it: going away is not losing it, and another journey starts with the same village', async ({
    expect,
    live: { page },
  }) => {
    const enter = async (): Promise<void> => {
      await page.waitForSelector('#solo:not(:disabled)');
      await page.click('#solo');
      await lobby(page);
    };
    const go = async (): Promise<void> => {
      await page.click('#go');
      await page.waitForSelector('#lobby:not([open])');
    };
    const read = () =>
      page.evaluate(() => {
        const { host } = (window.__ce!.game as unknown as Game)['link'] as unknown as { host: GameHost };
        const { leg, stretch, day, village } = host.world;
        return { leg, stretch, day, relics: village.relics.length };
      });
    const set = (change: Partial<World>): Promise<void> =>
      page.evaluate((what) => {
        const { host } = (window.__ce!.game as unknown as Game)['link'] as unknown as { host: GameHost };
        Object.assign(host.world, what);
      }, change);
    await enter();
    expect(await page.$eval('#anew', (el) => (el as HTMLElement).hidden)).toBe(true);
    await go();
    await set({ ...NEARLY, day: 4, village: { v: 1, relics: [Biome.Forest], works: {} } });
    await expect.poll(async () => (await read()).leg).toBe(Leg.Village);
    await page.reload();
    await loaded(page);
    await enter();
    expect(await text(page, '#lobbyTitle')).toBe('Tu viaje te espera');
    await go();
    expect(await read()).toMatchObject({ leg: Leg.Village, day: 4, relics: 1 });
    await page.keyboard.press('Escape');
    expect(await text(page, '#pauseText')).toContain('otro día sigues desde el último pueblo');
    await page.click('#pauseLeave');
    await page.waitForSelector('#menu:not([hidden])');
    await loaded(page);
    await enter();
    await page.click('#anew');
    expect(await text(page, '#sureText')).toContain('la etapa 2');
    await page.click('#sureGo');
    await expect.poll(() => text(page, '#go')).toBe('Zarpar');
    await go();
    expect(await read()).toEqual({ leg: Leg.Road, stretch: 0, day: 1, relics: 1 });
  });

  it('with an inn each one chooses who they go as, sees it on them, and everybody knows who goes as whom', async ({
    expect,
    live: { page, manager },
  }) => {
    await page.setViewport({ width: 640, height: 360 });
    await page.click('#create');
    await page.waitForSelector('#lobby.shared');
    expect(await page.$('#going:not([hidden])'), 'nothing to choose').toBeNull();
    let { host } = manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!;
    host.world.setVillage(HOSTED);
    const told = () =>
      page.evaluate(() => ({
        line: document.querySelector('#going')?.textContent,
        fits: document.querySelector('#go')!.getBoundingClientRect().bottom <= innerHeight,
      }));
    await expect.poll(told).toMatchObject({ line: expect.stringContaining('Vas como siempre'), fits: true });
    await page.click('#whoOpen');
    await page.waitForSelector('#who.grown');
    const painted = () =>
      page.$$eval('#whoGuests canvas', (all) =>
        (all as HTMLCanvasElement[]).map((one) =>
          one
            .getContext('2d')!
            .getImageData(0, 0, one.width, one.height)
            .data.reduce((sum, value) => sum + Number(value > 0), 0),
        ),
      );
    // Once their drawings are here, each of the others has more on them than whoever goes as always.
    await expect
      .poll(async () => {
        const [usual, ...others] = await painted();
        return usual > 0 && others.length === 4 && others.every((one) => one > usual);
      })
      .toBe(true);
    const seen = () =>
      page.evaluate(() => ({
        says: document.querySelector('#who .says b')!.textContent,
        asks: document.querySelector('#who .asks')!.textContent,
        chosen: document.querySelector('#whoGuests label:has(:checked) b')!.textContent,
        fits: document.querySelector('#who')!.scrollHeight <= innerHeight,
      }));
    // What is pointed at is told before it is chosen, and then the one that was chosen again.
    await page.hover('#whoGuests label:nth-of-type(3)');
    expect(await seen()).toMatchObject({ says: 'El arriero', chosen: 'Como siempre', fits: true });
    await page.hover('#whoHats label:nth-of-type(3)');
    expect(await seen()).toMatchObject({ says: 'Como siempre', asks: expect.stringContaining('tumbe al Rescoldo') });
    // What is under what is told does not move with how much there is to say of each one.
    for (const [width, height] of [
      [1280, 720],
      [667, 375],
      [640, 360],
    ]) {
      await page.setViewport({ width, height });
      const tops: number[] = [];
      for (const i of [1, 2, 3, 4, 5]) {
        await page.hover(`#whoGuests label:nth-of-type(${i})`);
        tops.push(await page.$eval('#whoHats', (el) => el.getBoundingClientRect().top));
      }
      expect(Math.max(...tops) - Math.min(...tops), `${width}x${height}`).toBeLessThan(0.5);
    }
    // A hat that has not been won is only looked at.
    await page.click('#whoHats label:nth-of-type(3)');
    await page.click('#whoHats label:nth-of-type(2)');
    await expect.poll(() => host.world.players.get(0)!.hat).toBe(Feat.Queen);
    await page.click('#whoGuests label:nth-of-type(3)');
    await expect.poll(seen).toMatchObject({ chosen: 'El arriero' });
    expect(host.world.players.get(0)!.guest).toBe(Guest.Muleteer);
    // What a finger has to touch.
    const least = await page.$$eval('#who label', (all) =>
      Math.min(...all.flatMap((one) => [one.getBoundingClientRect().width, one.getBoundingClientRect().height])),
    );
    expect(least).toBeGreaterThanOrEqual(44);
    await page.click('#who button');
    await page.waitForSelector('#who:not([open])');
    await expect.poll(told).toMatchObject({ line: expect.stringContaining('desde lejos'), fits: true });
    for (const [width, height] of [
      [640, 360],
      [1280, 720],
      [640, 360],
    ]) {
      await page.setViewport({ width, height });
      await settled(page, expect);
      expect((await page.evaluate(overText)).covered, `${width}x${height}`).toEqual([]);
    }
    // Also as a window, for whoever has not what grows yet.
    const asWindow = await page.evaluate(() => {
      const lobby = document.querySelector('#lobby')!,
        was = lobby.className;
      lobby.classList.remove('grown', 'carved', 'tight');
      const { bottom } = document.querySelector('#go')!.getBoundingClientRect();
      lobby.className = was;
      return bottom - innerHeight;
    });
    expect(asWindow).toBeLessThanOrEqual(0);
    // Whoever goes back to the menu and comes in again is still who they had chosen.
    await Promise.all([page.waitForNavigation(), page.click('#leave')]);
    await loaded(page);
    await page.click('#create');
    await page.waitForSelector('#lobby.shared');
    const again = manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!.host;
    again.world.setVillage(host.world.village);
    await expect.poll(() => again.world.players.get(0)!).toMatchObject({ guest: Guest.Muleteer, hat: Feat.Queen });
    host = again;
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    expect(host.world.players.get(0)!.guest).toBe(Guest.Muleteer);
    // And again for the next one, by the tree of this one.
    host.world.hurtBeast(9999, EnemyKind.Tick);
    await page.waitForSelector('#lobby.told.ready', { timeout: 20_000 });
    expect(await page.$$eval('#tale .who > div', (all) => all.length)).toBe(1);
    expect(await page.evaluate(overTale)).toEqual([]);
    // The buttons are in a box as large as the tree, and over it.
    expect(await page.$eval('#lobby .row', (el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    await page.click('#whoOpen');
    // It opens with somebody under the pointer, who has not been pointed at: it tells who they go as.
    await page.waitForSelector('#whoGuests label:hover');
    expect(await seen()).toMatchObject({ says: 'El arriero', chosen: 'El arriero' });
    await page.click('#whoGuests label:nth-of-type(2)');
    await expect.poll(() => host.world.players.get(0)!.guest).toBe(Guest.Singer);
    // If somebody sets off meanwhile, the page does not stay in the way.
    host.command(0, { t: 'restart' });
    await page.waitForSelector('#who:not([open])');
  });

  it('whoever comes in before the drawings of what they wear is seen with it in the room once they arrive', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    // Nothing else moves, and what changes is what they wear.
    await live.calm();
    const held: (() => void)[] = [];
    let isHeld = true;
    live.meet((path, _, give) => {
      if (isHeld && /\/guests-[^/]*\.webp$/.test(path)) held.push(give);
      else give();
    });
    await page.click('#create');
    await page.waitForSelector('#lobby.shared.grown');
    const { world } = live.manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!.host;
    world.setVillage(HOSTED);
    world.setGuest(0, Guest.Glutton);
    world.setHat(0, Feat.Queen);
    await page.waitForSelector('#going:not([hidden])');
    await expect.poll(() => text(page, '#going')).toContain(goesAs(Guest.Glutton));
    await expect.poll(() => held.length).toBeGreaterThan(0);
    /** The flowers of the room, and the one of the line. */
    const painted = (): Promise<number[]> =>
      page.$$eval('#lobbySeats canvas, #going canvas', (all) =>
        (all as HTMLCanvasElement[]).map((one) =>
          one
            .getContext('2d')!
            .getImageData(0, 0, one.width, one.height)
            .data.reduce((sum, value) => (sum * 31 + value) % 1_000_003, 7),
        ),
      );
    await settled(page, expect);
    const bare = await painted(),
      [flower] = bare;
    isHeld = false;
    for (const give of held) give();
    await expect.poll(async () => (await painted()).at(-1), { timeout: 5000 }).not.toBe(bare.at(-1));
    await expect.poll(async () => (await painted())[0], { timeout: 5000 }).not.toBe(flower);
  });

  it('with the longest names and all four as the same one, everything is on the screen and nothing covers it', async ({
    expect,
    live: { page, manager },
  }) => {
    await page.click('#create');
    await page.waitForSelector('#lobby.shared');
    const room = manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!,
      { host, members } = room,
      name = 'WMWMWMWMWMWMWM';
    members.get(0)!.name = name;
    for (const id of [1, 2, 3]) {
      host.join();
      members.set(id, { ...members.get(0)!, id, token: `${id}`, client: null, offlineSince: Date.now() });
    }
    host.world.setVillage(HOSTED);
    room.broadcastRoster();
    const ends = () =>
      page.evaluate(() => {
        const lobby = document.querySelector('#lobby')!,
          was = lobby.className,
          bottom = () => document.querySelector('#go')!.getBoundingClientRect().bottom - innerHeight;
        const grown = bottom();
        lobby.classList.remove('grown', 'carved', 'tight');
        const asWindow = bottom();
        lobby.className = was;
        return Math.max(grown, asWindow);
      });
    // The glutton is the one of whom there is the most to say.
    for (const [guest, width, height] of [
      [Guest.Usual, 1024, 600],
      [Guest.Glutton, 1024, 600],
      [Guest.Glutton, 800, 600],
      [Guest.Glutton, 640, 360],
      [Guest.Singer, 640, 360],
      [Guest.Glutton, 1280, 720],
    ] as const) {
      for (const id of members.keys()) host.command(id, { t: 'guest', guest });
      await expect.poll(() => text(page, '#going')).toContain(goesAs(guest));
      await page.setViewport({ width, height });
      await settled(page, expect);
      const where = `${guest} in ${width}x${height}`;
      expect((await page.evaluate(overText)).covered, where).toEqual([]);
      expect(await ends(), where).toBeLessThanOrEqual(0);
      await page.click('#whoOpen');
      await page.waitForSelector('#who.grown');
      // All of them go as that one, and it is read there.
      await page.waitForSelector(`#whoGuests label:nth-of-type(${guest + 1}) i:not(:empty)`);
      expect(await page.$eval('#who', (el) => el.scrollHeight - innerHeight), where).toBeLessThanOrEqual(0);
      await page.click('#who button');
    }
  });
});
