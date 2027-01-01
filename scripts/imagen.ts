// `pnpm imagen`: builds the container image and tries it as a host would: behind a proxy with HTTPS, with a browser that
// plays, visitors who lie about their address, the signals that stop it, and a village that outlives its container.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'puppeteer-core';
import type { LogEvent } from '../packages/server/src/log.ts';
import { MAX_ROOMS_PER_ADDRESS } from '../packages/server/src/limits.ts';
import { Biome, DAY_TICKS, Leg, RUINS, World, savedOf } from '../packages/shared/src/index.ts';
import { NAME, VOLUME, build, containerOf, docker, logOf, remove, removeAll, start } from './imagen/docker.ts';
import { comesBack, SOFTWARE_GPU, openBrowser } from './ver/browser.ts';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, '.verify/imagen');
const PROXY = 'caddy:2-alpine';

/**
 * A server for each way of knowing the address, all behind the same proxy, each at its own port. The proxy keeps what the
 * visitor wrote in X-Forwarded-For and adds the real address after it, which is the hardest case; X-Real-IP, it replaces.
 */
const SERVERS = { cadena: 443, cabecera: 444, 'sin-configurar': 445 } as const;
type ServerName = keyof typeof SERVERS;
const CADDYFILE = `{
  servers {
    trusted_proxies static private_ranges
  }
}
${Object.entries(SERVERS)
  .map(
    ([name, port]) => `https://localhost:${port}, https://proxy:${port} {
  tls internal
  reverse_proxy ${name}:8787 {
    header_up X-Real-IP {remote_host}
  }
}`,
  )
  .join('\n')}`;

/** The server that each visitor who lies about its address attacks, and through where. */
const ATTACKS: readonly [ServerName, string][] = [
  ['cadena', 'wss://proxy:443/ws'],
  ['cabecera', 'wss://proxy:444/ws'],
  ['sin-configurar', 'wss://proxy:445/ws'],
  // Around the proxy, where nobody replaces what the visitor writes.
  ['cabecera', 'ws://cabecera:8787/ws'],
];
const visitorOf = (url: string): string => `visita-${url.replace(/\W+/g, '-')}`;

const SITE = 'https://game.example';
/** The picture that a chat would show of the page that the server gives, and how the server answers if asked for it. */
const PREVIEW = `const at = 'http://127.0.0.1:8787/';
const image = /og:image" content="([^"]+)/.exec(await (await fetch(at)).text())?.[1] ?? '';
console.log(image, image && (await fetch(at + image.split('/').at(-1))).headers.get('content-type'));`;

const HEALTH = `fetch('http://127.0.0.1:8787/health').then((r) => r.text()).then(console.log)`;

const started = performance.now();
const done = (what: string): void =>
  console.log(`ok    ${((performance.now() - started) / 1000).toFixed(0).padStart(3)}s  ${what}`);

function check(condition: boolean, what: string): void {
  if (!condition) throw new Error(what);
}

/** Until `read` gives something. What it waits for takes a second, or minutes in a busy machine. */
async function until<T>(what: string, read: () => Promise<T | undefined | false>, seconds = 30): Promise<T> {
  for (const end = performance.now() + seconds * 1000; performance.now() < end; await sleep(100)) {
    const value = await read();
    if (value !== undefined && value !== false) return value;
  }
  throw new Error(`no ocurrió en ${seconds} s: ${what}`);
}

const events = async (name: ServerName): Promise<LogEvent[]> =>
  (await logOf(name)).map((line) => JSON.parse(line) as LogEvent);

/** A visitor of its own, with an address of its own, who opens as many rooms as they let it. */
async function greedy(name: string, url: string): Promise<{ opened: number; refused: string }> {
  const file = 'packages/server/test/visitor.ts';
  await start(name, ['--volume', `${join(ROOT, file)}:/app/${file}:ro`], NAME, 'node', file, url);
  const line = await until(`la respuesta de ${name}`, async () => (await logOf(name))[0]);
  return JSON.parse(line) as { opened: number; refused: string };
}

const isRunning = async (name: ServerName): Promise<boolean> =>
  (await docker('inspect', '--format', '{{.State.Running}}', containerOf(name))) === 'true';

/** The exit code, once it has ended. */
async function exitOf(name: ServerName, seconds?: number): Promise<number> {
  await until(`el final de ${name}`, async () => !(await isRunning(name)), seconds);
  return Number(await docker('inspect', '--format', '{{.State.ExitCode}}', containerOf(name)));
}

const text = (page: Page, selector: string): Promise<string> => page.$eval(selector, (el) => el.textContent ?? '');

/** How long a container that starts or ends goes on changing the network cards. */
const NETWORK_QUIET_MS = 1500;

