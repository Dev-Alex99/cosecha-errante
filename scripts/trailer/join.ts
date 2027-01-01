import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { channelsOf, loudest, loudness, truePeak, wav, RATE } from '../sonidos/measure.ts';
import { openBrowser } from '../ver/browser.ts';
import { ScenarioServer } from '../ver/server.ts';
import { Session } from '../ver/session.ts';
import { SCENARIOS } from '../../packages/shared/src/scenarios.ts';
import { LONG, NAMES, secondsOf, shotOf, startOf, type ShotName } from './shots.ts';
import { LOUD, mixOf, renderLoud, scoreOf, type Said } from './sound.ts';

/** What a chat takes, in bytes. Under 16 MB, whoever counts them. */
const LIMIT = 15.5e6;
const AUDIO = { long: 192_000, chat: 128_000 };

function ffmpeg(...args: string[]): void {
  const { status } = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
  if (status !== 0) throw new Error('ffmpeg no ha terminado');
}

/** Joins what was heard in every shot with the music, and says how loud each one is. */
export async function joinSound(dist: string, dir: string): Promise<string> {
  const size = { width: 640, height: 360 };
  const said = (name: ShotName): Said => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')) as Said;
  const orders = scoreOf(said);
  const server = new ScenarioServer(dist),
    url = await server.listen();
  const opened = await openBrowser({ browser: 'chrome', size }, join(dir, 'perfil'));
  try {
    const page = await opened.tabs.newPage();
    const session = new Session(
      page.browser(),
      page,
      server,
      { scenario: 'boca', net: null, steps: [], browser: 'chrome', size },
      '',
    );
    await session.open(url, SCENARIOS.boca, false);
    const mix = async (gain: number): Promise<Float32Array[]> =>
      channelsOf(await page.evaluate(renderLoud, ...mixOf(orders, gain)));
    let gain = 1,
      heard = await mix(gain);
    // The limiter takes some of what it is given, so once is not enough.
    for (let i = 0; i < 2; i++) {
      gain *= 10 ** ((LOUD - loudness(heard)) / 20);
      heard = await mix(gain);
    }
    writeFileSync(join(dir, 'sonido.wav'), wav(heard));
    const show = (x: number): string => x.toFixed(1).padStart(6);
    const lines = NAMES.map((name) => {
      const at = startOf(name) * RATE,
        some = heard.map((one) => one.subarray(at, at + secondsOf(shotOf(name)) * RATE));
      return `  ${name.padEnd(10)}${show(loudness(some))} LUFS, máximo ${show(loudest(some))}`;
    });
    return [
      `sonido: ${show(loudness(heard))} LUFS, pico ${show(truePeak(heard))} dB, subido ${show(20 * Math.log10(gain))} dB`,
      ...lines,
    ].join('\n');
  } finally {
    await opened.close();
    server.close();
  }
}

/** The long one, and a light one for a chat. Both open anywhere. */
export function joinPictures(dir: string): string {
  const list = join(dir, 'planos.txt');
  const missing = NAMES.filter((name) => !existsSync(join(dir, `${name}.mkv`)));
  if (missing.length > 0) throw new Error(`faltan planos: ${missing.join(', ')}`);
  writeFileSync(list, NAMES.map((name) => `file '${name}.mkv'\n`).join(''));
  const input = ['-f', 'concat', '-i', list, '-i', join(dir, 'sonido.wav')];
  const h264 = [
    '-threads',
    '4',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-t',
    String(LONG),
  ];
  const aac = (rate: number): string[] => ['-c:a', 'aac', '-b:a', String(rate)];
  const long = join(dir, 'trailer-1080p.mp4'),
    chat = join(dir, 'trailer-chat-720p.mp4');
  ffmpeg(...input, ...h264, '-preset', 'medium', '-crf', '18', ...aac(AUDIO.long), long);
  const rate = Math.floor((LIMIT * 8 * 0.98) / LONG - AUDIO.chat);
  const light = ['-r', '30', '-vf', 'scale=1280:720:flags=area', ...h264, '-preset', 'slow', '-b:v', String(rate)];
  const log = ['-passlogfile', join(dir, 'chat')];
  ffmpeg(...input, ...light, '-pass', '1', ...log, '-an', '-f', 'null', '-');
  ffmpeg(...input, ...light, '-pass', '2', ...log, ...aac(AUDIO.chat), chat);
  const size = (file: string): string => `${file} (${(statSync(file).size / 1e6).toFixed(1)} MB)`;
  if (statSync(chat).size > LIMIT) throw new Error(`no cabe en un chat: ${size(chat)}`);
  return `${size(long)}\n${size(chat)}`;
}
