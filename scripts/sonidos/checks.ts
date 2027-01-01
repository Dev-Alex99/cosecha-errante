import { AIR_BYTES } from '../../packages/client/src/sound/airs.ts';
import type { Loop, Occasion, SoundName } from '../../packages/client/src/sound/sounds.ts';
import { JOIN } from '../../packages/client/src/sound/tape.ts';
import { MAX_VOICES, type Voice } from '../../packages/client/src/sound/voices.ts';
import { limitOf, within, type Limit } from '../medir/budgets.ts';
import { only, type Request, type SoundLab } from './lab.ts';
import { RATE, loudest, loudness, mismatch, standsOut, truePeak } from './measure.ts';
import type { Order } from './page.ts';

const same = (max: number): Limit => ({ max, ci: max });

/** What a mix may be like at most. In dB, except where it says otherwise. */
export const LIMITS = {
  /** The limiter is at -1.5. Between samples a wave can go a little higher, and over 0 it breaks. */
  peak: same(-1),
  /** A sound that starts later than this, in seconds, seems to answer late. */
  silence: same(0.03),
  /** Between the end of a part of a loop and what comes with the next one, which are the same moment. */
  join: same(-3),
  /**
   * Of a processor core, with every voice sounding. The one of CI is slower and also draws the game: there it only says
   * that it is no disaster, as in `medir`.
   */
  load: { max: 0.05, ci: 0.25 },
  /** In MB, at the worst moment: the day turns into night with every loop playing and the longest sounds at once. */
  memory: same(60),
} as const satisfies Record<string, Limit>;

/** Thirds of an octave in which a warning has to be over the rest, at least. */
export const BANDS = 2;

export interface Check {
  ok: boolean;
  text: string;
}

/** What wakes up around whoever listens in a bad moment: everything but warnings against them. In seconds and units. */
export const FIGHT: readonly Request[] = Array.from({ length: 40 }, (_, i): Request[] => {
  const at = i * 0.05,
    side = i % 2 ? 1 : -1;
  const near = { dx: side * 90, dy: 40 },
    far = { dx: -side * 190, dy: 90 };
  return [
    [at, 'hit', near],
    ...(i % 4 === 0 ? ([[at, 'shoot']] satisfies Request[]) : []),
    ...(i % 5 === 0 ? ([[at, 'kill', near]] satisfies Request[]) : []),
    ...(i % 6 === 0 ? ([[at, 'burst', near]] satisfies Request[]) : []),
    ...(i % 7 === 0 ? ([[at, 'waspSpit', far]] satisfies Request[]) : []),
    ...(i % 9 === 0 ? ([[at, 'tickWarn', { ...far, maker: 100 + i }]] satisfies Request[]) : []),
    ...(i === 14 ? ([[at, 'boom', { dx: 150 }]] satisfies Request[]) : []),
    ...(i === 20 ? ([[at, 'flame', { dx: -100 }]] satisfies Request[]) : []),
    ...(i === 26 ? ([[at, 'slam', { dx: -170 }]] satisfies Request[]) : []),
  ];
}).flat();

/** How far from whoever listens the enemy is when the blow is for them. */
const WARNS_FROM = 90;

/** In how many thirds of an octave a warning against whoever listens is over all that sounds at once. */
export async function warningOver(lab: SoundLab, name: SoundName, crowd: readonly Request[], at: number) {
  const orders = lab.orders([...crowd, [at, name, { dx: WARNS_FROM, aimed: true, maker: 1 }]]);
  const music: Order = { at: 0, what: 'scene', scene: 'night' };
  const aimed = orders.find((order) => order.what === 'voice' && order.voice.aimed);
  if (aimed?.what !== 'voice') throw new Error(`${name}: no suena`);
  const { id, seconds, rate } = aimed.voice;
  // Before the limiter, or each half would be pressed on its own.
  const part = async (keep: (voice: Voice) => boolean, loops: boolean) => {
    const { channels } = await lab.mix(
      [music, ...only(orders, ({ voice }) => keep(voice))],
      at + seconds / rate + 0.1,
      { limited: false, loops },
    );
    return channels.map((c) => c.subarray(Math.round(at * RATE), Math.round((at + seconds / rate) * RATE)));
  };
  const [warning, rest] = await Promise.all([
    part((voice) => voice.id === id, false),
    part((voice) => voice.id !== id, true),
  ]);
  return { bands: standsOut(warning, rest), over: loudest(warning) - loudest(rest) };
}

