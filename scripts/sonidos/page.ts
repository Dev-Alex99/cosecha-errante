import type { Player } from '../../packages/client/src/sound/player.ts';
import type { Library, RecordedSet } from '../../packages/client/src/sound/library.ts';
import type { Mixer } from '../../packages/client/src/sound/mixer.ts';
import type { AirName } from '../../packages/client/src/sound/airs.ts';
import type { Loop, Part, Scene, Sound, SoundName } from '../../packages/client/src/sound/sounds.ts';
import type { Voice } from '../../packages/client/src/sound/voices.ts';

// What runs inside the page. Each function travels as source text: it cannot use anything from outside its own body.

/** What main.ts leaves at hand for the tools. */
export interface SoundHook {
  library: Library;
  player: Player;
  Library: typeof Library;
  Mixer: typeof Mixer;
}

/** Something the mixer is told, and when, in seconds. */
export type Order = { at: number } & (
  | { what: 'voice'; voice: Voice }
  | { what: 'stop'; id: number }
  | { what: 'scene'; scene: Scene }
  | { what: 'air'; air: AirName | null }
);

export interface Loaded {
  sounds: Partial<Record<SoundName, Sound>>;
  loops: Record<string, Loop>;
  /** Every file of sounds that arrived, and what it takes in memory. */
  files: Record<string, number>;
  /** Every loop that arrived: its parts in the format of this browser, and what it takes while it waits. */
  reels: Record<string, { parts: Part[]; bytes: number }>;
}

export interface Wave {
  /** Float32, in base64, one channel after another. */
  data: string;
  channels: number;
  /** What the browser took to mix it, in ms. */
  took: number;
}

declare global {
  interface Window {
    __library?: Library;
  }
}

/** Loads the sounds of the game, or those of another set. */
export async function openLibrary(set: RecordedSet | null): Promise<Loaded> {
  const { sound } = window.__ce!;
  if (set) {
    window.__library = new sound.Library(set);
    await window.__library.load();
  } else {
    window.__library = sound.library;
    await sound.library.load();
  }
  const { sounds, loops, buffers, reels } = window.__library;
  return {
    sounds: { ...sounds },
    loops: { ...loops },
    files: Object.fromEntries([...buffers].map(([file, { bytes }]) => [file, bytes])),
    reels: Object.fromEntries(
      [...reels].map(([file, { parts }]) => [
        file,
        // Copies: Firefox gives back null for an object that is already in `loops`.
        {
          parts: parts.map(([bytes, lead]): Part => [bytes, lead]),
          bytes: parts.reduce((sum, [bytes]) => sum + bytes, 0),
        },
      ]),
    ),
  };
}

/** Mixes the orders with the mixer of the game, as fast as it can. Without `limited`, before the limiter. */
export async function renderMix(
  orders: Order[],
  seconds: number,
  { limited, loops }: { limited: boolean; loops: boolean },
): Promise<Wave> {
  const { sound, view } = window.__ce!;
  const airs = [...(view.countries?.airs?.() ?? [])];
  const { library } = sound;
  const { buffers, reels } = window.__library ?? library;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 48_000), 48_000);
  const mixer = new window.__ce!.sound.Mixer(ctx, buffers, { limited, whole: seconds });
  if (loops) for (const reel of reels.values()) mixer.addLoop(reel, 0);
  for (const order of orders) {
    if (order.what === 'voice') mixer.start(order.voice, order.at);
    else if (order.what === 'stop') mixer.stop(order.id, order.at);
    else if (order.what === 'scene') mixer.setScene(order.scene, order.at);
    // Those of the biomes that this page has walked through.
    else mixer.surround(airs.find((air) => air.name === order.air) ?? null, order.at);
  }
  await mixer.ready();
  const start = performance.now();
  const buffer = await ctx.startRendering();
  const took = performance.now() - start;
  const parts = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const data = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(new Blob(parts));
  });
  return { data, channels: parts.length, took };
}

/** The wave of one part of a loop, as the browser decodes it, or of a file: its takes, and silence between them. */
export async function readFile(file: string, part: number): Promise<Wave> {
  const { buffers, reels, sounds } = window.__library!;
  let parts: Float32Array<ArrayBuffer>[] = [];
  const pressed = buffers.get(file);
  if (pressed) {
    const takes = Object.values(sounds).flatMap(({ pack, takes: some }) => (pack === file ? some : []));
    const wave = new Float32Array(Math.ceil(Math.max(...takes.map(([from, long]) => from + long)) * 48_000) + 1);
    for (const [from, long] of takes) {
      const { buffer, offset } = pressed.cut(from, long)!;
      const start = Math.round(offset * 48_000),
        length = Math.round(long * 48_000);
      wave.set(buffer.getChannelData(0).subarray(start, start + length), Math.round(from * 48_000));
    }
    parts = [wave];
  } else {
    const buffer = await reels.get(file)!.decode(part);
    parts = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  }
  const data = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(new Blob(parts));
  });
  return { data, channels: parts.length, took: 0 };
}
