import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import type { Browser } from 'puppeteer-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build, draw } from './arte/pack.ts';
import { createPicture, type DrawnClip } from './arte/pictures.ts';
import { ROOT, findCommit, unpackGame } from './repetir/versions.ts';
import { BIOME_PACKS, PACKS, type PackName } from '../packages/client/src/art/drawing.ts';
import { OF_EACH_BOSS } from '../packages/client/src/coming.ts';
import type { Scenario } from '../packages/shared/src/scenarios.ts';
import { closePart, openPart } from './share/parts.ts';
import { contra, showStill } from './ver/contra.ts';
import { changeBetween, type Still } from './ver/film.ts';
import { parseContest } from './ver/options.ts';
import { stopSynthesizing } from './ver/page.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';
import { asNew, type Report } from './ver/verdict.ts';

const OUT = resolve(import.meta.dirname, '../.verify/contra-test');
afterAll(() => rmSync(OUT, { recursive: true, force: true }));

describe('the command line', () => {
  it('takes several scenarios, or all of them, and gives the player something to do', () => {
    const { against, games } = parseContest(['granja', 'noche-48', 'granja', '--contra', 'main'])!;
    expect([against, games.map((g) => g.scenario)]).toEqual(['main', ['granja', 'noche-48']]);
    expect(new Set(games[0].steps.map((step) => step.do))).toEqual(
      new Set(['fire', 'use', 'move', 'capture', 'dash', 'interact', 'wait']),
    );
    expect(parseContest(['todos', '--contra=main'])!.games.length).toBeGreaterThan(10);
  });

  it('leaves the rest of the orders alone', () => {
    expect(parseContest(['granja', '--pasos', 'captura'])).toBeNull();
    expect(() => parseContest(['--contra', 'main'])).toThrow('hace falta un escenario');
    expect(() => parseContest(['nada', '--contra', 'main'])).toThrow('usa humo, granja');
    expect(() => parseContest(['granja', '--contra', 'main', '--navegador', 'firefox'])).toThrow('--navegador');
    expect(() => parseContest(['granja', '--contra', 'main', '--parte', '3/2'])).toThrow('"3/2" no vale');
    expect(() => parseContest(['granja', '--contra', 'main', '--parte', '1/2', '--juntar', 'x'])).toThrow(
      'no vale con',
    );
  });
});

describe('what several machines have seen', () => {
  const ORDER = ['granja', 'noche-48', 'humo', '--contra', 'HEAD'];
  const joinAll = (folder: string, order = ORDER): Promise<Report> =>
    contra(parseContest([...order, '--juntar', folder])!, { out: join(OUT, 'joined') });

  /** What a machine leaves when nothing changes, but `how` can say something else. */
  function leave(folder: string, n: number, how: { asked?: string; scenarios?: string[] } = {}): void {
    const { games } = parseContest(ORDER)!;
    const head = findCommit('HEAD');
    const { asked = JSON.stringify({ base: head, here: head, games }), scenarios = [games[n - 1].scenario] } = how;
    const outcomes = scenarios.map((scenario) => ({ scenario, how: 'same', frames: 5, lines: [`igual ${scenario}`] }));
    closePart(openPart({ n, of: 3 }, folder), { n, of: 3 }, { asked, notes: ['AVISO'], outcomes, seconds: n });
  }

  it('is told in the order in which they were asked for, and as long as the slowest took', async () => {
    const folder = join(OUT, 'all');
    for (const n of [1, 2, 3]) leave(folder, n);
    const { ok, text } = await joinAll(folder);
    expect(text.split('\n')).toEqual([
      'AVISO',
      'igual granja',
      'igual noche-48',
      'igual humo',
      'ok IGUAL en 3 escenarios · 15 cuadros · 3.0 s',
    ]);
    expect(ok).toBe(true);
  });

  it('gives no verdict if something is missing, and says which scenarios', async () => {
    const folder = join(OUT, 'missing');
    for (const n of [1, 3]) leave(folder, n);
    expect(await joinAll(folder)).toEqual({
      ok: false,
      text: 'error: de las 3 partes faltan: 2 (noche-48). Sin ellas no hay veredicto',
    });
    // It got to its end, but without one of its own.
    leave(folder, 2, { scenarios: [] });
    expect(await joinAll(folder)).toEqual({
      ok: false,
      text: 'error: noche-48 ha llegado 0 veces: así no hay veredicto',
    });
    leave(folder, 2, { asked: 'something else' });
    expect((await joinAll(folder)).text).toContain('la parte 2 comparó otras versiones u otros escenarios');
    leave(folder, 2);
    expect((await joinAll(folder, [...ORDER, '--red', '50'])).text).toContain('la parte 1 comparó otras versiones');
  });
});

