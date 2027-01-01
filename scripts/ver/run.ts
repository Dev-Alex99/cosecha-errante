import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { build } from 'vite';
import { SCENARIOS, type Scenario } from '../../packages/shared/src/scenarios.ts';
import { isSoftware, openBrowser, type OpenBrowser } from './browser.ts';
import type { Options } from './options.ts';
import { ScenarioServer } from './server.ts';
import { Session } from './session.ts';

const ROOT = resolve(import.meta.dirname, '../..');

/** What the tests change to see the tool fail. The command line cannot reach it. */
export interface Lab {
  out?: string;
  dist?: string;
  /** Instead of opening a browser of its own. */
  open?: () => Promise<OpenBrowser>;
  scenario?: Scenario;
  gpu?: string[];
  acceptSoftware?: boolean;
}

export interface Report {
  ok: boolean;
  text: string;
  dir: string;
}

/**
 * Builds the client with the test access. It takes under a second, so the pictures always show the current code. With
 * `maps`, next to each script is where each of its lines comes from.
 */
export async function buildClient(outDir: string, { maps = false } = {}): Promise<void> {
  await build({
    root: join(ROOT, 'packages/client'),
    mode: 'ver',
    logLevel: 'error',
    build: { outDir, emptyOutDir: true, minify: false, reportCompressedSize: false, sourcemap: maps && 'hidden' },
  });
}

const firstLine = (error: unknown): string => (error instanceof Error ? error.message : String(error)).split('\n')[0];

export async function ver(options: Options, lab: Lab = {}): Promise<Report> {
  const started = performance.now();
  const name = options.scenario;
  const scenario = lab.scenario ?? SCENARIOS[name];
  const dir = lab.out ?? join(ROOT, '.verify/ver', name);
  // Hidden files of a run: on disk and not in /tmp, which is memory.
  const work = join(dir, '.trabajo');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });

  const problems: string[] = [];
  let opened: OpenBrowser | undefined, server: ScenarioServer | undefined, session: Session | undefined;
  let end: { state: object; summary: string } | null = null;
  try {
    const dist = lab.dist ?? join(work, 'cliente');
    if (!lab.dist) await buildClient(dist);
    server = new ScenarioServer(dist);
    const url = await server.listen();
    opened = await (lab.open?.() ?? openBrowser(options, join(work, 'perfil'), lab.gpu));
    const { browser, tabs } = opened;
    const page = await tabs.newPage();
    // Firefox ignores the size given at launch.
    const { touch: isMobile = false, size } = options;
    await page.setViewport({ ...size, deviceScaleFactor: isMobile ? 2 : 1, hasTouch: isMobile, isMobile });
    session = new Session(browser, page, server, options, dir);
    await session.open(url, scenario, lab.acceptSoftware ?? false);
    for (const step of options.steps) await session.play(step);
    await session.saveSound();
  } catch (error) {
    problems.push(firstLine(error));
    // The picture of the failure usually explains it; if even that fails, the reason above is enough.
    await session?.capture().catch(() => {});
    await session?.saveSound().catch(() => {});
  } finally {
    // Before closing: the server takes the player for absent as soon as it notices, and on a busy machine that is later.
    if (session?.renderer && server?.world) end = { state: session.state(), summary: session.summary() };
    await opened?.close().catch(() => {});
    server?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }

  const consoleErrors = session?.consoleErrors ?? [],
    serverErrors = server?.errors ?? [];
  if (consoleErrors.length > 0) problems.push(`consola: ${firstLine(consoleErrors[0])}`);
  if (serverErrors.length > 0) problems.push(`servidor: ${firstLine(serverErrors[0])}`);
  writeFileSync(join(dir, 'consola.log'), (session?.console ?? []).map((l) => `${l}\n`).join(''));
  writeFileSync(join(dir, 'servidor.log'), (server?.log ?? []).map((l) => `${l}\n`).join(''));

  const ok = problems.length === 0;
  const lines = problems.map((p) => `FALLO ${name} · ${p}`);
  if (session && end) {
    writeFileSync(join(dir, 'estado.json'), `${JSON.stringify({ semilla: scenario.seed, ...end.state }, null, 2)}\n`);
    const kind = isSoftware(session.renderer) ? 'por SOFTWARE, aceptado solo para humo en CI' : 'real';
    lines.push(
      `${ok ? 'ok ' : ''}${name} · webgl ${kind} (${session.renderer}) · semilla ${scenario.seed} · ${end.summary} · ` +
        `${(session.time / 1000).toFixed(1)} s de juego en ${((performance.now() - started) / 1000).toFixed(1)} s`,
    );
  }
  const pictures = session?.pictures.map((p) => p.archivo).join(' ') || 'ninguna';
  lines.push(
    `capturas en ${relative(ROOT, dir)}/: ${pictures} · ${end ? `estado.json · ${existsSync(join(dir, 'sonido.wav')) ? 'sonido.wav · ' : ''}sonidos: ${session?.soundsText()} · ` : ''}` +
      `consola.log (${consoleErrors.length} errores) · servidor.log (${serverErrors.length} errores)`,
  );
  return { ok, text: lines.join('\n'), dir };
}
