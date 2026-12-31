import { BOONS, Boon, type BoonId, type ShellStats } from '@ce/shared';
import { RAMPS } from '../art/palette.ts';
import { play, type Clip } from '../render/clips.ts';
import type { Fx } from '../render/fx.ts';
import type { Light } from '../render/lights.ts';
import { HEART } from './beast.ts';

// What stays on the shell of what the team has chosen. Nothing of it gets in the way: whoever walks goes in front of it
// or behind it.

const EARTH = Number.parseInt(RAMPS.soil[4].slice(1), 16);
/** The shell gives way where something is built. */
export const breaksGround = (fx: Fx, x: number, y: number): void => {
  fx.jolt(1.5);
  fx.puff(x, y - 4, EARTH, 12, 34, -18);
};

/** How many times that has been chosen, if the shell has as much of what it gives. */
export function timesOf(boon: BoonId, what: keyof ShellStats, have: number): number {
  let sum = 0;
  // They have decimals, and are added one by one there too.
  return BOONS[boon].levels.filter((level) => (sum += level[what] ?? 0) <= have + 1e-9).length;
}

/** Something that is built and stays. */
export interface Work {
  at: { readonly x: number; readonly y: number };
  /** How many times it has been built: each one has its clips. With 0 there is nothing. */
  size: (shell: ShellStats, start: ShellStats) => number;
  /** From the first one on. What is bigger than the last looks like the last. */
  stages: readonly { readonly rises: Clip; readonly stands: Clip }[];
  light?: Light;
}

export const BARN_AT = { x: 212, y: -58 } as const;
export const WELL_AT = { x: 214, y: 78 } as const;
export const HEAP_AT = { x: -214, y: 78 } as const;
export const WORKS = {
  barn: {
    at: BARN_AT,
    size: (shell, start) => Math.ceil((shell.barn - start.barn) / 2),
    stages: [
      { rises: play('works.barnBuilt'), stands: play('works.barn') },
      { rises: play('works.barnWider'), stands: play('works.barnWide') },
      { rises: play('works.barnWidest'), stands: play('works.barnFull') },
    ],
  },
  well: {
    at: WELL_AT,
    size: ({ spill }) => timesOf(Boon.Well, 'spill', spill),
    stages: [
      { rises: play('works.wellBuilt'), stands: play('works.well') },
      { rises: play('works.wellWider'), stands: play('works.wellWide') },
    ],
    light: { radius: 34, color: 0xa8d8ff, night: 0.35, halo: 0, up: 14 },
  },
  heap: {
    at: HEAP_AT,
    size: ({ compost }) => timesOf(Boon.Compost, 'compost', compost),
    stages: [
      { rises: play('works.heapBuilt'), stands: play('works.heap') },
      { rises: play('works.heapHigher'), stands: play('works.heapHigh') },
      { rises: play('works.heapHighest'), stands: play('works.heapFull') },
    ],
  },
  bark: {
    at: { x: 0, y: HEART + 1 },
    size: ({ bark }) => timesOf(Boon.StrongRoots, 'bark', bark),
    stages: [
      { rises: play('works.barkGrows'), stands: play('works.bark') },
      { rises: play('works.barkThickens'), stands: play('works.barkThick') },
      { rises: play('works.barkHardens'), stands: play('works.barkHard') },
    ],
  },
} as const satisfies Record<string, Work>;

/** Of each lantern, once somebody lives in it: by day too, and at night over its own light. */
export const SWARM = {
  /** The first time that they come, the second and the third: each time there are more. */
  clips: [play('works.swarm'), play('works.swarmBig'), play('works.swarmBiggest')],
  light: { radius: 84, color: 0xffe6a0, night: 0.55, halo: 0.12, up: 14 },
  /** Around each parasite that is too close to one. */
  dazzled: play('works.dazzled'),
} as const satisfies { clips: readonly Clip[]; light: Light; dazzled: Clip };

/** Under what grows with compost. */
export const RICH = play('works.rich');
