import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RecordedSet } from '../packages/client/src/sound/library.ts';
import { fromDb, type Manifest, type Part, type Sound } from '../packages/client/src/sound/sounds.ts';
import { RECIPES } from '../packages/client/src/sound/synth.ts';
import { JOIN } from '../packages/client/src/sound/tape.ts';
import { MAX_VOICES } from '../packages/client/src/sound/voices.ts';
import { FIGHT, LIMITS, checkSounds, crowd, readLoop, warningOver } from './sonidos/checks.ts';
import { SoundLab, only, type Request } from './sonidos/lab.ts';
import { problemsOf, listSet, readManifest } from './sonidos/manifest.ts';
import { RATE, loudest, mismatch, toDb, truePeak, wav } from './sonidos/measure.ts';
import type { Order } from './sonidos/page.ts';
import { rows, table } from './sonidos/table.ts';
import { unwatched } from './ver/browser.ts';
import { browserFor, sharedClient } from './ver/shared.ts';

/** `NAVEGADOR=firefox pnpm test scripts/sound.test.ts`: the same in Firefox. `verify` only uses Chrome. */
const BROWSER = process.env.NAVEGADOR === 'firefox' ? 'firefox' : 'chrome';

// Sounds that are easy to tell apart in what is mixed: each one is a tone.
const tone = (hz: number, seconds: number, db: number): Float32Array =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => fromDb(db) * Math.sin((2 * Math.PI * hz * i) / RATE));
const file = (...waves: Float32Array[]): Buffer => wav([Float32Array.from(waves.flatMap((w) => [...w]))]);
const address = (bytes: Buffer): string => `data:audio/wav;base64,${bytes.toString('base64')}`;

/** What comes in each part of a loop before its place, in seconds. */
const LEAD = 0.1;
/** A tone that repeats every second, in that many parts. Outside what has to be heard, silence: it would be a gap. */
function loopOf(hz: number, parts: number): { bytes: Buffer; parts: Part[] } {
  const step = 1 / parts;
  const files = Array.from({ length: parts }, (_, i) => {
    // Whole waves fit in a second, so it can start one later.
    const start = Math.round((1 + i * step - LEAD) * RATE);
    const wave = tone(hz, 3, -30).slice(start, start + Math.round((LEAD + step + 0.1) * RATE));
    return file(wave.fill(0, 0, Math.round((LEAD - JOIN) * RATE)).fill(0, Math.round((LEAD + step) * RATE)));
  });
  return { bytes: Buffer.concat(files), parts: files.map(({ length }) => [length, LEAD]) };
}
const LOW = loopOf(200, 2),
  HIGH = loopOf(1000, 1);

const SOUND: Sound = {
  pack: 'start',
  takes: [[0, 0.5]],
  group: 'effects',
  gain: 0,
  priority: 3,
  voices: 99,
  pitch: 0,
  gap: 0,
  distance: null,
  ducks: null,
};
const both = <T>(it: T): Record<'webm' | 'm4a', T> => ({ webm: it, m4a: it });
const manifest: Manifest = {
  files: ['start', 'low', 'high'],
  sounds: {
    hit: { ...SOUND, priority: 4 },
    // The second take is another note.
    shoot: { ...SOUND, takes: [[0.5, 0.5]], priority: 4 },
    tickWarn: { ...SOUND, takes: [[0.5, 0.5]], group: 'warnings', priority: 5 },
    boom: { ...SOUND, takes: [[1, 0.5]], ducks: 'hard', priority: 5 },
  },
  loops: {
    low: { group: 'music', gain: 0, scenes: ['day', 'night'], seconds: 1, beat: 0, parts: both(LOW.parts) },
    high: { group: 'music', gain: 0, scenes: ['night'], seconds: 1, beat: 0.5, parts: both(HIGH.parts) },
  },
};
const urls: Record<string, string> = {};
for (const [name, url] of [
  ['start', address(file(tone(440, 0.5, -20), tone(2500, 0.5, -20), tone(90, 0.5, -3)))],
  ['low', address(LOW.bytes)],
  ['high', address(HIGH.bytes)],
])
  for (const format of ['webm', 'm4a']) urls[`${name}.${format}`] = url;
const TONES: RecordedSet = { manifest, urls };