describe('a scenario that the base does not have', () => {
  const tell = (how: 'same' | 'other' | 'failed', ...lines: string[]) =>
    asNew({ scenario: 'granja', how, frames: 5, lines }, 'base');

  it('is new, and says what came of it, with its pictures', () => {
    expect(tell('same', 'igual     granja · 5 cuadros')).toMatchObject({
      how: 'new',
      lines: ['NUEVO     granja · la base no lo tiene; si juega el de esta copia, se ve igual'],
    });
    const { how, lines } = tell('other', 'DISTINTO  granja · desde el cuadro 4', '          distinto.png');
    expect([how, lines[0]]).toEqual(['new', expect.stringContaining('se ve distinto, desde el cuadro 4')]);
    expect(lines[1]).toBe('          distinto.png');
  });

  it('still fails when it is this copy that breaks', () => {
    const line = 'FALLO     granja · aqui: roto';
    expect(tell('failed', line)).toMatchObject({ how: 'failed', lines: [line] });
  });
});

describe('what changes between two pictures', () => {
  const plain = (): Still => ({ width: 700, height: 500, data: new Uint8Array(700 * 500 * 4).fill(100) });
  const paint = ({ width, data }: Still, x: number, y: number, by: number): void => {
    data[(y * width + x) * 4 + 1] += by;
  };

  it('sees one pixel that changes as little as it can', () => {
    const here = plain();
    paint(here, 650, 499, 1);
    expect(changeBetween(plain(), plain())).toBeNull();
    const change = changeBetween(plain(), here)!;
    expect(change).toMatchObject({ pixels: 1, most: 1, box: { left: 650, top: 499, right: 650, bottom: 499 } });
    // In red, and only it: two by two, because it is enlarged.
    const { width, data } = PNG.sync.read(change.png);
    const red = Array.from({ length: data.length / 4 }, (_, i) => i).filter((i) => data[i * 4] === 255);
    expect(red).toHaveLength(4);
    expect(red[1] - red[0]).toBe(1);
    expect(red[2] - red[0]).toBe(width);
  });

  it('shows the place where most changes', () => {
    const here = plain();
    paint(here, 3, 3, 90);
    for (let x = 600; x < 620; x++) paint(here, x, 400, 5);
    const { pixels, most, png } = changeBetween(plain(), here)!;
    expect([pixels, most]).toEqual([21, 90]);
    const { data } = PNG.sync.read(png);
    let red = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] === 255) red++;
    expect(red).toBe(20 * 4);
  });
});

