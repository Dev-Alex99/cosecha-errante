import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { TimeoutError } from 'puppeteer-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LESSONS } from '../packages/client/src/guide/names.ts';
import { EnemyKind } from '../packages/shared/src/index.ts';
import { SCENARIOS, type Scenario } from '../packages/shared/src/scenarios.ts';
import { EXACT_GPU, SOFTWARE_GPU, insist, isSoftware, openBrowser, unwatched } from './ver/browser.ts';
import { parseOptions, parseSteps } from './ver/options.ts';
import { installBench, type Paint } from './ver/page.ts';
import { ver, type Lab } from './ver/run.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';
import { Wire } from './ver/wire.ts';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, '.verify/ver-test');

describe('the command line', () => {
  it('reads what the audit asked for', () => {
    const argv = ['noche-48', '--pasos', 'mover:d:500 usar:3 captura', '--red', '120,20', '--navegador', 'firefox'];
    expect(parseOptions([...argv, '--tam', '800x600'])).toEqual({
      scenario: 'noche-48',
      steps: [{ do: 'move', to: 'd', ms: 500 }, { do: 'use', crop: 3 }, { do: 'capture' }],
      net: { ms: 120, jitter: 20 },
      browser: 'firefox',
      size: { width: 800, height: 600 },
      touch: false,
      plain: false,
    });
  });

  it('is a phone if it is asked to', () => {
    expect(parseOptions(['humo', '--dedo']).touch).toBe(true);
  });

  it('plays as whoever has not learnt some things, or any', () => {
    const lessons = (guide: string) => parseOptions(['humo', '--guia', guide]).lessons;
    expect(lessons('feed,plant')).toEqual(['feed', 'plant']);
    expect(lessons('toda')).toEqual(LESSONS);
    expect(() => lessons('volar')).toThrow('--guia');
  });

  it.each(Object.keys(SCENARIOS))('looks at %s without being told its steps', (name) => {
    expect(() => parseOptions([name])).not.toThrow();
  });

  it('always ends with a picture', () => {
    expect(parseSteps('esperar:100')).toEqual([{ do: 'wait', ms: 100 }, { do: 'capture' }]);
    expect(parseSteps('rafaga:8:50')).toEqual([{ do: 'burst', frames: 8, every: 50, focus: 'jugador' }]);
  });

  it.each([
    ['saltar', 'no es un paso'],
    ['constructor', 'no es un paso'],
    ['mover', 'no tiene los datos'],
    ['captura:1', 'no tiene los datos'],
    ['mover:x:100', '"x" no vale'],
    ['esperar:1e3', '"1e3" no vale'],
    ['usar:99', '"99" no vale'],
    ['elegir:99', '"99" no vale'],
    ['rafaga:25:50', '"25" no vale'],
    ['rafaga:8:50:cielo', '"cielo" no vale; usa jugador, mira, todo, parcela, enemigo, tick, wasp'],
  ])('rejects the step %s', (step, message) => {
    expect(() => parseSteps(step)).toThrow(message);
  });

  it.each([
    [[], 'hace falta un escenario'],
    [['nada'], 'usa humo, granja'],
    [['humo', '--red', '20,50'], 'la variación no puede superar'],
    [['humo', '--navegador', 'safari'], 'usa chrome, firefox'],
    [['humo', '--tam', '1280'], 'ANCHOxALTO'],
    [['humo', '--js', 'alert(1)'], "Unknown option '--js'"],
  ])('rejects %j', (argv, message) => {
    expect(() => parseOptions(argv)).toThrow(message);
  });
});