/** How many parts of a loop are decoded at once: the one that is heard and the next (`Tape`). */
const HELD = 2;

/** One after another. A loop has millions of samples: they never go through a list of numbers, which took seconds. */
function joined(waves: readonly Float32Array[]): Float32Array {
  const all = new Float32Array(waves.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const wave of waves) {
    all.set(wave, at);
    at += wave.length;
  }
  return all;
}

/** A loop from start to end, how well its parts meet, and what it takes in memory while it plays. */
export async function readLoop(lab: SoundLab, file: string, loop: Loop) {
  const { parts, bytes } = lab.loaded.reels[file];
  const step = loop.seconds / parts.length;
  const waves = await Promise.all(parts.map((_, i) => lab.file(file, i)));
  /** From the place of the part on, in seconds. */
  const cut = (i: number, from: number, to: number): Float32Array[] => {
    const [, lead] = parts[i];
    return waves[i].map((c) => c.subarray(Math.round((lead + from) * RATE), Math.round((lead + to) * RATE)));
  };
  const joins = parts.map((_, i) => mismatch(cut((i + 1) % parts.length, -JOIN, 0), cut(i, step - JOIN, step)));
  const held = Math.max(...waves.map((wave) => wave.reduce((sum, { byteLength }) => sum + byteLength, 0)));
  return {
    wave: waves[0].map((_, c) => joined(waves.map((__, i) => cut(i, 0, step)[c]))),
    join: Math.max(...joins),
    bytes: bytes + held * Math.min(HELD, parts.length),
  };
}

/** What the voices take while they are heard, at most: as many as fit, the longest ones, each as often as it can. */
export function unpacked({ sounds }: Pick<SoundLab['loaded'], 'sounds'>): number {
  const longest = Object.values(sounds)
    .flatMap(({ takes, voices }) =>
      Array.from({ length: Math.min(voices, MAX_VOICES) }, () => Math.max(...takes.map(([, seconds]) => seconds))),
    )
    .toSorted((a, b) => b - a)
    .slice(0, MAX_VOICES);
  return longest.reduce((sum, seconds) => sum + seconds, 0) * RATE * Float32Array.BYTES_PER_ELEMENT;
}

/** As many voices as fit, all of them long. */
export function crowd(lab: SoundLab, seconds: number): Order[] {
  const [name, sound] = Object.entries(lab.loaded.sounds).toSorted(
    ([, a], [, b]) => b.takes[0][1] - a.takes[0][1],
  )[0] as [SoundName, NonNullable<(typeof lab.loaded.sounds)[SoundName]>];
  const [from, long] = sound.takes[0];
  const orders: Order[] = [{ at: 0, what: 'scene', scene: 'night' }];
  for (let i = 0; i < MAX_VOICES; i++)
    for (let at = i * 0.01; at < seconds; at += long)
      orders.push({
        at,
        what: 'voice',
        voice: {
          id: orders.length,
          pack: sound.pack,
          from,
          seconds: long,
          rate: 1 + i / 1000,
          gain: 1,
          pan: i / 24 - 0.5,
          group: 'effects',
          ducks: 'soft',
          aimed: false,
        },
      });
  if (orders.length === 1) throw new Error(`${name}: no suena`);
  return orders;
}

/** Seconds until something is heard. Never, in a take that says a place of its file where there is nothing. */
export function startsAt(wave: Float32Array): number {
  const top = wave.reduce((max, x) => Math.max(max, Math.abs(x)), 0),
    first = wave.findIndex((x) => Math.abs(x) > top * 0.05);
  return first < 0 ? Infinity : first / RATE;
}

const one = (value: number): string => value.toFixed(1);

/** The file of what is heard in it. */
const SCENE: Occasion = 'entrance';

