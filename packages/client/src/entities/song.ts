import type { ClipName } from '../art/atlas.ts';
import type { Light } from '../render/lights.ts';
import type { DeedCard } from './card.ts';

const NOTES: readonly ClipName[] = ['song.quaver', 'song.pair'];
/** Of the notes that go up with each verse: pixels to a side, and seconds that they stay. */
const RISING = [
  { aside: -9, life: 1.5 },
  { aside: 4, life: 1.9 },
  { aside: 12, life: 1.3 },
];

/** Each verse. The rest of what is seen lasts as long as the song: see render/songs.ts. */
export const SING: DeedCard = {
  gesture: null,
  show(fx, x, y) {
    RISING.forEach(({ aside, life }, i) =>
      fx.add(NOTES[i % NOTES.length], x + aside, y - 16 - i * 3, { vx: aside * 0.5, vy: -17, life, from: 1, to: 1 }),
    );
  },
  clip: null,
  sound: 'song',
};

/** What lies on the floor around whoever sings, as far as they are heard. */
export const ROUND = {
  notes: NOTES,
  /** How many, and seconds that they take to go around. */
  count: 14,
  turn: 46,
  /** Up and down, in pixels, and how many of them at the same time. */
  sway: { reach: 1.5, every: 2.2 },
  /** The most that they are seen: under everything else, and softer than any warning. */
  alpha: 0.62,
  /** Seconds that they take to come out and to go away. */
  fades: 0.45,
  light: { radius: 66, color: 0xb8ecd8, night: 0.22, halo: 0.1, up: 0 } satisfies Light,
} as const;