describe('the simulated network', () => {
  /** Sends a message every 33 ms for 20 s. Returns when each one left and how long it took, in order of arrival. */
  function send(net: Wire['net']): { left: number; took: number }[] {
    const wire = new Wire(1);
    wire.net = net;
    const out: { left: number; took: number }[] = [];
    let now = 0;
    for (; now < 21_000; now++) {
      const left = now;
      if (left < 20_000 && left % 33 === 0) wire.send(now, () => out.push({ left, took: now - left }));
      wire.release(now);
    }
    return out;
  }

  it('delays every message without reordering, and now and then it stalls', () => {
    const all = send({ ms: 120, jitter: 20 });
    expect(all).toHaveLength(607);
    expect(all.map((m) => m.left)).toEqual(all.map((m) => m.left).toSorted((a, b) => a - b));
    expect(Math.min(...all.map((m) => m.took))).toBeGreaterThanOrEqual(100);
    const late = all.filter((m) => m.took > 141);
    expect(late.length).toBeGreaterThan(10);
    expect(late.length).toBeLessThan(all.length / 4);
  });

  it('without --red delivers at once', () => {
    expect(send(null).every((m) => m.took === 0)).toBe(true);
  });
});

describe('in a browser', { timeout: 60_000 }, () => {
  let dist = '',
    lab: Lab = {};
  // As `pnpm humo`: by software only where there is nothing else, because it takes twice as long.
  const software = Boolean(process.env.CI);
  const play = (name: string, steps: string, change: Lab = {}) =>
    ver(
      { ...parseOptions(['granja', '--tam', '640x360']), steps: parseSteps(steps) },
      { ...lab, out: join(OUT, name), ...change },
    );
  /** The processes that still use the profile of a run. */
  const alive = (name: string): string[] =>
    spawnSync('ps', ['-eo', 'args'], { encoding: 'utf8' })
      .stdout.split('\n')
      .filter((args) => args.includes(join(OUT, name)));

  beforeAll(async () => {
    rmSync(OUT, { recursive: true, force: true });
    dist = await sharedClient();
    // Pictures are compared point by point.
    lab = software ? { dist, gpu: SOFTWARE_GPU, acceptSoftware: true } : { dist, gpu: EXACT_GPU };
  });
  afterAll(() => rmSync(OUT, { recursive: true, force: true }));

  // All at once: each one waits for its page or its browser, and time in the game is moved by hand.
  it.concurrent('the same command gives the same pictures and state, and leaves nothing running', async ({
    expect,
  }) => {
    const steps = 'mover:d rafaga:3:50 mover:alto usar:3 captura';
    // As if the machine were busy with something else: what a click sets in motion goes on meanwhile, and must not be seen.
    const slowly: Lab['open'] = async () => {
      const opened = await openBrowser(
        { browser: 'chrome', size: { width: 640, height: 360 } },
        join(OUT, 'b/perfil'),
        lab.gpu,
      );
      const { tabs } = opened,
        newPage = tabs.newPage.bind(tabs);
      tabs.newPage = async () => {
        const page = await newPage(),
          click = page.click.bind(page);
        page.click = async (where: string) => {
          await click(where);
          await setTimeout(90);
        };
        return page;
      };
      return opened;
    };
    const playAndCheck = async (name: string): Promise<void> => {
      const { ok, text } = await play(name, steps, name === 'b' ? { open: slowly } : {});
      expect(text).toContain(software ? 'por SOFTWARE' : 'webgl real');
      expect(ok).toBe(true);
      expect(alive(name)).toEqual([]);
    };
    await Promise.all(['a', 'b'].map(playAndCheck));
    const read = (name: string, file: string) => readFileSync(join(OUT, name, file));
    const different = ['01.png', '02.png', 'estado.json'].filter((file) => !read('a', file).equals(read('b', file)));
    // Where CI picks up what a failure leaves: without both, nobody can tell what changed.
    if (different.length > 0)
      for (const name of ['a', 'b'])
        cpSync(join(OUT, name), join(ROOT, '.verify/ver/distintas', name), { recursive: true });
    expect(different).toEqual([]);
    const state = JSON.parse(readFileSync(join(OUT, 'a/estado.json'), 'utf8'));
    expect(state).toMatchObject({ escenario: 'granja', semilla: 7, ms: 400, almacén: { Calabaza: 1 } });
    // As it was while playing: closing the browser leaves the player out, sooner or later.
    expect(state.jugadores[0].ausente).toBe(false);
    // Walking is heard, or is said to have no sound yet.
    const walked = state.sonidos.filter((s: { sonido: string }) => s.sonido === 'step').length;
    expect(walked + (state.sinHacer.step ?? 0)).toBeGreaterThan(0);
    expect(state.capturas).toEqual([
      { archivo: '01.png', ms: 150, fotogramas: 3 },
      { archivo: '02.png', ms: 400 },
    ]);
  });

  it.concurrent('writes down each sound when it plays, and a burst follows an enemy until after its death', async ({
    expect,
  }) => {
    const scenario: Scenario = {
      ...SCENARIOS.granja,
      setUp: (w) => {
        SCENARIOS.granja.setUp(w);
        w.enemies = [];
        const { x, y } = w.players.get(0)!.mover;
        w.spawnEnemy(EnemyKind.Tick, x + 90, y)!.hp = 1;
      },
    };
    const steps = 'apuntar:300:31 disparar rafaga:5:100:enemigo rafaga:2:50:enemigo';
    const { ok, text, dir } = await play('sounds', steps, { scenario, open: sharedBrowser });
    // The first burst goes on after the kill; the second finds nobody.
    expect(ok).toBe(false);
    expect(text).toContain('no hay ningún enemigo');
    const state = JSON.parse(readFileSync(join(dir, 'estado.json'), 'utf8'));
    expect(state.capturas[0]).toEqual({ archivo: '01.png', ms: 500, fotogramas: 5 });
    const sounds: { ms: number; sonido: string }[] = state.sonidos;
    expect(state.sonidos[0]).toEqual({ ms: expect.any(Number), sonido: 'shoot', db: expect.any(Number), lado: 0 });
    expect(state.volumen.pico).toBeLessThanOrEqual(-1);
    expect(state.volumen.máximo).toBeGreaterThan(-60);
    expect(readFileSync(join(dir, 'sonido.wav')).toString('latin1', 0, 4)).toBe('RIFF');
    // The last one is the ground under a restless plant of that farm.
    expect(sounds.map((s) => s.sonido)).toEqual(['shoot', 'hit', 'kill', 'drop', 'full', 'wakingRise']);
    const [shoot, hit, kill] = sounds.map((s) => s.ms);
    expect(shoot).toBeLessThanOrEqual(50);
    expect(hit).toBeGreaterThan(shoot + 100);
    expect(kill).toBe(hit);
  });

  it.concurrent('nothing moves in a page that nobody watches, not even what CSS adds to an element', async ({
    expect,
  }) => {
    const opened = await sharedBrowser();
    try {
      const page = await unwatched(await opened.tabs.newPage());
      const moving = await page.evaluate(() => {
        const css = 'animation: x 1s infinite; content: "x"';
        document.body.innerHTML = `<style>@keyframes x { to { opacity: 0 } } p, p::before, p::after { ${css} }</style><p>x`;
        return document.getAnimations().length;
      });
      expect(moving).toBe(0);
    } finally {
      await opened.close();
    }
  });

  it.concurrent('what a message sets in motion goes the same whether it comes before its frame or during it', async ({
    expect,
  }) => {
    const opened = await sharedBrowser();
    try {
      const page = await opened.tabs.newPage();
      await page.setContent('<style>.on { animation: x 1s } @keyframes x { to { opacity: 0 } }</style><p></p><p></p>');
      await page.evaluate(installBench);
      const times = await page.evaluate(async () => {
        const [before, during] = document.querySelectorAll('p');
        await window.__ver.frame(20, 0, 'none');
        before.className = 'on';
        requestAnimationFrame(() => (during.className = 'on'));
        for (let i = 0; i < 3; i++) await window.__ver.frame(20, 0, 'none');
        return document.getAnimations().map(({ currentTime }) => currentTime);
      });
      expect(times).toEqual([40, 40]);
    } finally {
      await opened.close();
    }
  });

  it.concurrent('does not give a picture that needs a texture from a frame it did not paint', async ({ expect }) => {
    const opened = await sharedBrowser();
    try {
      const page = await opened.tabs.newPage();
      await page.evaluate(installBench);
      /** One frame that draws in a texture, or only looks at it. The bench never touches what the game asks for. */
      const frame = (paint: Paint, draws: boolean): Promise<string> =>
        page.evaluate(
          async (how, draw) => {
            const kept = window as unknown as { gl?: WebGL2RenderingContext; map?: WebGLFramebuffer };
            const gl = (kept.gl ??= document.createElement('canvas').getContext('webgl2')!);
            const map = (kept.map ??= gl.createFramebuffer());
            requestAnimationFrame(() => {
              gl.bindFramebuffer(gl.FRAMEBUFFER, map);
              if (draw) {
                gl.clear(gl.COLOR_BUFFER_BIT);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
              }
              gl.bindFramebuffer(gl.FRAMEBUFFER, null);
              gl.drawArrays(gl.TRIANGLES, 0, 3);
            });
            return window.__ver.frame(16, 0, how).then(
              () => `${window.__ver.draws} draws`,
              (error: Error) => error.message,
            );
          },
          paint,
          draws,
        );
      expect(await frame('all', true)).toBe('2 draws');
      expect(await frame('none', false)).toBe('1 draws');
      expect(await frame('all', false)).toBe('1 draws');
      expect(await frame('none', true)).toBe('2 draws');
      expect(await frame('all', false)).toContain('a texture drawn in a frame that was not painted');
      expect(await frame('all', true)).toBe('2 draws');
      expect(await frame('all', false)).toBe('1 draws');
    } finally {
      await opened.close();
    }
  });

  it.concurrent('gives the picture if that texture is no longer used, as that of the lights by day', async ({
    expect,
  }) => {
    const opened = await sharedBrowser();
    try {
      const page = await opened.tabs.newPage();
      await page.evaluate(installBench);
      /** One frame that draws in its texture or not, and that looks at it or not. */
      const frame = (paint: Paint, draws: boolean, looks: boolean): Promise<string> =>
        page.evaluate(
          async (how, draw, see) => {
            const kept = window as unknown as {
              gl?: WebGL2RenderingContext;
              map?: { surface: WebGLFramebuffer; texture: WebGLTexture };
            };
            const gl = (kept.gl ??= document.createElement('canvas').getContext('webgl2')!);
            if (!kept.map) {
              kept.map = { surface: gl.createFramebuffer(), texture: gl.createTexture() };
              gl.bindTexture(gl.TEXTURE_2D, kept.map.texture);
              gl.bindFramebuffer(gl.FRAMEBUFFER, kept.map.surface);
              gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, kept.map.texture, 0);
            }
            const { surface, texture } = kept.map;
            requestAnimationFrame(() => {
              gl.bindFramebuffer(gl.FRAMEBUFFER, surface);
              if (draw) gl.drawArrays(gl.TRIANGLES, 0, 3);
              gl.bindFramebuffer(gl.FRAMEBUFFER, null);
              if (see) gl.bindTexture(gl.TEXTURE_2D, texture);
              gl.drawArrays(gl.TRIANGLES, 0, 3);
            });
            return window.__ver.frame(16, 0, how).then(
              () => 'ok',
              (error: Error) => error.message,
            );
          },
          paint,
          draws,
          looks,
        );
      expect(await frame('none', true, true)).toBe('ok');
      expect(await frame('all', false, false)).toBe('ok');
      expect(await frame('all', false, true)).toContain('a texture drawn in a frame that was not painted');
    } finally {
      await opened.close();
    }
  });

  it.concurrent('can be asked for after the sun comes up', async ({ expect }) => {
    // Only the last frame of a step is painted, and by then nobody looks at that of the lights.
    const { ok, text } = await play('dawn', 'esperar:4000 captura', {
      scenario: SCENARIOS.amanecer,
      open: sharedBrowser,
    });
    expect(text).not.toContain('FALLO');
    expect(ok).toBe(true);
  });

  it.concurrent('fails on a console error', async ({ expect }) => {
    const broken = join(OUT, 'dist-console');
    cpSync(dist, broken, { recursive: true });
    const index = join(broken, 'index.html');
    writeFileSync(
      index,
      readFileSync(index, 'utf8').replace('</body>', '<script>console.error("roto")</script></body>'),
    );
    const { ok, text } = await play('console', 'captura', { dist: broken, open: sharedBrowser });
    expect(ok).toBe(false);
    expect(text).toContain('consola: roto');
    expect(text).toContain('consola.log (1 errores)');
  });

  it.concurrent('a biome arrives without waiting for the graphics card to read what it has drawn', async ({
    expect,
  }) => {
    const spied = join(OUT, 'dist-reads');
    cpSync(dist, spied, { recursive: true });
    const index = join(spied, 'index.html');
    const spy = `<script>{
      const { prototype } = CanvasRenderingContext2D, read = prototype.getImageData;
      prototype.getImageData = function (...where) {
        // Pixi looks at what the browser can do before there is a game.
        if (window.__ce) console.log('reads from ' + (this.getContextAttributes().willReadFrequently ? 'memory' : 'the card'));
        return read.apply(this, where);
      };
    }</script></head>`;
    writeFileSync(index, readFileSync(index, 'utf8').replace('</head>', spy));
    const { dir } = await play('reads', 'captura', { dist: spied, open: sharedBrowser });
    const said = readFileSync(join(dir, 'consola.log'), 'utf8');
    expect(said).toContain('reads from memory');
    expect(said).not.toContain('reads from the card');
  });

  it.concurrent('fails when the server throws, and still leaves a picture and nothing running', async ({ expect }) => {
    const scenario: Scenario = {
      ...SCENARIOS.granja,
      setUp: (w) => {
        SCENARIOS.granja.setUp(w);
        w.step = () => {
          throw new Error('mundo roto');
        };
      },
    };
    const { ok, text } = await play('server', 'esperar:100', { scenario });
    expect(ok).toBe(false);
    expect(text).toContain('servidor: mundo roto');
    expect(existsSync(join(OUT, 'server/01.png'))).toBe(true);
    expect(alive('server')).toEqual([]);
  });

  it.concurrent('fails when the graphics are not real', async ({ expect }) => {
    const { ok, text } = await play('software', 'captura', { gpu: SOFTWARE_GPU, acceptSoftware: false });
    expect(ok).toBe(false);
    expect(text).toContain('dibuja por software');
  });

  it.concurrent('without WebGL the game says so instead of drawing something else', async ({ expect }) => {
    const { ok, text } = await play('no-webgl', 'captura', { gpu: ['--disable-3d-apis'] });
    expect(ok).toBe(false);
    expect(text).toContain('El juego necesita WebGL');
    expect(readdirSync(join(OUT, 'no-webgl'))).toContain('01.png');
    expect(alive('no-webgl')).toEqual([]);
  });

  it('its test access is caught if it ever reaches a production build', () => {
    const { status, stderr } = spawnSync(process.execPath, [join(ROOT, 'scripts/check-build.mjs'), dist], {
      encoding: 'utf8',
    });
    expect(status).toBe(1);
    expect(stderr).toContain('it contains __ce');
  });
});

describe('a browser that does not open', () => {
  const slow = new TimeoutError('Timed out');

  it('is left behind for another one, only once', async () => {
    const tried: number[] = [];
    const opened = await insist((time) => {
      tried.push(time);
      return time === 1 ? Promise.reject(slow) : Promise.resolve('open');
    });
    expect([opened, tried]).toEqual(['open', [1, 2]]);
    await expect(insist(() => Promise.reject(slow))).rejects.toBe(slow);
  });

  it('is not tried again when it says why', async () => {
    const wrong = new Error('Browser was not found');
    let times = 0;
    await expect(insist(() => Promise.reject((times++, wrong)))).rejects.toBe(wrong);
    expect(times).toBe(1);
  });
});

it('knows the names of software renderers', () => {
  expect(isSoftware('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))')).toBe(true);
  expect(isSoftware('ANGLE (Intel, Mesa Intel(R) Graphics (ARL), OpenGL ES 3.2)')).toBe(false);
});
