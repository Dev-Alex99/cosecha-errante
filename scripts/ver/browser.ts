import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TimeoutError, launch, type Browser, type BrowserContext, type Page } from 'puppeteer-core';
import { guard } from '../orphans.ts';
import type { BrowserName, Options } from './options.ts';
import { stopPainting } from './page.ts';

const PATHS: Record<BrowserName, string> = {
  chrome: process.env.CHROME_BIN || '/usr/bin/google-chrome-stable',
  firefox: process.env.FIREFOX_BIN || '/usr/bin/firefox',
};

const REAL_GPU = ['--use-angle=gl', '--ignore-gpu-blocklist'];
/**
 * For comparing two pictures point by point. Through OpenGL, the driver of the card this was made on gives, once in some
 * thousands of frames, other pixels for the very same orders; through Vulkan, it never did. The interface is painted by
 * the processor: under a petal that is halfway through fading, the card mixed three points of a letter in another way in
 * one of two equal pages, and always in the same one (issue #216).
 */
export const EXACT_GPU = [
  '--use-angle=vulkan',
  '--enable-features=Vulkan',
  '--ignore-gpu-blocklist',
  '--disable-gpu-rasterization',
];
/**
 * Software WebGL draws the same but at another speed, so it only serves to check that everything starts. The interface
 * goes straight to the processor: through a graphics card that is not there, it took three of the four cores of CI.
 */
export const SOFTWARE_GPU = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing'];
/**
 * Mesa also draws with the processor, and in less than a third of the time: 20 s for what took 73 in the same machine of
 * CI. Only where comparar.yml has installed it.
 */
const MESA = '/usr/share/vulkan/icd.d/lvp_icd.json';

/** The quickest way to draw every point without a graphics card. */
export function withoutCard(): string[] {
  if (!existsSync(MESA)) return SOFTWARE_GPU;
  process.env.VK_DRIVER_FILES = MESA;
  return [...EXACT_GPU, '--disable-gpu-compositing'];
}

/**
 * Redrawing only a part of the interface reuses the rest if the graphics process has already let go of it, and then the
 * soft edges are painted twice: two runs of the same command gave different pictures when the machine was busy.
 */
const SAME_PIXELS = '--disable-partial-raster';

export const isSoftware = (renderer: string): boolean =>
  /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);

export interface OpenBrowser {
  browser: Browser;
  /** Where to open pages. */
  tabs: BrowserContext;
  close(): Promise<void>;
}

/**
 * For a page that moves by itself and whose picture does not matter. Where the processor also draws, as in CI, one page
 * took more than a core, and whatever the others were waiting for came late. Better before opening the game.
 */
export async function unwatched(page: Page): Promise<Page> {
  await page.evaluateOnNewDocument(stopPainting);
  // What is already open, in the tabs that the game opens.
  await page.evaluate(stopPainting);
  return page;
}

/** What a browser may take to open, in ms. It is less than a second, unless it never does. */
const OPENS = 20_000;

/**
 * Chrome started and said nothing for 30 s in two machines of CI, one after the other, and opened at once in the next. One
 * that does not answer is left behind for another, which finds what it needs already read from the disk. Whatever else
 * goes wrong would do so again.
 */
export async function insist<T>(open: (time: number) => Promise<T>): Promise<T> {
  try {
    return await open(1);
  } catch (cause) {
    if (!(cause instanceof TimeoutError)) throw cause;
    console.warn(`el navegador no contestó en ${OPENS / 1000} s y se abre otro: ${cause.message}`);
    return open(2);
  }
}

/** For a page of the production build, which would open with the scene of the first time. */
export async function comesBack(page: Page): Promise<Page> {
  await page.evaluateOnNewDocument(() => {
    if (location.protocol.startsWith('http')) localStorage.setItem('ce:entrance', 'yes');
  });
  return page;
}

export async function openBrowser(
  { browser: name, size }: Pick<Options, 'browser' | 'size'>,
  profile: string,
  gpu = REAL_GPU,
): Promise<OpenBrowser> {
  // Chrome forgets folders in the temporary directory. Its own must have a short path, because it puts a socket there.
  const temporary = mkdtempSync(join(tmpdir(), 'ce-ver-'));
  try {
    const browser = await insist((time) =>
      launch({
        browser: name,
        executablePath: PATHS[name],
        headless: true,
        defaultViewport: { ...size, deviceScaleFactor: 1 },
        // The one that did not answer may still be letting go of its own.
        userDataDir: time === 1 ? profile : `${profile}-${time}`,
        timeout: OPENS,
        protocolTimeout: 30_000,
        env: { ...process.env, TMPDIR: temporary },
        args: name === 'chrome' ? [...gpu, '--hide-scrollbars', SAME_PIXELS] : [],
      }),
    );
    const orphans = guard(temporary);
    orphans.watch(0, browser.process()?.pid);
    return {
      browser,
      tabs: browser.defaultBrowserContext(),
      async close() {
        // If it does not close when asked, the guard is still there to kill it.
        await browser.close();
        orphans.dismiss();
        rmSync(temporary, { recursive: true, force: true, maxRetries: 3 });
      },
    };
  } catch (cause) {
    rmSync(temporary, { recursive: true, force: true });
    const reason = cause instanceof Error ? cause.message.split('\n')[0] : String(cause);
    throw new Error(
      `no se pudo abrir ${PATHS[name]}: ${reason}. Si está en otro sitio: ${name.toUpperCase()}_BIN=<ruta> pnpm ver ...`,
      { cause },
    );
  }
}
