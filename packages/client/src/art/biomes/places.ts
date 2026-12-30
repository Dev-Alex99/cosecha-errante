import { LEG, PATH, SHELL_H, SHELL_W, TAIL, TRAILS } from '../land.ts';

// Where each thing is in the pictures of a biome: whoever paints them and whoever shows them have to agree.

/** The land repeats every so many units, on both axes. */
export const TILE = 512;

/** The rectangle of the shell in which paths can appear: that of every trail and what changes around it. */
export const AROUND = PATH + 24;
const BEDS = {
  x: Math.min(...TRAILS.flatMap(([x0, , x1]) => [x0, x1])) - AROUND,
  y: Math.min(...TRAILS.flatMap(([, y0, , y1]) => [y0, y1])) - AROUND,
  width: 0,
  height: 0,
};
BEDS.width = Math.max(...TRAILS.flatMap(([x0, , x1]) => [x0, x1])) + AROUND - BEDS.x;
BEDS.height = Math.max(...TRAILS.flatMap(([, y0, , y1]) => [y0, y1])) + AROUND - BEDS.y;
/** What goes in the same picture as the shell, under it, so that a biome takes one place less in the graphics card. */
export const ANNEX = {
  /** Where paths change the shell, from `x`, `y` of the world. Their opacity says when: see `shell` in terrain.ts. */
  beds: { ...BEDS, at: { x: 0, y: SHELL_H } },
  leg: { ...LEG, at: { x: BEDS.width, y: SHELL_H } },
  tail: { ...TAIL, at: { x: BEDS.width + LEG.width, y: SHELL_H } },
} as const;
export const SHELL_PICTURE = { width: SHELL_W, height: SHELL_H + BEDS.height } as const;