/** Opens the game through the proxy and gets to the room with `open`, which presses what has to be pressed. */
async function enter(page: Page, name: ServerName, open: string, search = ''): Promise<void> {
  const port = (await docker('port', containerOf('proxy'), String(SERVERS[name]))).split('\n')[0];
  await comesBack(page);
  const session = await page.createCDPSession();
  // Nobody has signed the certificate of the proxy.
  await session.send('Security.setIgnoreCertificateErrors', { ignore: true });
  const url = `https://localhost:${port.split(':').at(-1)}/${search}`;
  // What the last one says may be only what was left of the first one.
  const failed: string[] = [];
  // Docker adds and removes network cards with each container, and Chrome then drops what it was loading.
  for (let tries = 1; ; tries++) {
    await sleep(NETWORK_QUIET_MS);
    try {
      // With the same address, and something after its `#`, the page would not be loaded again.
      await page.goto('about:blank');
      await page.goto(url);
      await page.waitForSelector(open, { visible: true });
      await page.click(open);
      await page.waitForSelector('#lobby[open]', { timeout: 10_000 });
      break;
    } catch (cause) {
      const said = await page
        .$$eval('#status, #error', (all) =>
          all
            .map((el) => el.textContent)
            .join(' ')
            .trim(),
        )
        .catch(() => '');
      failed.push(`${tries}: ${String(cause)}${said ? ` (la página dice: ${said})` : ''}`);
      if (tries === 3) throw new Error(`no se pudo abrir una sala en ${name}:\n${failed.join('\n')}`, { cause });
    }
  }
}

/** Plays from the room until the game moves. */
async function play(page: Page, name: ServerName): Promise<void> {
  await page.click('#go');
  await page.waitForSelector('#lobby:not([open])');
  const before = await text(page, '#clock');
  await page.keyboard.down('d');
  await until('el reloj de la partida avanza', async () => (await text(page, '#clock')) !== before);
  await page.keyboard.up('d');
  await page.screenshot({ path: join(OUT, `${name}.png`) });
}

const VILLAGE = 'PUEBLVEZ';
/** With the day of the village about to end. To get there takes a whole stretch. */
function atTheVillage(): string {
  const w = new World(1);
  w.addPlayer(0);
  w.setVillage({ ...RUINS, relics: [Biome.Forest] });
  w.start();
  Object.assign(w, { leg: Leg.Village, clock: DAY_TICKS - 90 });
  return JSON.stringify(savedOf(w));
}

/** Somebody plays in a village, the container is replaced by another one, and the village is still there. */
async function comeBack(page: Page, options: string[]): Promise<void> {
  const file = `/app/villages/${VILLAGE}.json`,
    before = atTheVillage();
  const inVolume = (code: string, ...args: string[]): Promise<string> =>
    docker('run', '--rm', '--volume', `${VOLUME}:/app/villages`, NAME, 'node', '-e', code, ...args);
  const read = (): Promise<string> => inVolume(`console.log(fs.readFileSync('${file}', 'utf8'))`);
  const replace = async (): Promise<void> => {
    await remove('cadena');
    await start('cadena', options, NAME);
    await until('cadena escucha', async () => (await events('cadena')).some((e) => e.event === 'start'));
  };
  await inVolume(`fs.writeFileSync('${file}', process.argv[1])`, before);
  await replace();
  await enter(page, 'cadena', '#join', `#pueblo=${VILLAGE}`);
  await play(page, 'cadena');
  await until('el servidor escribe el pueblo', async () => (await read()) !== before);
  const kept = JSON.parse(await read()) as { village: { relics: unknown[] }; journey: { clock: number } | null };
  check(kept.village.relics.length === 1 && kept.journey !== null, `el pueblo no está entero: ${JSON.stringify(kept)}`);
  await page.goto('about:blank');
  await replace();
  // The browser remembers it.
  await enter(page, 'cadena', '.village button');
  check((await text(page, '#go')) === 'Seguir el viaje', 'el viaje no sigue donde estaba');
  await page.screenshot({ path: join(OUT, 'pueblo.png') });
  await page.close();
  done('un pueblo guardado sigue ahí después de sustituir el contenedor, y su viaje también');
}