/** How loud one tone is in a part of the wave, in dB. */
function levelOf(wave: Float32Array, hz: number, from: number, to: number): number {
  let sin = 0,
    cos = 0;
  const [start, end] = [Math.round(from * RATE), Math.round(to * RATE)];
  for (let i = start; i < end; i++) {
    sin += wave[i] * Math.sin((2 * Math.PI * hz * i) / RATE);
    cos += wave[i] * Math.cos((2 * Math.PI * hz * i) / RATE);
  }
  return toDb((2 * Math.hypot(sin, cos)) / (end - start));
}

const lab = new SoundLab();

/** What is heard of those requests, on the left. */
async function hear(requests: Request[], seconds: number, how = {}, ...more: Order[]): Promise<Float32Array> {
  const { channels } = await lab.mix([...more, ...lab.orders(requests)], seconds, how);
  return channels[0];
}

describe('the sound in a real browser', { timeout: 60_000 }, () => {
  beforeAll(async () => lab.enter(await browserFor(BROWSER), await sharedClient(), TONES), 60_000);
  afterAll(() => lab.close());

  it('gives back each sound as it is, and nothing before or after', async () => {
    const wave = await hear([[0.2, 'hit']], 1);
    expect(levelOf(wave, 440, 0.25, 0.65)).toBeCloseTo(-20 - 3, 0);
    expect(loudest([wave.subarray(0, 0.19 * RATE)])).toBeLessThan(-100);
    expect(loudest([wave.subarray(0.72 * RATE)])).toBeLessThan(-90);
  });

  it('nothing goes over the ceiling, however much sounds at once', async () => {
    const all: Request[] = Array.from({ length: MAX_VOICES }, () => [0, 'boom']);
    const { channels } = await lab.mix(lab.orders(all), 1);
    expect(toDb(Math.max(...channels[0].map(Math.abs)))).toBeLessThan(-1.4);
    expect(truePeak(channels)).toBeLessThanOrEqual(LIMITS.peak.max);
    const { channels: free } = await lab.mix(lab.orders(all), 1, { limited: false });
    expect(truePeak(free)).toBeGreaterThan(10);
  });

  it('a strong sound turns the music down at once and gives it back, and the other effects stay', async () => {
    const wave = await hear(
      [
        [0.5, 'hit'],
        [1, 'boom'],
        [1.05, 'hit'],
      ],
      5,
      { limited: false, loops: true },
      { at: 0, what: 'scene', scene: 'day' },
    );
    const music = (from: number): number => levelOf(wave, 200, from, from + 0.1);
    // By 1 s the music is still coming in: what is compared is the same moment without the strong sound.
    const alone = await hear(
      [[0.5, 'hit']],
      5,
      { limited: false, loops: true },
      { at: 0, what: 'scene', scene: 'day' },
    );
    const before = (from: number): number => levelOf(alone, 200, from, from + 0.1);
    expect(music(1.3) - before(1.3)).toBeCloseTo(-7, 0);
    expect(music(2.5) - before(2.5)).toBeCloseTo(0, 0);
    expect(levelOf(wave, 440, 1.2, 1.4) - levelOf(wave, 440, 0.6, 0.8)).toBeCloseTo(0, 0);
  });

  it('a warning against you turns everything else down, and one against another does not', async () => {
    const during = async (aimed: boolean): Promise<[number, number]> => {
      const wave = await hear(
        [
          [0, 'hit'],
          [0.1, 'tickWarn', { maker: 1, aimed }],
        ],
        1,
        { limited: false },
      );
      return [levelOf(wave, 440, 0.2, 0.45), levelOf(wave, 2500, 0.2, 0.45)];
    };
    const [mine, others] = [await during(true), await during(false)];
    expect(mine[0] - others[0]).toBeCloseTo(-8, 0);
    expect(mine[1] - others[1]).toBeCloseTo(10, 0);
  });

  it('a warning is cut when whoever made it dies, and what it turned down comes back', async () => {
    const [start] = lab.orders([[0.1, 'tickWarn', { maker: 1, aimed: true }]]);
    const hit = lab
      .orders([[0.1, 'hit']])
      .map((o) => (o.what === 'voice' ? { ...o, voice: { ...o.voice, id: 99 } } : o));
    const cut: Order[] = start.what === 'voice' ? [{ at: 0.3, what: 'stop', id: start.voice.id }] : [];
    const { channels } = await lab.mix([start, ...hit, ...cut], 1, { limited: false });
    expect(levelOf(channels[0], 2500, 0.35, 0.55)).toBeLessThan(-70);
    expect(levelOf(channels[0], 2500, 0.15, 0.28)).toBeGreaterThan(-25);
    expect(levelOf(channels[0], 440, 0.15, 0.28)).toBeLessThan(levelOf(channels[0], 440, 0.5, 0.58) - 3);
  });

  it('the layers of the music are in step, and each one comes in on the beat', async () => {
    const wave = await hear(
      [],
      9,
      { limited: false, loops: true },
      { at: 0, what: 'scene', scene: 'day' },
      {
        at: 3.2,
        what: 'scene',
        scene: 'night',
      },
    );
    expect(levelOf(wave, 1000, 3.2, 3.45)).toBeLessThan(-90);
    expect(levelOf(wave, 1000, 3.5, 4)).toBeGreaterThan(-60);
    expect(levelOf(wave, 1000, 8, 9)).toBeCloseTo(-30, 0);
    expect(levelOf(wave, 200, 8, 9)).toBeCloseTo(-30, 0);
    // Nothing jumps where they start again: between two samples, only what both tones move.
    let jump = 0;
    for (let i = 8 * RATE; i < 9 * RATE; i++) jump = Math.max(jump, Math.abs(wave[i] - wave[i - 1]));
    expect(jump).toBeLessThan(fromDb(-30) * ((2 * Math.PI * 1200) / RATE) * 1.05);
  });

  it('two strong sounds turn it down once, and it comes back when the last one ends', async () => {
    const boom = (at: number, id: number): Order[] =>
      lab.orders([[at, 'boom']]).map((o) => (o.what === 'voice' ? { ...o, voice: { ...o.voice, id } } : o));
    const day: Order = { at: 0, what: 'scene', scene: 'day' };
    const music = async (...orders: Order[]): Promise<(from: number) => number> => {
      const { channels } = await lab.mix([day, ...orders], 5, { limited: false, loops: true });
      // In this time both tones end where they started, so one does not count as the other.
      return (from) => levelOf(channels[0], 200, from, from + 0.1);
    };
    const alone = await music();
    const both = await music(...boom(2, 1), ...boom(2.3, 2));
    for (const at of [2.15, 2.35, 2.6]) expect(both(at) - alone(at)).toBeCloseTo(-7, 0);
    expect(both(4) - alone(4)).toBeCloseTo(0, 0);
    // Cutting the first leaves the second, which goes on asking for it. Cutting that one too gives the music back.
    const first = await music(...boom(2, 1), ...boom(2.1, 2), { at: 2.2, what: 'stop', id: 1 });
    expect(first(2.4) - alone(2.4)).toBeCloseTo(-7, 0);
    const none = await music(
      ...boom(2, 1),
      ...boom(2.1, 2),
      { at: 2.2, what: 'stop', id: 1 },
      { at: 2.2, what: 'stop', id: 2 },
    );
    expect(none(2.55) - alone(2.55)).toBeGreaterThan(-3);
  });

  it('what is cut fades instead of clicking', async () => {
    const [hit] = lab.orders([[0, 'hit']]);
    const id = hit.what === 'voice' ? hit.voice.id : -1;
    // On a peak of the wave.
    const { channels } = await lab.mix([hit, { at: 0.2 + 1 / 1760, what: 'stop', id }], 0.5, { limited: false });
    let jump = 0;
    for (let i = 0.19 * RATE; i < 0.4 * RATE; i++) jump = Math.max(jump, Math.abs(channels[0][i] - channels[0][i - 1]));
    expect(jump).toBeLessThan(fromDb(-23) * ((2 * Math.PI * 440) / RATE) * 1.1);
    expect(loudest([channels[0].subarray(0.3 * RATE)])).toBeLessThan(-80);
  });

  it('obeys each volume and the mute, and what happens at one side is heard there', async () => {
    const [hit] = lab.orders([[0, 'hit', { dx: 0 }]]);
    if (hit.what !== 'voice') throw new Error('it must be heard');
    const { voice } = hit;
    const levels = async (how: { effects?: number; music?: number; muted?: boolean; pan?: number }) => {
      const both = await lab.page.evaluate(
        async (voice, { effects = 1, music = 1, muted = false, pan = 0 }) => {
          const { buffers, reels } = window.__library!;
          const ctx = new OfflineAudioContext(2, 48_000, 48_000);
          const mixer = new window.__ce!.sound.Mixer(ctx, buffers, { limited: false, whole: 1 });
          mixer.setVolume('effects', effects);
          mixer.setVolume('music', music);
          mixer.mute(muted);
          // The same loop as part of the ambience, which goes with the effects.
          const high = reels.get('high')!;
          mixer.addLoop({ ...high, loop: { ...high.loop, group: 'ambience', beat: 0 } }, 0);
          mixer.addLoop(reels.get('low')!, 0);
          mixer.setScene('night', 0);
          mixer.start({ ...voice, pan }, 0);
          await mixer.ready();
          const wave = await ctx.startRendering();
          return [0, 1].map((c) => [...wave.getChannelData(c)]);
        },
        voice,
        how,
      );
      const [left, right] = both.map((c) => Float32Array.from(c));
      return {
        hit: levelOf(left, 440, 0.2, 0.4),
        right: levelOf(right, 440, 0.2, 0.4),
        music: levelOf(left, 200, 0.2, 0.4),
        ambience: levelOf(left, 1000, 0.2, 0.4),
      };
    };
    const whole = await levels({});
    expect(whole.hit).toBeCloseTo(whole.right, 0);
    const quiet = await levels({ effects: 0.5 });
    expect(quiet.hit - whole.hit).toBeCloseTo(-12, 0);
    expect(quiet.ambience - whole.ambience).toBeCloseTo(-12, 0);
    expect(quiet.music - whole.music).toBeCloseTo(0, 0);
    expect((await levels({ music: 0.5 })).music - whole.music).toBeCloseTo(-12, 0);
    expect((await levels({ muted: true })).hit).toBeLessThan(-70);
    const aside = await levels({ pan: -0.8 });
    expect(aside.hit - aside.right).toBeGreaterThan(10);
  });

  it('counts the beats from the first layer, takes out what the scene does not have, and changes the note', async () => {
    const [hit] = lab.orders([[0, 'hit']]);
    if (hit.what !== 'voice') throw new Error('it must be heard');
    const wave = Float32Array.from(
      await lab.page.evaluate(async (voice) => {
        const { buffers, reels } = window.__library!;
        const ctx = new OfflineAudioContext(1, 12 * 48_000, 48_000);
        const mixer = new window.__ce!.sound.Mixer(ctx, buffers, { limited: false, whole: 12 });
        mixer.addLoop(reels.get('low')!, 0.2);
        mixer.addLoop(reels.get('high')!, 0.3);
        mixer.setScene('night', 0.4);
        mixer.setScene('day', 4);
        mixer.start({ ...voice, rate: 2 }, 11);
        await mixer.ready();
        return [...(await ctx.startRendering()).getChannelData(0)];
      }, hit.voice),
    );
    expect(levelOf(wave, 1000, 0.6, 0.69)).toBeLessThan(-90);
    expect(levelOf(wave, 1000, 0.72, 0.79)).toBeGreaterThan(-70);
    // Danger comes in faster than calm: nearly whole after its second and a half.
    expect(levelOf(wave, 1000, 2.4, 2.6)).toBeGreaterThan(-31.5);
    expect(levelOf(wave, 1000, 5, 5.1)).toBeGreaterThan(-42);
    expect(levelOf(wave, 1000, 10, 10.9)).toBeLessThan(-70);
    // An octave higher, and so half as long.
    expect(levelOf(wave, 880, 11.05, 11.2)).toBeGreaterThan(-25);
    expect(loudest([wave.subarray(11.3 * RATE)])).toBeLessThan(-28);
  });

  it('a layer that arrives late joins the others where they are', async () => {
    const both = async (at: number): Promise<Float32Array> => {
      const wave = await lab.page.evaluate(async (at) => {
        const { Mixer } = window.__ce!.sound;
        const { buffers, reels } = window.__library!;
        const ctx = new OfflineAudioContext(1, 6 * 48_000, 48_000);
        const mixer = new Mixer(ctx, buffers, { limited: false, whole: 6 });
        mixer.setScene('night', 0);
        mixer.addLoop(reels.get('low')!, 0);
        mixer.addLoop(reels.get('high')!, at);
        await mixer.ready();
        return [...(await ctx.startRendering()).getChannelData(0).subarray(5.5 * 48_000)];
      }, at);
      return Float32Array.from(wave);
    };
    const [early, late] = [await both(0), await both(0.37)];
    // In step, one is the other but for how far it has come in.
    let error = 0,
      size = 0;
    for (let i = 0; i < early.length; i++) {
      error += (early[i] - late[i]) ** 2;
      size += early[i] ** 2;
    }
    expect(error / size).toBeLessThan(0.02);
  });

  it('notices where two parts of a loop do not say the same', async () => {
    const wave = tone(200, 1, -10);
    const from = (seconds: number): Float32Array[] => [wave.subarray(Math.round(seconds * RATE)).subarray(0, 960)];
    expect(mismatch(from(0.1), from(0.105))).toBeLessThan(-60);
    expect(mismatch(from(0.1), from(0.1013))).toBeGreaterThan(LIMITS.join.max);
    // One of the two is not there.
    expect(mismatch(from(0.1), [new Float32Array(0)])).toBeCloseTo(0);
    for (const [name, loop] of Object.entries(manifest.loops))
      expect((await readLoop(lab, name, loop)).join).toBeLessThan(-40);
  });

  it('when a voice falls for another, only the one that matters goes on', async () => {
    const many: Request[] = Array.from({ length: MAX_VOICES }, () => [0, 'hit']);
    const orders = lab.orders([...many, [0.1, 'boom']]);
    expect(orders.filter(({ what }) => what === 'stop')).toHaveLength(1);
    // A less important one gets no place.
    const quiet = lab.orders([...many.map(([at]): Request => [at, 'boom']), [0.1, 'hit']]);
    expect(quiet.filter(({ what }) => what === 'voice')).toHaveLength(MAX_VOICES);
  });

  it('measures every sound of the game, and all is within its limits', async () => {
    await lab.use(null);
    const checks = await checkSounds(lab).finally(() => lab.use(TONES));
    expect(checks.filter(({ ok }) => !ok)).toEqual([]);
    expect(checks.length).toBeGreaterThanOrEqual(Object.keys(RECIPES).length + 3);
    // With no more voices than those that fit.
    expect(crowd(lab, 1).filter(({ what }) => what === 'voice').length).toBeGreaterThanOrEqual(MAX_VOICES);
  });

  it('notices a warning that the fight hides', async () => {
    const { bands } = await warningOver(lab, 'tickWarn', [[0, 'hit']], 0.1);
    expect(bands).toBeGreaterThanOrEqual(1);
    const hidden = await warningOver(
      lab,
      'tickWarn',
      Array.from({ length: 20 }, () => [0, 'shoot'] as Request),
      0.1,
    );
    expect(hidden.bands).toBe(0);
    expect(only(lab.orders([...FIGHT]), () => false).every((o) => o.what !== 'voice' || o.voice.gain === 0)).toBe(true);
  });

  it('asks for sound at the first gesture, sleeps with the tab hidden and wakes up with it', async () => {
    const page = await unwatched(await lab.opened.tabs.newPage());
    try {
      await page.evaluateOnNewDocument(() => {
        const Native = AudioContext;
        const made: AudioContext[] = ((window as unknown as { made: AudioContext[] }).made = []);
        window.AudioContext = class extends Native {
          constructor(options?: AudioContextOptions) {
            super(options);
            made.push(this);
          }
        };
      });
      const states = (): Promise<string[]> =>
        page.evaluate(() => (window as unknown as { made: AudioContext[] }).made.map((ctx) => ctx.state));
      await page.goto(lab.url);
      await page.waitForFunction(() => window.__ce && window.__ce.sound.library.buffers.size > 0);
      expect(await states()).toEqual([]);

      await page.click('#openVolume');
      await expect.poll(states).toEqual(['running']);
      expect(await page.$eval('#volume', (d) => (d as HTMLDialogElement).open)).toBe(true);
      await page.focus('#volumes input[name=effects]');
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Escape');
      expect(await page.$eval('#volume', (d) => (d as HTMLDialogElement).open)).toBe(false);

      // Whoever gave the recordings asked for this name to be here.
      await page.click('#openCredits');
      expect(await page.$eval('#credits', (d) => (d as HTMLDialogElement).innerText)).toContain(
        'National Park Service',
      );
      await page.keyboard.press('Escape');
      expect(await page.$eval('#credits', (d) => (d as HTMLDialogElement).open)).toBe(false);

      // In a game, with its key: the arrows are for the slider, not for the farmer.
      const open = (): Promise<boolean> => page.$eval('#volume', (d) => (d as HTMLDialogElement).open);
      await page.keyboard.press('KeyV');
      expect(await open()).toBe(false);
      await page.click('#solo');
      // The game listens to the keys from its first tick on.
      await expect
        .poll(async () => {
          await page.keyboard.press('KeyV');
          return open();
        })
        .toBe(true);
      await page.keyboard.press('KeyV');
      expect(await open()).toBe(false);

      const cover = await lab.opened.tabs.newPage();
      await cover.bringToFront();
      await expect.poll(states).toEqual(['suspended']);
      await page.bringToFront();
      await cover.close();
      await expect.poll(states).toEqual(['running']);

      await page.reload();
      await page.waitForFunction(() => !!window.__ce);
      expect(await page.$eval('#volumes input[name=effects]', (i) => (i as HTMLInputElement).value)).toBe('80');
      expect(await page.evaluate(() => window.__ce!.sound.player.volumeOf('effects'))).toBe(0.8);
    } finally {
      await page.close();
    }
  });
});

