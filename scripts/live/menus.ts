import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import type { Game } from '../../packages/client/src/game.ts';
import { Btn, Difficulty, EnemyKind, SAP, UPGRADES, type GameHost } from '../../packages/shared/src/index.ts';
import { unwatched, type OpenBrowser } from '../ver/browser.ts';
import { Live, loaded, setsOff } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// The windows over a game, with the real server: what they stop, what they say and what they choose.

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
    chosen: box.querySelector('label:has(:checked) b')?.textContent,
    canChoose: !box.disabled,
  };
};
/** All that has to stand still: the game itself, what the page knows of it, the clock and the farmer. */
const readAlone = () => {
  const game = window.__ce!.game as unknown as Game;
  const { host } = game['link'] as unknown as { host: GameHost };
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

/** The pictures that leave the cards from now on stay where they land. The row they go to is no longer moving. */
const stopFlights = () => {
  for (const motion of document.querySelector('#sap')!.getAnimations()) motion.cancel();
  new MutationObserver(() => {
    for (const flight of [...document.querySelectorAll('.flying')].flatMap((el) => el.getAnimations())) {
      flight.pause();
      flight.currentTime = Number(flight.effect!.getComputedTiming().endTime) - 1;
    }
  }).observe(document.body, { childList: true });
};
/** How far the last picture landed from where the last upgrade taken stays, in pixels. */
const readMiss = () => {
  const [flown, kept] = ['.flying', '#taken canvas'].map((sel) =>
    [...document.querySelectorAll(sel)].at(-1)!.getBoundingClientRect(),
  );
  return Math.hypot(flown.x - kept.x, flown.y - kept.y);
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
    await expect.poll(async () => (await page.evaluate(readDifficulty)).chosen).toBe('Alta');
    await keyboard.press('Tab');
    await keyboard.press('Enter');
    await expect.poll(menus).toEqual({ open: [], focus: '' });
    await expect.poll(() => page.$eval('#banner.show', (el) => el.textContent)).toBe('Dificultad alta');

    await keyboard.down('KeyD');
    const { at: start } = await page.evaluate(readAlone);
    await expect.poll(async () => (await page.evaluate(readAlone)).at[0]).toBeGreaterThan(start[0] + 10);
    // Held down: it opens once, and does not close it again.
    for (let i = 0; i < 4; i++) await keyboard.down('Escape');
    await keyboard.up('Escape');
    expect(await menus()).toEqual({ open: ['pause'], focus: 'Seguir' });
    expect(await page.$eval('#pause', (el) => el.textContent)).toMatch(/Pausa\s[^]*Dificultad alta/);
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

    await keyboard.down('Escape');
    await expect.poll(menus).toEqual({ open: [], focus: '' });
    const ticks = async (): Promise<number> => (await page.evaluate(readAlone)).ticks[0];
    await expect.poll(ticks).toBeGreaterThan(stopped.ticks[0] + 10);
    // Still held once the game goes on: it does not open again.
    for (let i = 0; i < 3; i++) await keyboard.down('Escape');
    await keyboard.up('Escape');
    expect((await menus()).open).toEqual([]);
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
      new RegExp(`La partida sigue\\s[^]*Sala ${code} · Dificultad normal`),
    );
    const { tick } = world,
      { x } = me.mover;
    await page.keyboard.down('KeyD');
    await expect.poll(() => world.tick).toBeGreaterThan(tick + 15);
    await expect.poll(live.tick).toBeGreaterThan(tick + 15);
    await page.keyboard.up('KeyD');
    expect([me.mover.x, me.absent]).toEqual([x, false]);
    // The game ends meanwhile: the results take the place of the menu, and of the volume over it or over the game.
    const { host } = manager.rooms.get(code)!;
    for (const open of [
      async () => {
        await page.click('#pauseVolume');
        return ['pause', 'volume'];
      },
      async () => {
        await page.keyboard.press('KeyV');
        return ['volume'];
      },
    ]) {
      const expected = await open();
      expect((await page.evaluate(readMenus)).open.toSorted()).toEqual(expected);
      for (const p of host.world.players.values()) p.kills = p.id === 0 ? 1 : 300;
      host.world.hurtBeast(9999);
      await expect.poll(() => page.evaluate(readMenus)).toEqual({ open: ['lobby'], focus: 'go' });
      expect(await page.$eval('#lobbyText', (el) => el.textContent)).toMatch(/: 1 baja\n.+: 300 bajas$/);
      await page.keyboard.press('Enter');
      await page.waitForSelector('#lobby:not([open])');
      expect((await page.evaluate(readMenus)).open).toEqual([]);
    }
    await page.keyboard.press('Escape');
    for (let i = 0; i < 2; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(readMenus)).toEqual({ open: ['pause'], focus: 'pauseLeave' });
    await page.keyboard.press('Enter');
    await expect.poll(() => manager.rooms.get(code)!.members.size).toBe(1);
    await page.waitForFunction(() => !!window.__ce && document.querySelector('#menu')!.checkVisibility());
    expect(new URL(page.url()).search).toBe('');
  });

  it('an upgrade is chosen with the keyboard alone, without stopping, shooting or changing crop', async ({
    expect,
    live,
  }) => {
    const { page } = live,
      { keyboard } = page;
    const { world } = await live.play(0);
    const me = world.players.get(0)!;
    const read = () =>
      page.evaluate(() => ({
        cards: [...document.querySelectorAll('#cards:not([hidden]) button:not([hidden])')].map(
          (card) => card.querySelector('b')!.textContent,
        ),
        menus: [...document.querySelectorAll('dialog[open]')].map(({ id }) => id),
        says: document.querySelector('#sap:not([hidden]) #sapText')?.textContent ?? '',
        taken: [...document.querySelectorAll('#taken canvas')].map((icon) => icon.ariaLabel),
        crop: (window.__ce!.game as unknown as Game)['controls'].crop,
        focus: document.activeElement === document.body,
      }));
    // What is drawn changes with the game: here it only matters which card each key takes.
    const offered = () => me.offer.map((id) => UPGRADES[id].name);
    const closed = { cards: [], menus: [], says: '', taken: [], crop: 0, focus: true };
    let pressed = 0;
    const apply = world.applyInput.bind(world);
    world.applyInput = (id, input) => {
      pressed |= input.buttons;
      apply(id, input);
    };

    // With nothing to choose, neither the key nor the numbers do anything else than usual.
    await keyboard.press('KeyQ');
    await keyboard.press('Digit2');
    expect(await read()).toEqual({ ...closed, crop: 1 });
    await keyboard.press('Digit1');

    // Two choices wait, and nobody is in a hurry.
    for (let i = 0; i < SAP.opens[1]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    const says = 'Q · Elige una mejora (2)';
    await expect.poll(read).toEqual({ ...closed, says });
    await keyboard.press('KeyQ');
    expect(await read()).toEqual({ ...closed, says, cards: offered() });
    // The key that closes it leaves the menu of the game alone, and the next one opens it.
    await keyboard.press('Escape');
    expect(await read()).toEqual({ ...closed, says });
    await keyboard.press('Escape');
    expect(await read()).toMatchObject({ cards: [], menus: ['pause'] });
    await keyboard.press('KeyQ');
    expect(await read()).toMatchObject({ cards: [], menus: ['pause'] });
    await keyboard.press('Escape');
    await expect.poll(read).toEqual({ ...closed, says });

    // The browser tells of a closed dialog a little later.
    await expect.poll(() => page.evaluate(() => (window.__ce!.game as unknown as Game)['controls'].enabled)).toBe(true);
    // The game goes on, and so does whoever is choosing. Held down, it does not take the next one nor the crop.
    await keyboard.press('KeyQ');
    const { tick } = world,
      { x } = me.mover;
    await keyboard.down('KeyD');
    await expect.poll(() => me.mover.x).toBeGreaterThan(x + 10);
    await keyboard.up('KeyD');
    expect(world.tick).toBeGreaterThan(tick);
    await page.evaluate(stopFlights);
    const third = me.offer[2];
    // Nor pressed again in a hurry: all at once, because on a busy machine the answer to each key takes longer than that.
    const held = Array.from({ length: 4 }, () => keyboard.down('Digit3'));
    await Promise.all([...held, keyboard.up('Digit3'), keyboard.down('Digit3'), keyboard.up('Digit3')]);
    const first = { ...closed, says: 'Q · Elige una mejora', taken: [UPGRADES[third].name] };
    await expect.poll(read).toEqual(first);
    expect(me.upgrades).toEqual([third]);
    await expect.poll(() => page.evaluate(readMiss)).toBeLessThan(2);

    // The connection goes away with the cards open, and with what was asked for.
    await keyboard.press('KeyQ');
    const second = me.offer[1];
    expect(me.offer).not.toContain(third);
    expect((await read()).cards).toEqual(offered());
    live.cut();
    await expect.poll(live.notice).toBe('Reconectando…');
    await keyboard.press('Digit2');
    expect((await read()).cards).toEqual([]);
    live.reconnect();
    await expect.poll(live.notice).toBe('');
    await expect.poll(read).toEqual(first);
    await keyboard.press('KeyQ');
    await page.evaluate(stopFlights);
    await keyboard.press('Digit2');
    const taken = [UPGRADES[third].name, UPGRADES[second].name];
    await expect.poll(read).toEqual({ ...closed, says: 'Savia 5/9', taken });
    await expect.poll(() => page.evaluate(readMiss)).toBeLessThan(2);
    expect(me.upgrades).toEqual([third, second]);
    expect(pressed & (Btn.Fire | Btn.Use | Btn.Interact | Btn.Dash)).toBe(0);

    // The game ends with them open.
    for (let i = SAP.opens[1]; i < SAP.opens[2]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    await expect.poll(async () => (await read()).says).toBe('Q · Elige una mejora');
    await keyboard.press('KeyQ');
    world.hurtBeast(9999);
    await expect.poll(read).toMatchObject({ cards: [], menus: ['lobby'] });
  });

  it.for(['alone', 'in a room'])(
    'whoever took an upgrade chooses again in the next game, %s',
    async (where, { expect, live }) => {
      const { page, manager } = live,
        { keyboard } = page;
      const cards = () => page.$$eval('#cards:not([hidden]) button:not([hidden])', (all) => all.length);
      const says = () => page.$eval('#sapText', (el) => el.textContent);
      let on: <A extends unknown[], R>(does: (host: GameHost, ...how: A) => R, ...how: A) => Promise<R>;
      if (where === 'alone') {
        await page.click('#solo');
        await page.waitForSelector('#lobby[open]');
        await setsOff(page);
        // Whoever plays alone has the whole game in the page.
        const host = await page.evaluateHandle(
          () => ((window.__ce!.game as unknown as Game)['link'] as unknown as { host: GameHost }).host,
        );
        on = (does, ...how) => host.evaluate(does as never, ...how) as never;
      } else {
        const { host } = manager.rooms.get((await live.play(0)).code)!;
        on = async (does, ...how) => does(host, ...how);
      }
      const choose = async (): Promise<void> => {
        for (let i = 0; i < SAP.opens[0]; i++)
          await on(({ world }, kind) => world.killEnemy(world.spawnEnemy(kind, 0, 100)!), EnemyKind.Corn);
        await expect.poll(says).toBe('Q · Elige una mejora');
        await keyboard.press('KeyQ');
        expect(await cards()).toBe(3);
        const [first] = await on(({ world }) => world.players.get(0)!.offer);
        await keyboard.press('Digit1');
        await expect.poll(() => on(({ world }) => world.players.get(0)!.upgrades)).toEqual([first]);
      };
      await page.waitForSelector('#lobby:not([open])');
      await choose();
      await on(({ world }) => world.hurtBeast(9999));
      await page.waitForSelector('#lobby[open]');
      await keyboard.press('Enter');
      await page.waitForSelector('#lobby:not([open])');
      await choose();
    },
  );

  it('whoever comes in late is told that an upgrade already waits for them', async ({
    expect,
    live,
    onTestFinished,
  }) => {
    const { code } = await live.play(0);
    const { world } = live.manager.rooms.get(code)!.host;
    for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    world.clock = 900; // Too late to be told that the journey starts.
    const other = await opened.browser.createBrowserContext();
    onTestFinished(() => other.close());
    const late = await unwatched(await other.newPage());
    await late.goto(live.page.url());
    await loaded(late);
    await late.click('#join');
    const says = (sel: string) => late.$eval(sel, (el) => el.textContent);
    await expect
      .poll(() => says('#banner'))
      .toBe('Las plantas despiertas dejan savia al morir: elige una mejora con Q');
    expect(await says('#sapText')).toBe('Q · Elige una mejora');
  });

  it('whoever shoots through the cards takes none, and with the mouse only what is pressed counts', async ({
    expect,
    live,
  }) => {
    const { page } = live,
      { keyboard, mouse } = page;
    const { world } = await live.play(0);
    const me = world.players.get(0)!;
    const cards = () => page.$$eval('#cards:not([hidden]) button:not([hidden])', (all) => all.length);
    const middle = (sel: string) =>
      page.$eval(sel, (el) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return [left + width / 2, top + height / 2] as const;
      });
    let pressed = 0,
      last = 0;
    const apply = world.applyInput.bind(world);
    world.applyInput = (id, input) => {
      last = input.buttons & (Btn.Fire | Btn.Use);
      pressed |= last;
      apply(id, input);
    };
    const does = async (button: number): Promise<void> => {
      await expect.poll(() => pressed).toBe(button);
      // On a slow machine there can still be some on their way with it down.
      await expect.poll(() => last).toBe(0);
      expect(pressed).toBe(button);
      pressed = 0;
    };
    for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    await expect.poll(() => page.$eval('#sapText', (el) => el.textContent)).toBe('Q · Elige una mejora');
    await keyboard.press('KeyQ');
    const icon = () => middle('#cards button:nth-child(2) canvas');
    // What it says lets the shot through.
    await mouse.click(...(await middle('#cards button:nth-child(2) small')));
    await does(Btn.Fire);
    // Whoever gets to the picture from above with the button down goes on shooting, and lets go there.
    await mouse.move(400, 20);
    await mouse.down();
    await mouse.move(...(await icon()));
    await mouse.up();
    await does(Btn.Fire);
    await mouse.click(...(await icon()), { button: 'right' });
    await does(Btn.Use);
    expect([await cards(), me.upgrades]).toEqual([3, []]);
    const [, second] = me.offer;
    await mouse.click(...(await icon()));
    await expect.poll(() => me.upgrades).toEqual([second]);
    expect([await cards(), pressed]).toEqual([0, 0]);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  });

  it('without a connection the menu says so, and does not promise what leaving cannot do', async ({ expect, live }) => {
    const { page } = live;
    await live.play(0);
    await page.keyboard.press('Escape');
    const says = () => page.$eval('#pause', (el) => el.textContent);
    expect(await says()).toContain('dejas tu sitio libre');
    live.cut();
    await expect.poll(says).toContain('Reconectando…');
    expect(await says()).toContain('puede tardar en quedar libre');
    expect(await says()).not.toContain('dejas tu sitio libre');
    live.reconnect();
    await expect.poll(says).toContain('dejas tu sitio libre');
    expect(await says()).not.toContain('Reconectando…');
    // It can also have been lost before opening it.
    await page.keyboard.press('Escape');
    live.cut();
    await expect.poll(live.notice).toBe('Reconectando…');
    await page.keyboard.press('Escape');
    expect(await says()).toMatch(/puede tardar en quedar libre.*Reconectando…/s);
  });

  it('shows the difficulty that the server has, also if it came too late to change it', async ({ expect, live }) => {
    const { page, manager } = live;
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const [[code, { host }]] = manager.rooms;
    await live.joinRoom(code);
    // The other one sets off just before it arrives.
    const command = host.command.bind(host);
    host.command = (id, asked) => {
      host.command = command;
      command(1, { t: 'start' });
      command(id, asked);
    };
    await page.click('#difficulty label:last-child');
    await page.waitForSelector('#lobby:not([open])');
    host.world.hurtBeast(9999);
    await page.waitForSelector('#lobby[open]');
    const chosen = async () => (await page.evaluate(readDifficulty)).chosen;
    expect([await chosen(), host.world.difficulty]).toEqual(['Normal', Difficulty.Normal]);
    await page.click('#difficulty label:last-child');
    await expect.poll(chosen).toBe('Alta');
    expect(host.world.difficulty).toBe(Difficulty.Hard);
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
