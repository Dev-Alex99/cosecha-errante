import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import type { Browser } from 'puppeteer-core';
import { afterAll, describe, expect, it } from 'vitest';
import { ROOT, unpackGame } from './repetir/versions.ts';
import { contra, showStill, type Report } from './ver/contra.ts';
import { changeBetween, type Still } from './ver/film.ts';
import { parseContest, parseSteps } from './ver/options.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';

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

describe('two versions in a browser', { timeout: 60_000 }, () => {
  /** Plays the same client twice, one of them with something more in its page. */
  async function play(name: string, more: string, change: (index: string) => void = () => {}): Promise<Report> {
    const dist = await sharedClient();
    const base = mkdtempSync(join(ROOT, '.verify/contra-cliente-'));
    cpSync(dist, base, { recursive: true });
    const index = join(base, 'index.html');
    writeFileSync(index, readFileSync(index, 'utf8').replace('</head>', `${more}</head>`));
    for (const extension of ['.br', '.gz']) rmSync(index + extension, { force: true });
    const { games } = parseContest(['granja', '--contra', 'HEAD', '--tam', '320x240'])!;
    const steps = parseSteps('disparar:100 captura');
    let windows = 0;
    const open = async () => {
      const opened = await sharedBrowser();
      const { browser } = opened;
      const counting = {
        createBrowserContext() {
          // Two for each time they play.
          if (++windows === 3) change(index);
          return browser.createBrowserContext();
        },
      } as unknown as Browser;
      return { ...opened, browser: counting };
    };
    try {
      return await contra(
        { against: 'HEAD', games: [{ ...games[0], steps }] },
        { out: join(OUT, name), dist: { base, here: dist }, open },
      );
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  }

  it.concurrent('shows the first frame that changes both times, by one pixel, and not what only happens once', async () => {
    const { ok, text } = await play(
      'pixel',
      `<script>(${dirty.toString()})(3, 4)</script><style>#hud { opacity: 0.9 }</style>`,
      (index) => writeFileSync(index, readFileSync(index, 'utf8').replace('(3, 4)', '(4, 5)')),
    );
    expect(text).toContain('granja · desde el cuadro 4, a los 0.1 s · cambian 1 de 6 cuadros');
    expect(text).toContain('1 píxel entre 5,232 y 5,232; el que más, 1 de 255');
    expect(text).toContain('la partida va igual');
    expect(text).toContain('DISTINTO  granja · la interfaz, a los 0.1 s');
    expect(text).toContain('DISTINTO en 1 de 1 escenario');
    for (const file of ['distinto.png', 'interfaz.png', 'base.png', 'aqui.png'])
      expect(existsSync(join(OUT, 'pixel/granja', file))).toBe(true);
    expect(ok).toBe(false);
  });

  it.concurrent('the copy of the interface that is photographed changes nothing in the game', async () => {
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

  it.concurrent('when a version fails, says which one and does not wait for it', async () => {
    const { ok, text } = await play('broken', '<script>console.error("roto")</script>');
    expect(text).toContain('FALLO     granja · base: roto');
    expect(text).toContain('FALLO: sin comparar 1 de 1 escenario');
    expect(ok).toBe(false);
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
