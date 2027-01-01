import type { RecordedSet } from '../../packages/client/src/sound/library.ts';
import { fromDb, type Manifest, type Part, type Sound } from '../../packages/client/src/sound/sounds.ts';
import { JOIN } from '../../packages/client/src/sound/tape.ts';
import { RATE, wav } from './measure.ts';

// Sounds that are easy to tell apart in what is mixed: each one is a tone.
export const tone = (hz: number, seconds: number, db: number): Float32Array =>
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
export const LOW = loopOf(200, 2),
  HIGH = loopOf(1000, 1);

export const SOUND: Sound = {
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
export const manifest: Manifest = {
  files: { start: 'menu', low: 'day', high: 'night' },
  sounds: {
    hit: { ...SOUND, priority: 4 },
    // The second take is another note.
    shoot: { ...SOUND, takes: [[0.5, 0.5]], priority: 4 },
    tickWarn: { ...SOUND, takes: [[1.5, 0.5]], group: 'warnings', priority: 5 },
    boom: { ...SOUND, takes: [[1, 0.5]], ducks: 'hard', priority: 5 },
  },
  loops: {
    low: { group: 'music', gain: 0, scenes: ['day', 'night'], seconds: 1, beat: 0, parts: both(LOW.parts) },
    high: { group: 'music', gain: 0, scenes: ['night'], seconds: 1, beat: 0.5, parts: both(HIGH.parts) },
  },
};
const urls: Record<string, string> = {};
for (const [name, url] of [
  ['start', address(file(tone(440, 0.5, -20), tone(2500, 0.5, -20), tone(90, 0.5, -3), tone(2500, 0.5, -20)))],
  ['low', address(LOW.bytes)],
  ['high', address(HIGH.bytes)],
])
  for (const format of ['webm', 'm4a']) urls[`${name}.${format}`] = url;
export const TONES: RecordedSet = { manifest, urls };
