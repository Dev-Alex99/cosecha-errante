import { PLAYER } from './config.ts';
import { UPGRADES, type UpgradeId } from './content/index.ts';

const { speed, dashSpeed, dashTicks, dashCooldown, fireCooldown, useCooldown } = PLAYER;
/**
 * What each player may have different. The rest of PLAYER is the same for everybody: to let an upgrade change another
 * number, move it here and read it from the player's statistics wherever PLAYER is read now.
 */
const BASE = { speed, dashSpeed, dashTicks, dashCooldown, fireCooldown, useCooldown };

export type PlayerStats = Record<keyof typeof BASE, number>;

/**
 * Those counted in ticks are whole and at least 1: the client receives the time left as a whole number, so with a
 * fraction it would predict something else.
 */
const IN_TICKS: Record<keyof PlayerStats, boolean> = {
  speed: false,
  dashSpeed: false,
  dashTicks: true,
  dashCooldown: true,
  fireCooldown: true,
  useCooldown: true,
};
const NAMES = Object.keys(IN_TICKS) as (keyof PlayerStats)[];

/** The only place that knows what the upgrades do. The server and the client that predicts call it with the same ids. */
export function computeStats(upgrades: readonly UpgradeId[]): PlayerStats {
  const stats: PlayerStats = { ...BASE };
  for (const id of upgrades) for (const name of NAMES) stats[name] *= UPGRADES[id].stats[name] ?? 1;
  for (const name of NAMES) if (IN_TICKS[name]) stats[name] = Math.max(1, Math.round(stats[name]));
  return stats;
}