/** Measures every sound there is and the mix of all of them. */
export async function checkSounds(lab: SoundLab): Promise<Check[]> {
  const checks: Check[] = [];
  const say = (ok: boolean, text: string): void => void checks.push({ ok, text });
  const { sounds, loops, files, reels } = lab.loaded;
  const waves = new Map(
    await Promise.all(Object.keys(files).map(async (file) => [file, await lab.file(file)] as const)),
  );
  // The boss of one of the two lands is let go when that of the other comes (see `INSTEAD`, in library.ts), and at
  // nightfall there is nothing left of the scene that opens the game.
  const { ember = 0, hunger = 0, [SCENE]: scene = 0 } = files;
  const kept = Object.values(files).reduce((sum, bytes) => sum + bytes, 0) - Math.min(ember, hunger) - scene,
    heard = unpacked(lab.loaded);
  let playing = 0;

  for (const [name, { pack, takes, gain }] of Object.entries(sounds)) {
    const wave = waves.get(pack);
    if (!wave) {
      say(false, `${name}: su archivo ${pack} no ha llegado`);
      continue;
    }
    const all = takes.map(([from, seconds]) =>
      wave.map((c) => c.subarray(Math.round(from * RATE), Math.round((from + seconds) * RATE))),
    );
    const levels = all.map((take) => loudest(take) + gain);
    const silence = Math.max(...all.map(([c]) => startsAt(c)));
    say(
      within(silence, limitOf(LIMITS.silence)) &&
        levels.every(Number.isFinite) &&
        takes.every(([from, s]) => (from + s) * RATE <= wave[0].length + 1),
      `${name.padEnd(14)} ${String(takes.length).padStart(2)} tomas de ${takes[0][1].toFixed(2)} s · ` +
        `${one(Math.min(...levels))} a ${one(Math.max(...levels))} LUFS · empieza a los ${Math.round(silence * 1000)} ms`,
    );
  }
  // Together: nearly all of it is waiting for the browser to decode them.
  const wound = await Promise.all(
    Object.entries(loops).map(async ([file, loop]) => ({
      file,
      loop,
      read: reels[file] ? await readLoop(lab, file, loop) : null,
    })),
  );
  for (const { file, loop, read } of wound) {
    if (!read) {
      say(false, `${file}: no ha llegado`);
      continue;
    }
    const { wave, join, bytes } = read;
    playing += bytes;
    say(
      within(join, limitOf(LIMITS.join)),
      `${file.padEnd(14)} bucle de ${one(loop.seconds)} s en ${reels[file].parts.length} partes · ` +
        `${one(loudness(wave) + loop.gain)} LUFS · donde se juntan se diferencian en ${one(join)} dB, como mucho ${limitOf(LIMITS.join)}`,
    );
  }

  const SECONDS = 10;
  const loud = crowd(lab, SECONDS);
  const { channels, load: first } = await lab.mix(loud, SECONDS, { loops: true });
  // The best of three, if the first ones are over the limit: what else the machine was doing does not count.
  let load = first;
  for (let i = 0; i < 2 && !within(load, limitOf(LIMITS.load)); i++)
    load = Math.min(load, (await lab.mix(loud, SECONDS, { loops: true })).load);
  const peak = truePeak(channels);
  say(
    within(peak, limitOf(LIMITS.peak)),
    `${MAX_VOICES} voces a la vez: pico de ${one(peak)} dB, como mucho ${limitOf(LIMITS.peak)}`,
  );
  say(within(load, limitOf(LIMITS.load)), `${MAX_VOICES} voces a la vez: ${one(load * 100)}% de un núcleo`);
  // That of the biome where the beast walks and that of the next one: the one left behind is let go.
  const airs = 2 * AIR_BYTES;
  const memory = (kept + playing + heard + airs) / 1e6;
  say(
    within(memory, limitOf(LIMITS.memory)),
    `${one(memory)} de ${limitOf(LIMITS.memory)} MB en memoria al anochecer: ${one(kept / 1e6)} de sonidos guardados, ` +
      `${one(playing / 1e6)} de bucles, ${one(airs / 1e6)} de ambientes y ${one(heard / 1e6)} de lo que puede estar sonando`,
  );

  const warnings = (
    [
      'tickWarn',
      'waspWarn',
      'cornWarn',
      'chiliWarn',
      'pumpkinWarn',
      'queenWarn',
      'queenAim',
      'emberWarn',
      'emberChain',
      'hungerWarn',
    ] as const
  ).filter((n) => sounds[n]);
  // One by one: each is already two mixes at once, and in CI other tests are waiting for the same processor.
  for (const name of warnings) {
    const { bands, over } = await warningOver(lab, name, FIGHT, 0.9);
    say(
      bands >= BANDS,
      `${name} contra ti, en plena pelea: se distingue en ${bands} tercios de octava, ${one(over)} dB sobre todo lo demás junto`,
    );
  }
  return checks;
}
