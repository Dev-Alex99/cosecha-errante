import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Page, TouchHandle } from 'puppeteer-core';
import { LEARNT } from '../packages/client/src/learnt.ts';
import { LESSONS, written } from '../packages/client/src/guide/names.ts';
import { Btn, Leg, Phase, type Player, type PlayerInput } from '../packages/shared/src/index.ts';
import { isBoss } from '../packages/shared/test/bosses.ts';
import { ADAPTIVE } from '../packages/shared/test/strategies.ts';
import { Team } from '../packages/shared/test/team.ts';
import { openBrowser } from './ver/browser.ts';
import { installBench } from './ver/page.ts';
import { buildClient } from './ver/run.ts';
import { ScenarioServer } from './ver/server.ts';

/**
 * A whole journey with two thumbs, from the link of a room to the summary: a bot decides, and everything it does goes
 * through touches on the page, as those of a hand. The clock only moves when asked, so it takes a few minutes and not
 * half an hour. It gives its turn up every minute. They are not real fingers: see wiki/environment/never-tested.md.
 *
 *   node scripts/dedos.ts --tam 667x375 --semilla 3
 */

const ROOT = resolve(import.meta.dirname, '..');
const TICK = 1000 / 30;
/** Ticks that a finger stays on what is done once. */
const PRESS = 2;
/** The seat of whoever comes in when there is already somebody. */
const GUEST = 1;
/** One picture for each of these, in ticks, and one of each moment that is new. */
const EVERY = 3000;

const { values } = parseArgs({
  options: {
    tam: { type: 'string', default: '844x390' },
    semilla: { type: 'string', default: '1' },
    minutos: { type: 'string', default: '45' },
  },
});
const nameIn = (all: object, value: number): string => Object.entries(all).find(([, one]) => one === value)![0];
const [width, height] = values.tam.split('x').map(Number);
const dir = join(ROOT, '.verify/dedos', values.tam);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

/** The middle of something that is seen, or null. */
const middleOf = (page: Page, sel: string): Promise<[number, number] | null> =>
  page.evaluate((which) => {
    const el = document.querySelector(which);
    if (!el?.checkVisibility({ visibilityProperty: true })) return null;
    const { left, top, width: w, height: h } = el.getBoundingClientRect();
    return w === 0 ? null : ([left + w / 2, top + h / 2] as [number, number]);
  }, sel);

/** The two hands. What is on the screen does not move, so each place is looked for once. */
class Hands {
  private walker: TouchHandle | null = null;
  private walked = '';
  private thumb: { zone: string; on: TouchHandle; since: number; aimed: string } | null = null;
  private readonly places = new Map<string, [number, number]>();
  private readonly page: Page;
  touches = 0;

  constructor(page: Page) {
    this.page = page;
  }

  private async at(sel: string): Promise<[number, number]> {
    let place = this.places.get(sel);
    if (!place) {
      place = (await middleOf(this.page, sel)) ?? undefined;
      if (!place) throw new Error(`${sel} is not on the screen`);
      this.places.set(sel, place);
    }
    return place;
  }
  private down(x: number, y: number): Promise<TouchHandle> {
    this.touches++;
    return this.page.touchscreen.touchStart(x, y);
  }

  /** Whether it was there. */
  async tap(sel: string): Promise<boolean> {
    const place = await middleOf(this.page, sel);
    if (!place) return false;
    await (await this.down(...place)).end();
    return true;
  }

