import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, type Browser } from 'puppeteer-core';
import type { BrowserName, Options } from './options.ts';

const PATHS: Record<BrowserName, string> = {
  chrome: process.env.CHROME_BIN || '/usr/bin/google-chrome-stable',
  firefox: process.env.FIREFOX_BIN || '/usr/bin/firefox',
};

const REAL_GPU = ['--use-angle=gl', '--ignore-gpu-blocklist'];
/** Software WebGL draws the same but at another speed, so it only serves to check that everything starts. */
export const SOFTWARE_GPU = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

export const isSoftware = (renderer: string): boolean =>
  /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);

export interface OpenBrowser {
  browser: Browser;
  close(): Promise<void>;
}

/**
 * Nobody can clean up after being killed with SIGKILL, so a small shell waits for that: its input closes when this
 * process ends, however it ends, and then it kills the browser and its children.
 */
function killWithUs(pid: number, temporary: string): () => void {
  const guard = spawn('sh', ['-c', 'cat >/dev/null; kill -9 "-$1"; rm -rf "$2"', 'sh', String(pid), temporary], {
    stdio: ['pipe', 'ignore', 'ignore'],
    detached: true,
  });
  guard.unref();
  return () => guard.kill('SIGKILL');
}

export async function openBrowser(
  { browser: name, size }: Pick<Options, 'browser' | 'size'>,
  profile: string,
  gpu = REAL_GPU,
): Promise<OpenBrowser> {
  // Chrome forgets folders in the temporary directory. Its own must have a short path, because it puts a socket there.
  const temporary = mkdtempSync(join(tmpdir(), 'ce-ver-'));
  try {
    const browser = await launch({
      browser: name,
      executablePath: PATHS[name],
      headless: true,
      defaultViewport: { ...size, deviceScaleFactor: 1 },
      userDataDir: profile,
      protocolTimeout: 30_000,
      env: { ...process.env, TMPDIR: temporary },
      args: name === 'chrome' ? [...gpu, '--hide-scrollbars'] : [],
    });
    const pid = browser.process()?.pid;
    const dismiss = pid === undefined ? () => {} : killWithUs(pid, temporary);
    return {
      browser,
      async close() {
        // If it does not close when asked, the guard is still there to kill it.
        await browser.close();
        dismiss();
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