/** From that frame on, or only in it, one pixel of the corner is a little lighter. It becomes a script of the game. */
function dirty(from: number, to: number): void {
  let frame = 0;
  const loop = (): void => {
    // After the game has asked for its next frame, to be drawn on top of it.
    queueMicrotask(() => requestAnimationFrame(loop));
    if (!window.__picture || ++frame < from || frame > to) return;
    const gl = window.__ce!.view.app.renderer.gl as WebGL2RenderingContext;
    const color = gl.getParameter(gl.COLOR_CLEAR_VALUE) as Float32Array;
    const pixel = new Uint8Array(4);
    gl.readPixels(5, 7, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(5, 7, 1, 1);
    gl.clearColor(pixel[0] / 255, (pixel[1] + 1) / 255, pixel[2] / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(color[0], color[1], color[2], color[3]);
  };
  requestAnimationFrame(loop);
}

/** Of the bosses, whom nobody meets here: to draw them takes as long as all the rest. */
const AWAY: readonly PackName[] = Object.values(OF_EACH_BOSS).flatMap(({ drawings }) => drawings);
const ALL_PACKS = [...PACKS, ...BIOME_PACKS].filter((pack) => !AWAY.includes(pack));
const NOT_HERE = new Set(
  AWAY.flatMap((pack) => {
    const { clips } = JSON.parse(readFileSync(join(ROOT, `packages/client/src/art/packed/${pack}.json`), 'utf8')) as {
      clips: object;
    };
    return Object.keys(clips).map((clip) => clip.split('.')[0]);
  }),
);
/** The same drawings somewhere else in each atlas: they share it with others that nobody uses. */
async function moveDrawings(): Promise<ReadonlyMap<string, Uint8Array>> {
  const { clips } = await draw(undefined, NOT_HERE);
  const extra = ALL_PACKS.map((pack): DrawnClip => {
    const body = [31, 47, 23, 60, 17, 38, 12].map((height, i) => {
      const picture = createPicture(((height * 7) % 40) + 5, height);
      picture.data.fill(255 - i);
      return picture;
    });
    const how = { ticks: body.map(() => 1), loop: true, stays: false, impact: null, feet: { x: 0, y: 0 } };
    return { name: `${pack}er.extra`, pack, ...how, layers: { body } };
  });
  return (await build([...clips, ...extra])).files;
}

function useDrawings(dist: string, files: ReadonlyMap<string, Uint8Array>): void {
  const assets = join(dist, 'assets');
  for (const pack of ALL_PACKS)
    for (const type of ['webp', 'json']) {
      const own = readdirSync(assets).filter((file) => file.startsWith(`${pack}-`) && file.includes(`.${type}`));
      const [first] = own.toSorted((a, b) => a.length - b.length);
      // Or the server would go on giving it as it was.
      for (const file of own) rmSync(join(assets, file));
      writeFileSync(join(assets, first), files.get(`${pack}.${type}`)!);
    }
}

interface Change {
  argv?: string[];
  /** Something more that is different, in the files of the first version. */
  prepare?: (dist: string) => void;
  /** What the base can play. */
  scenarios?: Record<string, Scenario>;
  /** Before they play for the second time. */
  again?: (index: string) => void;
}

describe('two versions in a browser', { timeout: 60_000 }, () => {
  let moved: ReadonlyMap<string, Uint8Array>;
  // Nothing else goes on while every drawing is packed again: before the rest, it does not take their time.
  beforeAll(async () => {
    moved = await moveDrawings();
  }, 60_000);

  /** Plays the same client twice, one of them with something more in its page. */
  async function play(name: string, more: string, how: Change = {}): Promise<Report> {
    const { argv = ['granja', '--tam', '320x240', '--pasos', 'disparar:100 captura'], prepare, again, scenarios } = how;
    const dist = await sharedClient();
    const base = mkdtempSync(join(ROOT, '.verify/contra-cliente-'));
    cpSync(dist, base, { recursive: true });
    const index = join(base, 'index.html');
    writeFileSync(index, readFileSync(index, 'utf8').replace('</head>', `${more}</head>`));
    for (const extension of ['.br', '.gz']) rmSync(index + extension, { force: true });
    prepare?.(base);
    const contest = parseContest([...argv, '--contra', 'HEAD'])!;
    let windows = 0;
    const open = async () => {
      const opened = await sharedBrowser();
      const { browser } = opened;
      const counting = {
        async createBrowserContext() {
          // Two for each time they play.
          if (++windows === 3) again?.(index);
          const tabs = await browser.createBrowserContext();
          return {
            /** Nobody listens to it: the sounds are compared as always, and only their waves are not worked out. */
            async newPage() {
              const page = await tabs.newPage();
              await page.evaluateOnNewDocument(stopSynthesizing);
              return page;
            },
          };
        },
      } as unknown as Browser;
      return { ...opened, browser: counting };
    };
    try {
      return await contra(contest, {
        out: join(OUT, name),
        parts: join(OUT, `${name}-partes`),
        dist: { base, here: dist },
        scenarios,
        open,
      });
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  }

  // One group after the other: eight pages opening at once had each test wait for the rest, near its limit in CI.
  describe('whose pictures are compared', () => {
    it.concurrent('shows the first frame that changes both times, by one pixel, and not what only happens once', async ({
      expect,
    }) => {
      const argv = ['granja', '--tam', '320x240', '--pasos', 'disparar:100 captura'];
      const part = await play(
        'pixel',
        `<script>(${dirty.toString()})(3, 4)</script><style>#hud { opacity: 0.9 }</style>`,
        {
          argv: [...argv, '--parte', '1/1'],
          again: (index) => writeFileSync(index, readFileSync(index, 'utf8').replace('(3, 4)', '(4, 5)')),
        },
      );
      // On a machine of CI. What it saw is told by whoever joins the parts, who has nothing else.
      expect(part).toEqual({ ok: true, text: 'parte 1 de 1: 1 escenario' });
      const parts = join(OUT, 'pixel-partes');
      const contest = parseContest([...argv, '--contra', 'HEAD', '--juntar', parts])!;
      const { ok, text } = await contra(contest, { out: join(OUT, 'pixel') });
      expect(text).toContain('granja · desde el cuadro 4, a los 0.1 s · cambian 1 de 6 cuadros');
      expect(text).toContain('1 píxel entre 5,232 y 5,232; el que más, 1 de 255');
      expect(text).toContain('la partida va igual');
      expect(text).toContain('DISTINTO  granja · la interfaz, a los 0.1 s');
      expect(text).toContain('DISTINTO en 1 de 1 escenario');
      for (const file of ['distinto.png', 'interfaz.png', 'base.png', 'aqui.png'])
        expect(existsSync(join(OUT, 'pixel/granja', file))).toBe(true);
      expect(ok).toBe(false);
    });

    it.concurrent('are the same picture wherever each drawing is in its atlas: a new one changes only what it draws', async ({
      expect,
    }) => {
      // A scale that is not a whole number looks at the very edges of the atlas, which is what `INSIDE` is for. Without a
      // graphics card they are looked up too roughly for any margin, but there it is seen if something is not `crisp`.
      const size = process.env.CI ? '640x360' : '1000x560';
      const argv = ['enemigos', '--tam', size, '--pasos', 'disparar:100 captura'];
      const { ok, text } = await play('moved', '', { argv, prepare: (base) => useDrawings(base, moved) });
      expect(text).toContain('IGUAL en 1 escenario');
      expect(ok).toBe(true);
    });
  });

  describe('of which only what they say counts', () => {
    it.concurrent('the copy of the interface that is photographed changes nothing in the game', async ({ expect }) => {
      const opened = await sharedBrowser();
      try {
        const page = await opened.tabs.newPage();
        await page.setContent('<p><input type="radio" name="one" checked><input type="radio" name="one"></p>');
        await page.evaluate(() => Object.assign(window, { __ver: { shown: () => Promise.resolve() } }));
        const chosen = () => page.$$eval('input', (all) => all.map(({ checked }) => checked));
        await page.evaluate(showStill);
        expect(await chosen()).toEqual([true, false, true, false]);
        await page.evaluate(() => document.dispatchEvent(new Event('still-seen')));
        expect(await chosen()).toEqual([true, false]);
      } finally {
        await opened.close();
      }
    });

    it.concurrent('what beats before or after an element is photographed as it is, and stays so', async ({
      expect,
    }) => {
      const opened = await sharedBrowser();
      try {
        const page = await opened.tabs.newPage();
        await page.setContent(`<style>
        p::before, p::after { content: ''; opacity: 0; animation: beat 1s infinite linear }
        p::after { animation-duration: 2s }
        @keyframes beat { to { opacity: 1 } }
      </style><p></p>`);
        await page.evaluate(() => {
          Object.assign(window, { __ver: { shown: () => Promise.resolve() } });
          for (const one of document.getAnimations()) {
            one.pause();
            one.currentTime = 500;
          }
        });
        await page.evaluate(showStill);
        const copy = await page.evaluate(() => {
          const el = document.querySelectorAll('p')[1];
          const moving = document.getAnimations().filter(({ effect }) => (effect as KeyframeEffect).target === el);
          return [...['::before', '::after'].map((part) => getComputedStyle(el, part).opacity), moving.length];
        });
        expect(copy).toEqual(['0.5', '0.25', 0]);
        await page.evaluate(() => document.dispatchEvent(new Event('still-seen')));
        expect(await page.evaluate(() => document.head.querySelectorAll('style').length)).toBe(1);
      } finally {
        await opened.close();
      }
    });

    it.concurrent('when a version fails, says which one and does not wait for it', async ({ expect }) => {
      const { ok, text } = await play('broken', '<script>console.error("roto")</script>');
      expect(text).toContain('FALLO     granja · base: roto');
      expect(text).toContain('FALLO: sin comparar 1 de 1 escenario');
      expect(ok).toBe(false);
    });

    it.concurrent('what the base does not have is new, and it is not wrong that the base cannot play it', async ({
      expect,
    }) => {
      const { ok, text } = await play('new', '<script>console.error("roto")</script>', { scenarios: {} });
      expect(text.split('\n')).toEqual([
        'NUEVO     granja · la base no lo tiene; si juega el de esta copia, falla: roto',
        'sin contar 1 escenario que la base no tiene',
      ]);
      expect(ok).toBe(true);
    });
  });
});

it('takes a commit out whole, with the dependencies installed here', async () => {
  const dir = join(OUT, 'HEAD');
  unpackGame('HEAD', dir);
  expect(existsSync(join(dir, 'packages/client/node_modules/pixi.js/package.json'))).toBe(true);
  // Its shared, not the one of this worktree.
  const shared = readFileSync(join(dir, 'packages/client/node_modules/@ce/shared/package.json'), 'utf8');
  writeFileSync(join(dir, 'packages/shared/package.json'), '{}');
  expect(readFileSync(join(dir, 'packages/client/node_modules/@ce/shared/package.json'), 'utf8')).toBe('{}');
  expect(readFileSync(join(ROOT, 'packages/shared/package.json'), 'utf8')).toContain(JSON.parse(shared).name);
});