describe('what sounds with each thing', () => {
  const made = new Set(Object.keys(RECIPES));
  it('every sound the game has or waits for is asked for by something', () => {
    const { mute, unused } = table(made);
    expect(unused).toEqual([]);
    expect(rows().some(({ who, what, cue }) => who === 'Avispa' && what === 'warn' && cue === 'waspWarn')).toBe(true);
    // What is missing is said: here, the recorded ones. With them there is something for everything.
    expect(mute.map(({ cue }) => cue)).toEqual(expect.arrayContaining(['waspWarn', 'victory']));
    expect(mute.some(({ cue }) => cue === 'silent' || made.has(cue))).toBe(false);
    const everything = new Set([...made, ...mute.map(({ cue }) => cue).filter((cue) => cue !== 'missing')]);
    expect(table(everything).mute).toEqual([]);
  });

  it('nothing that happens lacks its sound', () => {
    expect(table(new Set([...made, ...Object.keys(readManifest()?.sounds ?? {})])).mute).toEqual([]);
  });

  it('the recorded sounds, if there are any, have everything the manifest says', () => {
    const recorded = readManifest();
    expect(recorded ? problemsOf(recorded, listSet()) : []).toEqual([]);
  });

  const sizes: Record<string, number> = { low: LOW.bytes.length, high: HIGH.bytes.length };
  const disk = new Map([
    ...manifest.files.flatMap((name) => ['webm', 'm4a'].map((ext) => [`${name}.${ext}`, sizes[name] ?? 1] as const)),
    ['manifest.json', 1],
    ['licencias.csv', 1],
  ]);
  const without = (name: string): Map<string, number> => new Map([...disk].filter(([file]) => file !== name));
  const loop = manifest.loops.low;
  it.each<[string, Partial<Manifest>, Map<string, number>, RegExp]>([
    ['un archivo sin AAC', {}, without('low.m4a'), /falta low\.m4a/],
    ['un archivo que nadie nombra', {}, new Map([...disk, ['otro.webm', 1]]), /otro\.webm sobra/],
    ['nadie dice de quién son', {}, without('licencias.csv'), /licencias\.csv/],
    ['un sonido que no existe', { sounds: { golpe: SOUND } as Record<string, Sound> }, disk, /golpe: el juego/],
    ['un sonido en otro archivo', { sounds: { hit: { ...SOUND, pack: 'x' } } }, disk, /archivo x/],
    ['un sonido sin tomas', { sounds: { hit: { ...SOUND, takes: [] } } }, disk, /no tiene tomas/],
    ['un bucle sin archivo', { loops: { otro: loop } }, disk, /otro: el archivo/],
    [
      'una parte de un bucle sin nada antes',
      { loops: { low: { ...loop, parts: { ...loop.parts, m4a: LOW.parts.map(([bytes]) => [bytes, 0]) } } } },
      disk,
      /low\.m4a: una parte no trae/,
    ],
    ['un bucle con otro archivo', {}, new Map([...disk, ['low.webm', 7]]), /low\.webm: sus partes/],
    ['un bucle que pierde el pulso', { loops: { low: { ...loop, beat: 0.3 } } }, disk, /pulsos enteros/],
  ])('rejects %s', (_, change, files, problem) => {
    const problems = problemsOf({ ...manifest, ...change }, files);
    expect(problems.join('\n')).toMatch(problem);
    expect(problems).toHaveLength(1);
  });
  it('and nothing in a good one', () => {
    expect(problemsOf(manifest, disk)).toEqual([]);
  });
});