  /** The left one goes to where the bot goes. */
  private async walk({ mx, my }: PlayerInput): Promise<void> {
    const to = `${Math.round(mx / 16)} ${Math.round(my / 16)}`;
    if (to === this.walked) return;
    this.walked = to;
    if (mx === 0 && my === 0) {
      await this.walker?.end();
      this.walker = null;
      return;
    }
    const x = width * 0.17,
      y = height * 0.66;
    this.walker ??= await this.down(x, y);
    // The first 8 px are nothing, and from 44 on it runs.
    const far = 8 + 36 * Math.min(1, Math.hypot(mx, my) / 127),
      a = Math.atan2(my, mx);
    await this.walker.move(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }

  /** The right one does one thing at a time. */
  async put(tick: number, me: Player, input: PlayerInput): Promise<void> {
    await this.walk(input);
    const { buttons } = input;
    const zone =
      buttons & Btn.Dash
        ? 'dash'
        : buttons & Btn.Use
          ? 'use'
          : buttons & Btn.Interact
            ? 'interact'
            : buttons & Btn.Fire
              ? 'fire'
              : null;
    const { thumb } = this;
    if (thumb && (zone !== thumb.zone || (zone !== 'fire' && tick - thumb.since >= PRESS))) {
      await thumb.on.end();
      this.thumb = null;
      return;
    }
    if (!zone) return;
    // What is planted or given is that of the hand, and so is what is thrown.
    if ((zone === 'use' || zone === 'interact') && input.crop !== me.crop && !thumb)
      await this.tap(`.slot:nth-child(${1 + (await this.slotOf(input.crop))})`);
    const [x, y] = await this.at(`[data-zone=${zone}]`);
    this.thumb ??= { zone, on: await this.down(x, y), since: tick, aimed: '' };
    if (zone !== 'fire' && zone !== 'use') return;
    const dx = input.ax - me.mover.x,
      dy = input.ay - me.mover.y,
      a = Math.atan2(dy, dx),
      // From 24 units at 12 px to 170 at 72: see AIMS, in fingers.ts.
      far = 12.5 + 59.5 * Math.max(0, Math.min(1, (Math.hypot(dx, dy) - 24) / 146));
    const aimed = `${a.toFixed(1)} ${Math.round(far / 6)}`;
    if (aimed === this.thumb.aimed) return;
    this.thumb.aimed = aimed;
    await this.thumb.on.move(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }
  /** In which of the boxes that crop is. */
  slotOf: (crop: number) => Promise<number> = () => Promise.resolve(0);

  async rest(): Promise<void> {
    await this.walker?.end();
    await this.thumb?.on.end();
    this.walker = this.thumb = null;
    this.walked = '';
  }
}

/** That of the machine (scripts/turn.sh), until what it gives is called. */
async function takeTurn(): Promise<() => Promise<unknown>> {
  const held = spawn('sh', [join(ROOT, 'scripts/turn.sh'), 'sh', '-c', 'echo; read _'], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  await once(held.stdout, 'data');
  return () => {
    const ends = once(held, 'exit');
    held.stdin.end('\n');
    return ends;
  };
}

let giveUp = await takeTurn(),
  since = performance.now();
const started = since;
await buildClient(join(dir, 'cliente'));
const server = new ScenarioServer(join(dir, 'cliente'));
const url = await server.listen();
const opened = await openBrowser({ browser: 'chrome', size: { width, height } }, join(dir, 'perfil'));
const errors: string[] = [];
try {
  const page = await opened.tabs.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.evaluateOnNewDocument(installBench);
  await page.evaluateOnNewDocument(([key, names]) => localStorage.setItem(key, names), [
    LEARNT,
    written(new Set(LESSONS)),
  ] as const);

  let pictures = 0;
  const picture = async (name: string) => {
    await frame(TICK, 'all');
    await page.evaluate(() => window.__ver.shown());
    await page.screenshot({ path: join(dir, `${String(++pictures).padStart(2, '0')}-${name}.png`) as `${string}.png` });
  };
  const frame = async (ms: number, paint: 'all' | 'none' = 'none') => {
    server.advance(ms);
    const { sent } = await page.evaluate((d, n, how) => window.__ver.frame(d, n, how), ms, server.delivered, paint);
    await server.receive(sent);
  };
  const until = async (ready: () => Promise<boolean>, what: string) => {
    for (let i = 0; i < 600; i++) {
      if (await ready()) return;
      await frame(TICK);
      await new Promise((done) => setTimeout(done, 5));
    }
    await picture('atascado');
    throw new Error(`nunca llega: ${what}`);
  };
  const isThere = (sel: string) => async () => (await middleOf(page, sel)) !== null;

  // Somebody has made the room and sends its link.
  await page.goto(`${url}/?sala=${server.invite(Number(values.semilla))}`);
  const hands = new Hands(page);
  await until(() => page.evaluate(() => !!window.__ce), 'el juego');
  await until(isThere('#join'), 'el menú');
  await picture('menu');
  await hands.tap('#join');
  await until(isThere('#lobby[open] #go'), 'la sala');
  // It grows for a while.
  for (let ms = 0; ms < 4000; ms += TICK) await frame(TICK);
  await picture('sala');
  await hands.tap('#go');
  await until(() => Promise.resolve(server.world.phase === Phase.Playing), 'la partida');
  await until(isThere('[data-zone=fire]'), 'los botones');

  const team = new Team({ ...ADAPTIVE, hands: 'thumb' }, Number(values.semilla));
  hands.slotOf = (crop) => Promise.resolve(server.world.seeds.indexOf(crop as never));
  const limit = Number(values.minutos) * 60 * 30;
  const seen = new Set<string>();
  let seq = 0;
  for (; seq < limit && server.world.phase === Phase.Playing; seq++) {
    const { world } = server,
      me = world.players.get(GUEST)!;
    await hands.put(world.tick, me, team.input(world, me, seq));
    await frame(TICK);
    if (performance.now() - since > 60_000) {
      await giveUp();
      giveUp = await takeTurn();
      since = performance.now();
    }
    // Two seconds between one look at what can be chosen and the next.
    if (seq % 60 === 0 && !me.downed) {
      if (await middleOf(page, '.pick.waits')) {
        await hands.tap('.pick');
        for (let i = 0; i < 12; i++) await frame(TICK);
        const kind = await page.$eval('#cards', (el) => (el as HTMLElement).dataset.hand ?? '');
        if (!seen.has(`cartas ${kind}`)) {
          seen.add(`cartas ${kind}`);
          await picture(`cartas-${kind}`);
        }
        await hands.tap(`#cards button:nth-child(${1 + ((seq / 60) % 3)})`);
      }
      if (world.leg === Leg.Village && world.food > 70 && seq % 900 === 0) await hands.tap('#ready');
    }
    const boss = world.enemies.some(isBoss);
    const moment = `dia-${world.day}-${nameIn(Leg, world.leg)}${world.night ? '-noche' : ''}${boss ? '-jefe' : ''}`;
    if (!seen.has(moment) || seq % EVERY === 0) {
      if (!seen.has(moment)) for (let i = 0; i < 90; i++) await frame(TICK);
      seen.add(moment);
      await picture(moment);
    }
  }
  await hands.rest();
  for (let i = 0; i < 400; i++) await frame(TICK);
  await picture('final');
  const { world } = server;
  const end = await page.evaluate(() => ({
    scrolled: [scrollX, scrollY, visualViewport!.scale],
    selected: getSelection()!.toString(),
    touch: document.body.classList.contains('touch'),
  }));
  console.log(
    JSON.stringify(
      {
        tam: values.tam,
        final: nameIn(Phase, world.phase),
        día: world.day,
        minutosDeJuego: +(world.tick / 1800).toFixed(1),
        toques: hands.touches,
        mejoras: world.players.get(GUEST)!.upgrades.length,
        ...end,
        errores: errors,
        segundos: Math.round((performance.now() - started) / 1000),
      },
      null,
      1,
    ),
  );
} finally {
  await opened.close();
  server.close();
  await giveUp();
  for (const one of ['cliente', 'perfil']) rmSync(join(dir, one), { recursive: true, force: true, maxRetries: 3 });
}
