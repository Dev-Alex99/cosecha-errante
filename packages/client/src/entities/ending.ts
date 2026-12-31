import type { ScreenCard } from './screen.ts';

/** What is heard while the end of a journey is told: see growth/end.ts. They come with it. */
export const END_CARDS = {
  /** The tree that tells a journey comes out of the heart. Whether it got there or not already sounds: `beast.ts`. */
  tree: { sound: 'treeGrows', motion: 'css' },
  /** One of its days opens, or nothing is left of it. */
  dayBlooms: { sound: 'dayBlooms', motion: 'css' },
  dayWithers: { sound: 'dayWithers', motion: 'css' },
  /** The last thing to come out: the flower at the top, or a green shoot where it stopped. */
  crown: { sound: 'treeBlooms', motion: 'css' },
  hope: { sound: 'treeSprouts', motion: 'css' },
} as const satisfies Readonly<Record<string, ScreenCard>>;
