import type { Heard } from '../../packages/client/src/sound/player.ts';
import type { Order, Wave } from '../sonidos/page.ts';
import { BEATS, LONG, NAMES, SCORE, secondsOf, shotOf, startOf, type ShotName } from './shots.ts';

/** Everything that happened with the sounds while a shot was played, in seconds from when it starts to be seen. */
export type Said = (Heard & { at: number })[];
/** How long what was sounding goes on after the cut, in seconds. */
export const TAIL = 0.5;
/** No shot makes this many. */
const SHOT_IDS = 10_000;

/**
 * The sounds of a shot, in the time of the whole video. Only what starts while it is seen: what came from before would be
 * heard without its beginning. Those of the interface are left out, as it is, and so is the music that it had.
 */
export function ordersOf(said: Said, { start, long, index }: { start: number; long: number; index: number }): Order[] {
  const heard = new Set<number>(),
    out: Order[] = [],
    idOf = (id: number): number => index * SHOT_IDS + id;
  for (const one of said) {
    const { at } = one;
    if (one.what === 'voice') {
      const { voice } = one;
      if (at < 0 || at >= long || voice.group === 'interface') continue;
      heard.add(voice.id);
      out.push({ what: 'voice', at: start + at, voice: { ...voice, id: idOf(voice.id) } });
      if (at + voice.seconds / voice.rate > long + TAIL)
        out.push({ what: 'stop', at: start + long + TAIL, id: idOf(voice.id) });
    } else if (one.what === 'stop' && at < long + TAIL && heard.has(one.id))
      out.push({ what: 'stop', at: start + at, id: idOf(one.id) });
  }
  return out;
}

/** The heart of the beast, as it was heard under the first hill. */
function heartOf(said: Said): Order[] {
  const heard = said.find((one) => one.what === 'voice' && one.name === 'hillBeats');
  if (heard?.what !== 'voice') throw new Error('en el plano «ojo» no se oye el corazón');
  return BEATS.map((at, i) => ({ what: 'voice', at, voice: { ...heard.voice, id: NAMES.length * SHOT_IDS + i } }));
}

/** All that the mixer is told, in order. */
export function scoreOf(said: (name: ShotName) => Said): Order[] {
  const shots = NAMES.flatMap((name, index) =>
    ordersOf(said(name), { start: startOf(name), long: secondsOf(shotOf(name)), index }),
  );
  const music = SCORE.map(({ at, scene }): Order => ({ what: 'scene', at, scene }));
  return [...music, ...shots, ...heartOf(said('ojo'))].toSorted((a, b) => a.at - b.at);
}

/** How loud a video has to be to be heard as loud as any other, in LUFS. */
export const LOUD = -16;
/** In seconds: the end does not stop all at once. */
const FADES = 1.5;

/** As `renderMix`, but louder. It goes to the page as source text. */
export async function renderLoud(orders: Order[], [long, gain, fades]: [number, number, number]): Promise<Wave> {
  const { library, Mixer } = window.__ce!.sound;
  const ctx = new OfflineAudioContext(2, Math.ceil(long * 48_000), 48_000);
  const mixer = new Mixer(ctx, library.buffers, { whole: long });
  for (const volume of ['music', 'effects'] as const) mixer.setVolume(volume, Math.sqrt(gain));
  for (const reel of library.reels.values()) {
    const { loop } = reel,
      // See `SCORE`: after a journey there is music in the game, but not here.
      scenes = loop.scenes.filter((scene) => loop.group !== 'music' || scene !== 'won');
    mixer.addLoop({ ...reel, loop: { ...loop, scenes } }, 0);
  }
  for (const order of orders) {
    if (order.what === 'voice') mixer.start(order.voice, order.at);
    else if (order.what === 'stop') mixer.stop(order.id, order.at);
    else if (order.what === 'scene') mixer.setScene(order.scene, order.at);
  }
  await mixer.ready();
  const buffer = await ctx.startRendering();
  const parts = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  for (const part of parts) {
    const from = part.length - fades * 48_000;
    for (let i = Math.max(0, Math.ceil(from)); i < part.length; i++) part[i] *= 1 - (i - from) / (fades * 48_000);
  }
  const data = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(new Blob(parts));
  });
  return { data, channels: parts.length, took: 0 };
}
export const mixOf = (orders: Order[], gain: number): Parameters<typeof renderLoud> => [orders, [LONG, gain, FADES]];