async function main(): Promise<void> {
  const version = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  await build(ROOT, version);
  done(
    `imagen construida: ${Math.round(Number(await docker('image', 'inspect', '--format', '{{.Size}}', NAME)) / 1e6)} MB`,
  );

  await docker('network', 'create', NAME);
  const ports = Object.values(SERVERS).flatMap((port) => ['--publish', `127.0.0.1::${port}`]);
  // As text and not as a file, which the container might not be allowed to read.
  const script = `printf %s "$CADDYFILE" > /tmp/Caddyfile && exec caddy run --config /tmp/Caddyfile`;
  await start('proxy', [...ports, '--env', `CADDYFILE=${CADDYFILE}`], PROXY, 'sh', '-c', script);
  const proxy = await docker(
    'inspect',
    '--format',
    `{{(index .NetworkSettings.Networks "${NAME}").IPAddress}}`,
    containerOf('proxy'),
  );
  // As strict as a host can be. Without a disk, only the recordings of the rooms that fail are lost.
  const strict = ['--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges'];
  const chain = [...strict, '--env', 'ADDRESS_HEADER=X-Forwarded-For', '--volume', `${VOLUME}:/app/villages`];
  await start('cadena', chain, NAME);
  const only = [
    '--env',
    'ADDRESS_HEADER=X-Real-IP',
    '--env',
    `PROXY_ADDRESSES=${proxy}`,
    '--env',
    `PUBLIC_ORIGIN=${SITE}`,
  ];
  await start('cabecera', [...strict, ...only], NAME);
  await start('sin-configurar', strict, NAME);
  for (const name of Object.keys(SERVERS) as ServerName[]) {
    await until(`${name} escucha`, async () => (await events(name)).some((e) => e.event === 'start'));
    const health = await docker('exec', containerOf(name), 'node', '-e', HEALTH);
    check(health === '{"ok":true,"rooms":0}', `/health respondió ${health}`);
  }
  done('/health responde, sin permisos de más y con el disco de solo lectura');

  for (const [name, expected] of [
    ['cabecera', `${SITE}/preview.png image/png`],
    ['sin-configurar', ''],
  ] as const) {
    const seen = await docker('exec', containerOf(name), 'node', '--input-type=module', '-e', PREVIEW);
    check(seen === expected, `${name}: la vista previa del enlace es «${seen}» y no «${expected}»`);
  }
  done('un chat encuentra la imagen del enlace si el servidor sabe su dirección, y ninguna etiqueta si no');

  for (const [server, url] of ATTACKS) {
    const { opened, refused } = await greedy(visitorOf(url), url);
    check(
      opened === MAX_ROOMS_PER_ADDRESS && refused === 'too-many-rooms',
      `quien se inventa la dirección en ${url} abrió ${opened} salas (${refused || 'nadie lo frenó'})`,
    );
    done(`${server}: quien se inventa la dirección en ${url} abre ${opened} salas y ninguna más`);
  }

  mkdirSync(OUT, { recursive: true });
  const size = { width: 960, height: 540 };
  const gpu = process.env.CI ? SOFTWARE_GPU : undefined;
  const opened = await openBrowser({ browser: 'chrome', size }, join(OUT, 'perfil'), gpu);
  try {
    for (const [server, stop] of [
      ['cadena', ['kill', '--signal', 'INT']],
      ['cabecera', ['stop']],
    ] as const) {
      // Not one of the greedy visitors. If all of them counted as one, there would be no room left for this one.
      const page = await opened.tabs.newPage();
      await enter(page, server, '#create');
      await play(page, server);
      await docker(...stop, containerOf(server));
      check((await exitOf(server)) === 0, `${server} no salió con 0`);
      await until('el aviso al jugador', async () => (await text(page, '#notice')).includes('se reinicia'));
      const log = await logOf(server);
      const player = log.map((line) => JSON.parse(line) as LogEvent).findLast((e) => e.event === 'leave');
      check(player?.latency != null, 'el registro no dice la latencia de quien jugaba');
      check(!/\d+\.\d+\.\d+\.\d+|Pastor/.test(log.join('')), 'el registro tiene una dirección o un nombre');
      done(
        `${server}: un navegador juega por HTTPS y, con ${stop.join(' ')}, recibe el aviso y el servidor sale con 0`,
      );
      console.log(`           ${JSON.stringify(player)}`);
      await page.close();
    }
    await comeBack(await opened.tabs.newPage(), chain);
  } finally {
    await opened.close();
  }

  await docker('kill', '--signal', 'USR2', containerOf('sin-configurar'));
  await until('empieza a vaciarse', async () => (await events('sin-configurar')).some((e) => e.event === 'drain'));
  const asked = performance.now();
  await sleep(2000);
  check(await isRunning('sin-configurar'), 'con salas abiertas, el servidor que se vacía ya no estaba');
  await docker('rm', '--force', containerOf(visitorOf('wss://proxy:445/ws')));
  // The rooms that never started wait a little for whoever left them.
  check((await exitOf('sin-configurar', 60)) === 0, 'al vaciarse no salió con 0');
  done(`SIGUSR2 espera a que terminen las salas (${Math.round((performance.now() - asked) / 1000)} s) y sale con 0`);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    removeAll();
    process.exit(1);
  });

let failed = false;
try {
  rmSync(OUT, { recursive: true, force: true });
  await main();
} catch (error) {
  failed = true;
  console.error(`FALLO ${error instanceof Error ? error.message : String(error)}`);
} finally {
  removeAll();
}
process.exit(failed ? 1 : 0);
