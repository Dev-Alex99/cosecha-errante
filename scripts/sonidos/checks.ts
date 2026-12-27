import type { SoundName } from '../../packages/client/src/sound/sounds.ts';
import { MAX_VOICES, type Voice } from '../../packages/client/src/sound/voices.ts';
import { limitOf, within, type Limit } from '../medir/budgets.ts';
import { only, type Request, type SoundLab } from './lab.ts';
import { RATE, joinOf, loudest, loudness, standsOut, truePeak } from './measure.ts';
import type { Order } from './page.ts';

const same = (max: number): Limit => ({ max, ci: max });

/** What a mix may be like at most. In dB, except where it says otherwise. */
export const LIMITS = {
  /** The limiter is at -1.5. Between samples a wave can go a little higher, and over 0 it breaks. */
  peak: same(-1),
  /** A sound that starts later than this, in seconds, seems to answer late. */
  silence: same(0.03),
  /** Of the wave where a loop joins, in times what it usually moves. */
  join: same(1.5),
  /**
   * Of a processor core, with every voice sounding. The one of CI is slower and also draws the game: there it only says
   * that it is no disaster, as in `medir`.
   */
  load: { max: 0.05, ci: 0.25 },
  /** In MB, once decoded: all of it is in memory at once. */
  memory: same(90),
} as const satisfies Record<string, Limit>;

/** Thirds of an octave in which a warning has to be over the rest, at least. */
const BANDS = 2;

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
  const warning = await part((voice) => voice.id === id, false),
    rest = await part((voice) => voice.id !== id, true);
  return { bands: standsOut(warning, rest), over: loudest(warning) - loudest(rest) };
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

const one = (value: number): string => value.toFixed(1);

/** Measures every sound there is and the mix of all of them. */
export async function checkSounds(lab: SoundLab): Promise<Check[]> {
  const checks: Check[] = [];
  const say = (ok: boolean, text: string): void => void checks.push({ ok, text });
  const { sounds, loops, files } = lab.loaded;
  const waves = new Map<string, Float32Array[]>();
  for (const { file } of files) waves.set(file, await lab.file(file));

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
    const silence = Math.max(
      ...all.map(([c]) => {
        const top = c.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
        return c.findIndex((x) => Math.abs(x) > top * 0.05) / RATE;
      }),
    );
    say(
      within(silence, limitOf(LIMITS.silence)) &&
        levels.every(Number.isFinite) &&
        takes.every(([from, s]) => (from + s) * RATE <= wave[0].length + 1),
      `${name.padEnd(14)} ${String(takes.length).padStart(2)} tomas de ${takes[0][1].toFixed(2)} s · ` +
        `${one(Math.min(...levels))} a ${one(Math.max(...levels))} LUFS · empieza a los ${Math.round(silence * 1000)} ms`,
    );
  }
  for (const [file, { from, to, gain }] of Object.entries(loops)) {
    const wave = waves.get(file);
    if (!wave) {
      say(false, `${file}: no ha llegado`);
      continue;
    }
    const join = joinOf(wave, from, to);
    say(
      within(join, limitOf(LIMITS.join)),
      `${file.padEnd(14)} bucle de ${one(to - from)} s · ${one(loudness(wave) + gain)} LUFS · salto al repetir: ${one(join)}`,
    );
  }

  const SECONDS = 10;
  const loud = crowd(lab, SECONDS);
  const { channels, load: first } = await lab.mix(loud, SECONDS, { loops: true });
  // The best of three: what else the machine was doing does not count.
  let load = first;
  for (let i = 0; i < 2; i++) load = Math.min(load, (await lab.mix(loud, SECONDS, { loops: true })).load);
  const peak = truePeak(channels);
  say(
    within(peak, limitOf(LIMITS.peak)),
    `${MAX_VOICES} voces a la vez: pico de ${one(peak)} dB, como mucho ${limitOf(LIMITS.peak)}`,
  );
  say(within(load, limitOf(LIMITS.load)), `${MAX_VOICES} voces a la vez: ${one(load * 100)}% de un núcleo`);
  const memory = files.reduce((sum, { bytes }) => sum + bytes, 0) / 1e6;
  say(within(memory, limitOf(LIMITS.memory)), `${one(memory)} de ${limitOf(LIMITS.memory)} MB en memoria`);

  for (const name of ['tickWarn', 'waspWarn', 'cornWarn', 'chiliWarn', 'pumpkinWarn'] as const) {
    if (!sounds[name]) continue;
    const { bands, over } = await warningOver(lab, name, FIGHT, 0.9);
    say(
      bands >= BANDS,
      `${name} contra ti, en plena pelea: se distingue en ${bands} tercios de octava, ${one(over)} dB sobre todo lo demás junto`,
    );
  }
  return checks;
}
