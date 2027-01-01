import type { Page } from 'puppeteer-core';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { Pad } from '../../packages/client/src/pad/pads.ts';
import type { View } from '../../packages/client/src/render/view.ts';
import {
  BEAST,
  Biome,
  Building,
  Crop,
  EnemyKind,
  Grip,
  Guest,
  MOUTH,
  Phase,
  RUINS,
  PLOTS,
  SAP,
  Stage,
  USUAL_SEEDS,
} from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Player, noGamepad } from '../ver/gamepad.ts';
import { Live } from '../ver/live.ts';
import { PATIENCE, arrives, come, read, takesItsTime } from '../ver/scene.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** The whole game with a gamepad and nothing else. It is not a real one: see wiki/environment/never-tested.md. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const it = test.extend<{ live: Live; player: Player }>({
  live: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await live.open(async (page) => {
      await page.evaluateOnNewDocument(noGamepad);
    });
    await use(live);
  },
  player: async ({ live }, use) => use(new Player(live.page)),
});

const focused = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.id ?? '');
const text = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent);
const signs = (page: Page, sel: string): Promise<string[]> =>
  page.$$eval(`${sel} .sign`, (all) => all.map((el) => el.ariaLabel!));

describe.concurrent('with a gamepad', { timeout: 60_000 }, () => {
  it('a whole game, from the menu until another one starts, without touching anything else', async ({
    expect,
    live,
    player,
  }) => {
    const { page } = live;
    await live.calm();
    await player.plug();
    await player.ready();
    await expect.poll(() => focused(page)).toBe('solo');
    expect(await page.$eval('#solo', (el) => el.classList.contains('pointed'))).toBe(true);
    expect(await page.$eval('#padFoot', (el) => el.matches(':popover-open'))).toBe(true);
    await player.tap(Pad.Down);
    expect(await focused(page)).toBe('create');
    await player.tap(Pad.South);
    await page.waitForSelector('#lobby[open]');
    const code = new URL(page.url()).searchParams.get('sala')!,
      { world } = live.manager.rooms.get(code)!.host;
    // Somebody else, or it could not be seen that a menu does not stop the others.
    await live.joinRoom(code);
    await expect.poll(() => focused(page)).toBe('go');
    await player.tap(Pad.South);
    await page.waitForSelector('#lobby:not([open])');
    const me = world.players.get(0)!;
    await expect.poll(live.tick).toBeGreaterThan(0);

    // The button that started it, still warm, plants nothing. Then it walks as fast as the stick says.
    const from = me.mover.x;
    await player.sticks(0.6, 0);
    await expect.poll(() => me.mover.x).toBeGreaterThan(from + 5);
    await player.sticks(0, 0);

    const plot = world.plots[1];
    Object.assign(me.mover, { x: PLOTS[1].x, y: PLOTS[1].y + 12 });
    await page.waitForSelector('#hint .sign');
    expect(await signs(page, '#hint')).toEqual(['Botón de abajo']);
    await player.tap(Pad.South);
    await expect.poll(() => plot.stage).not.toBe(Stage.Empty);

    // It aims with the other one, and goes on aiming there when it lets go.
    await player.sticks(0, 0, 0, -1);
    await expect.poll(() => me.aim).toBeCloseTo(-Math.PI / 2, 1);
    await player.sticks(0, 0);
    await player.down(Pad.RightTrigger);
    await expect.poll(() => [...world.projectiles.values()].some((one) => one.vy < 0)).toBe(true);
    await player.up(Pad.RightTrigger);
    const before = me.crop;
    await player.tap(Pad.RightBumper);
    await expect.poll(() => me.crop).not.toBe(before);
    await player.tap(Pad.Left);
    await expect.poll(() => me.crop).toBe(before);

    // The cards: the button that chooses one does nothing else.
    for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    await page.waitForSelector('#sap .sign');
    await player.tap(Pad.North);
    await page.waitForSelector('#cards:not([hidden]) .pointed');
    await player.tap(Pad.Right, Pad.South);
    await expect.poll(() => me.upgrades.length).toBe(1);

    await player.tap(Pad.Start);
    await page.waitForSelector('#pause[open]');
    await player.tap(Pad.East);
    await page.waitForSelector('#pause:not([open])');

    world.hurtBeast(9999);
    await page.waitForSelector('#lobby.told[open]');
    await page.waitForSelector('#lobby.ready');
    await expect.poll(() => focused(page)).toBe('go');
    await player.tap(Pad.South);
    await page.waitForSelector('#lobby:not([open])');
    await expect.poll(() => world.day).toBe(1);
  });

  it('what closes a menu neither shoots nor dodges afterwards, while it is held', async ({ expect, live, player }) => {
    const { page } = live;
    await player.plug();
    await player.ready();
    await player.leave();
    const { world } = await live.play(1);
    const me = world.players.get(0)!;
    // That was done with the mouse.
    await player.tap(Pad.Select);
    // Where the button that closes it would plant.
    Object.assign(me.mover, { x: PLOTS[1].x, y: PLOTS[1].y + 12 });
    await page.waitForSelector('#hint .sign');
    const { deedAt } = me;
    for (const button of [Pad.East, Pad.South]) {
      await player.tap(Pad.Start);
      await page.waitForSelector('#pause[open]');
      await expect.poll(() => page.evaluate(() => document.activeElement?.textContent)).toBe('Seguir');
      await player.down(button);
      await page.waitForSelector('#pause:not([open])');
      const { tick } = world;
      await expect.poll(() => world.tick).toBeGreaterThan(tick + 10);
      expect([me.deedAt, world.plots[1].stage]).toEqual([deedAt, Stage.Empty]);
      await player.up(button);
    }
    await player.tap(Pad.South);
    await expect.poll(() => world.plots[1].stage).not.toBe(Stage.Empty);
  });

  it('who to go as is chosen with it, and what is thrown from afar asks for a press each time', async ({
    expect,
    live,
    player,
  }) => {
    const { page } = live;
    await live.calm();
    await player.plug();
    await player.ready();
    await player.tap(Pad.Down, Pad.South);
    await page.waitForSelector('#lobby[open]');
    const { host } = live.manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!,
      { world } = host;
    world.setVillage({ ...RUINS, works: { [Building.Inn]: { level: 1, given: [], relic: false } } });
    await page.waitForSelector('#going:not([hidden])');
    await expect.poll(() => focused(page)).toBe('go');
    const pointed = (): Promise<string | undefined> =>
      page.evaluate(() => document.querySelector('#who .pointed b')?.textContent);
    const me = world.players.get(0)!;
    // It is right over the difficulty, and what copies the link is further up.
    await page.setViewport({ width: 1280, height: 720 });
    const first = (): Promise<boolean> =>
      page.evaluate(() => document.activeElement === document.querySelector('#difficulty input'));
    for (let i = 0; i < 4 && !(await first()); i++) await player.tap(Pad.Up);
    await player.tap(Pad.Up);
    expect(await focused(page)).toBe('whoOpen');
    await player.tap(Pad.South);
    await page.waitForSelector('#who.grown');
    for (let i = 0; i < 6 && !(await pointed()); i++) await player.tap(Pad.Up);
    for (let i = 0; i < 6 && (await pointed()) !== 'Como siempre'; i++) await player.tap(Pad.Left);
    await player.tap(Pad.Right, Pad.Right);
    // To go by is not to choose, but it is told.
    expect([await pointed(), me.guest]).toEqual(['El arriero', Guest.Usual]);
    expect(await text(page, '#who .says b')).toBe('El arriero');
    await player.tap(Pad.South);
    await expect.poll(() => me.guest).toBe(Guest.Muleteer);
    await player.tap(Pad.East);
    await page.waitForSelector('#who:not([open])');
    expect(await focused(page)).toBe('whoOpen');
    for (let i = 0; i < 6 && (await focused(page)) !== 'go'; i++) await player.tap(Pad.Down);
    await player.tap(Pad.South);
    await page.waitForSelector('#lobby:not([open])');

    Object.assign(me.mover, { x: MOUTH.x - 50, y: MOUTH.y + 92 });
    // Without a nest that may have been born there, which would be told of before.
    Object.assign(world, { enemies: [], food: 40 });
    world.stock[me.crop] = 6;
    await expect.poll(() => text(page, '#hint')).toContain('Lanzar');
    expect(await signs(page, '#hint')).toEqual(['Botón de abajo']);
    await player.down(Pad.South);
    await expect.poll(() => world.stock[me.crop]).toBe(5);
    // Held down, it goes on with nothing.
    const { tick } = world;
    await expect.poll(() => world.tick).toBeGreaterThan(tick + 60);
    expect(world.stock[me.crop]).toBe(5);
    await player.up(Pad.South);
    // On a busy machine no tick may see it up between the two, and both would be the same one.
    await expect.poll(() => me.grip).toBe(Grip.Open);
    await player.tap(Pad.South);
    await expect.poll(() => world.stock[me.crop]).toBe(4);
    world.hurtBeast(9999);
    await page.waitForSelector('#lobby.ready');
    await expect.poll(() => focused(page)).toBe('go');
    // And for the next one, where there are only words: the one that is pointed is not like the rest.
    const colours = (of: string): Promise<string[]> =>
      page.$$eval(`${of} label b`, (all) => [...new Set(all.map((el) => getComputedStyle(el).color))]);
    for (let i = 0; i < 4 && !(await first()); i++) await player.tap(Pad.Up);
    expect(await colours('#difficulty')).toHaveLength(2);
    for (let i = 0; i < 6 && (await focused(page)) !== 'whoOpen'; i++) await player.tap(Pad.Down);
    await player.tap(Pad.South);
    await page.waitForSelector('#who[open]');
  });

  it('which crop stays at home is chosen with it, in the room and for the next journey', async ({
    expect,
    live,
    player,
  }) => {
    const { page } = live;
    await live.calm();
    await player.plug();
    await player.ready();
    await player.tap(Pad.Down, Pad.South);
    await page.waitForSelector('#lobby[open]');
    const { world } = live.manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!.host,
      up = { level: 1, given: [], relic: false };
    world.setVillage({ ...RUINS, works: { [Building.Seedhouse]: up, [Building.Inn]: up } });
    await page.waitForFunction(
      () => document.querySelectorAll('#lobby > :is(#seeds, #going):not([hidden])').length === 2,
    );
    const pointed = (): Promise<string | undefined> =>
      page.evaluate(() => document.querySelector('#seeds .pointed b')?.textContent);
    const goTo = async (name: string): Promise<void> => {
      for (let i = 0; i < 6 && (await pointed()) === undefined; i++) await player.tap(Pad.Up);
      await player.tap(Pad.Left, Pad.Left, Pad.Left);
      for (let i = 0; i < 3 && (await pointed()) !== name; i++) await player.tap(Pad.Right);
      expect(await pointed()).toBe(name);
    };
    await goTo('Chile');
    // To go by is not to choose.
    expect(world.seeds).toEqual(USUAL_SEEDS);
    await player.tap(Pad.South);
    await expect.poll(() => world.seeds).toEqual([Crop.Corn, Crop.Onion, Crop.Pumpkin]);
    world.start();
    await page.waitForSelector('#lobby:not([open])');
    world.hurtBeast(9999);
    await page.waitForSelector('#lobby.ready');
    await goTo('Maíz');
    await player.tap(Pad.South);
    await expect.poll(() => world.seeds).toEqual([Crop.Onion, Crop.Chili, Crop.Pumpkin]);
  });

  it('the code of a room is written with it, and its other fields', async ({ expect, live, player }) => {
    const { page } = live;
    const code = await live.friendsRoom();
    await player.plug();
    await player.ready();
    await player.tap(Pad.Down, Pad.Down);
    expect(await focused(page)).toBe('join');
    await player.tap(Pad.South);
    await page.waitForSelector('.wheel');
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (const letter of code) {
      const steps = letters.indexOf(letter) + 1;
      for (let i = 0; i < Math.min(steps, letters.length + 1 - steps); i++)
        await player.tap(steps > letters.length / 2 ? Pad.Up : Pad.Down);
      await player.tap(Pad.Right);
    }
    expect(await page.$eval('#code', (el) => (el as HTMLInputElement).value)).toBe(code);
    await player.tap(Pad.South);
    await page.waitForSelector('#lobby[open]');
    expect(live.manager.rooms.get(code)!.host.world.players.size).toBe(2);
  });

  it('without it the character stops, it is said, and a game alone waits', async ({ expect, live, player }) => {
    const { page } = live;
    await player.plug();
    await player.ready();
    await player.tap(Pad.South);
    await page.waitForSelector('#lobby[open]');
    await player.tap(Pad.South);
    await page.waitForSelector('#lobby:not([open])');
    await expect.poll(live.tick).toBeGreaterThan(5);
    await player.sticks(1, 0);
    await player.unplug();
    await page.waitForSelector('#pause[open]');
    expect(await text(page, '#padNews')).toContain('se desconectó');
    const stopped = await live.tick();
    await page.waitForFunction(() => !document.body.classList.contains('pad'));
    expect(await live.tick()).toBeLessThan(stopped + 3);
    // Another one goes on from there.
    await player.plug('Wireless Controller (Vendor: 054c Product: 0ce6)');
    await player.tap(Pad.Select);
    await page.waitForSelector('body.pad');
    await player.tap(Pad.East);
    await page.waitForSelector('#pause:not([open])');
    await expect.poll(live.tick).toBeGreaterThan(stopped + 5);
  });

  it('the names are those of whatever was touched last', async ({ expect, live, player }) => {
    const { page } = live;
    await player.plug();
    await player.ready();
    // Somebody who presses the mouse where they had left it, without moving it.
    await player.leave();
    await page.hover('#openKeys');
    await player.tap(Pad.Select);
    await page.waitForSelector('body.pad');
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForSelector('#keys[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#keys:not([open])');
    const { world } = await live.play(0);
    Object.assign(world.players.get(0)!.mover, { x: PLOTS[1].x, y: PLOTS[1].y + 12 });
    await player.tap(Pad.Select);
    for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    await page.waitForSelector('#sap .sign');
    await page.waitForSelector('#hint .sign');
    await page.keyboard.press('KeyW');
    await expect.poll(() => text(page, '#hint')).toMatch(/^E · /);
    // Also what is only written when something happens.
    expect(await text(page, '#sapText')).toBe('Q · Elige una mejora');
    await player.tap(Pad.Select);
    await page.waitForSelector('#hint .sign');
  });

  it('the scene that opens the game ends with any button, and not with a stick', async ({ expect, live, player }) => {
    const { page } = live;
    await takesItsTime(page);
    await come(page);
    await arrives(page);
    const tells = async () => (await read(page)).tells;
    await player.plug();
    await page.waitForFunction(() => document.querySelector('#padFoot') !== null);
    await player.sticks(0, 1);
    await page.waitForSelector('body.pad');
    expect(await tells()).toBe(true);
    await player.sticks(0, 0);
    await player.tap(Pad.Start);
    await expect.poll(tells).toBe(false);
  });

  it('how a journey ends is skipped with any button, which does not start another one', async ({
    expect,
    live,
    player,
  }) => {
    const { page } = live;
    const { world } = await live.play(0);
    Object.assign(world, { route: Biome.Ice, biome: Biome.Ice, distance: BEAST.journey * 0.6 });
    await player.plug();
    await player.ready();
    await page.waitForFunction(() => {
      const { epilogue, assets } = window.__ce!.view as unknown as View;
      return epilogue && assets.clip('sleeper.ice').layers.body && assets.clip('colossus.shell').layers.body;
    }, PATIENCE);
    // It does not get to its end by itself.
    await page.evaluate(() => {
      const view = window.__ce!.view as unknown as View,
        { tellLast } = view.epilogue!;
      const waits = (scene: ReturnType<typeof tellLast>): void => {
        if (!scene || !document.querySelector('#epilogue')) return;
        scene.time = Math.min(scene.time, 1);
        requestAnimationFrame(() => waits(scene));
      };
      view.epilogue = {
        tellLast(...what) {
          const scene = tellLast(...what);
          waits(scene);
          return scene;
        },
      };
    });
    world.hurtBeast(9999, EnemyKind.Tick);
    await page.waitForSelector('#epilogue', PATIENCE);
    // Whoever was still fighting has had time to see it.
    await sleep(800);
    // The one below would also press what skips it. And nothing is written over the picture.
    expect(await page.$eval('#padFoot', (el) => el.matches(':popover-open'))).toBe(false);
    await player.tap(Pad.East);
    await page.waitForSelector('#lobby.told');
    expect(world.phase).toBe(Phase.Lost);
  });

  it('one that the browser does not know breaks nothing, and it is said', async ({ expect, live, player }) => {
    const { page } = live;
    await player.plug('Some pad (Vendor: 0079 Product: 0006)', '');
    await page.waitForFunction(() => document.querySelector('#padFoot') !== null);
    await player.tap(Pad.South);
    await expect.poll(() => text(page, '#padNews')).toContain('no reconoce el mando');
    await player.tap(Pad.South);
    expect(await page.$('body.pad')).toBeNull();
    await page.click('#solo');
    await expect.poll(live.tick).toBeGreaterThan(5);
  });

  it('the pages that come after it are whole, and in a low window its foot covers nothing of them', async ({
    expect,
    onTestFinished,
  }) => {
    const live = new Live(opened.browser, dist),
      errors: unknown[] = [];
    onTestFinished(() => live.close());
    let give: (() => void) | null = null;
    live.meet((path, _, goOn) => (path.startsWith('/assets/pages-') ? (give = goOn) : goOn()));
    await live.open(async (page) => {
      page.on('pageerror', (error) => errors.push(error));
      await page.evaluateOnNewDocument(noGamepad);
    }, true);
    const { page } = live,
      player = new Player(page);
    await player.plug();
    await player.ready();
    await expect.poll(() => give !== null, { timeout: 20_000 }).toBe(true);
    give!();
    await page.waitForFunction(
      () =>
        window.__ce!.parts!.length > 2 &&
        !(window.__ce!.parts!.at(-1) as unknown as { missing: Map<string, unknown> }).missing.has('pages'),
    );
    await page.focus('#openKeys');
    await player.tap(Pad.South);
    await page.waitForSelector('#keys.grown[open]');
    expect(await signs(page, '#keys .onPad > div:first-child')).toEqual(['Palanca izquierda']);
    expect(await page.$eval('#keys dt[data-keys]', (el) => el.querySelectorAll('kbd').length)).toBe(4);
    const foot = (): Promise<boolean> => page.$eval('#padFoot', (el) => el.checkVisibility());
    expect(await foot()).toBe(false);
    await page.setViewport({ width: 960, height: 540 });
    expect(await foot()).toBe(true);
    expect(errors).toEqual([]);
  });

  it('if its code does not come, it is said, and it is asked for again when it may', async ({
    expect,
    live,
    player,
  }) => {
    const { page } = live;
    await live.play(0);
    let isGone = true;
    live.meet((path, answer, give) =>
      isGone && path.startsWith('/assets/gamepad-') ? void answer.writeHead(404).end() : give(),
    );
    await player.plug();
    await expect.poll(() => text(page, '#banner')).toContain('Hay una versión nueva del juego');
    isGone = false;
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await player.ready();
  });
});
