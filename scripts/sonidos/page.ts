import type { Player } from '../../packages/client/src/sound/player.ts';
import type { Library, RecordedSet } from '../../packages/client/src/sound/library.ts';
import type { Mixer } from '../../packages/client/src/sound/mixer.ts';
import type { Loop, Scene, Sound, SoundName } from '../../packages/client/src/sound/sounds.ts';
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
);

export interface Loaded {
  sounds: Partial<Record<SoundName, Sound>>;
  loops: Record<string, Loop>;
  /** Every file that arrived: how long it is and what it takes once decoded. */
  files: { file: string; seconds: number; bytes: number }[];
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
    await window.__library.load(true);
  } else {
    window.__library = sound.library;
    await sound.library.load(true);
  }
  const { sounds, loops, buffers } = window.__library;
  return {
    sounds: { ...sounds },
    loops: { ...loops },
    files: [...buffers].map(([file, b]) => ({
      file,
      seconds: b.duration,
      bytes: b.length * b.numberOfChannels * 4,
    })),
  };
}

/** Mixes the orders with the mixer of the game, as fast as it can. Without `limited`, before the limiter. */
export async function renderMix(
  orders: Order[],
  seconds: number,
  { limited, loops }: { limited: boolean; loops: boolean },
): Promise<Wave> {
  const { library } = window.__ce!.sound;
  const { buffers, loops: all } = window.__library ?? library;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 48_000), 48_000);
  const mixer = new window.__ce!.sound.Mixer(ctx, buffers, limited);
  if (loops) for (const [file, loop] of Object.entries(all)) if (buffers.has(file)) mixer.addLoop(file, loop, 0);
  for (const order of orders) {
    if (order.what === 'voice') mixer.start(order.voice, order.at);
    else if (order.what === 'stop') mixer.stop(order.id, order.at);
    else mixer.setScene(order.scene, order.at);
  }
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

/** The wave of a file, as the browser decodes it. */
export async function readFile(file: string): Promise<Wave> {
  const buffer = window.__library!.buffers.get(file)!;
  const parts = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const data = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.readAsDataURL(new Blob(parts));
  });
  return { data, channels: parts.length, took: 0 };
}
