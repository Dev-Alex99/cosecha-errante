import { PEBBLE, PLAYER, RESTLESS_MULT } from './config.ts';
import { BOMB, CHILI_CONE, CORN_SHOT, TEARS, UPGRADES, type UpgradeId } from './content/index.ts';

const { speed, dashSpeed, dashTicks, dashCooldown, fireCooldown, useCooldown } = PLAYER;
/**
 * What each player may have different. The rest is the same for everybody: to let an upgrade change another number of
 * PLAYER or of a weapon, add it here and read it from the player's statistics wherever it is read now.
 */
const BASE = {
  speed,
  dashSpeed,
  dashTicks,
  dashCooldown,
  fireCooldown,
  useCooldown,
  stoneDamage: PEBBLE.damage,
  kernelHits: CORN_SHOT.hits,
  /** The blow of the flame, and what whoever it reaches burns for. */
  flameDamage: CHILI_CONE.damage,
  burnTicks: CHILI_CONE.burnTicks,
  bombRadius: BOMB.radius,
  tearTicks: TEARS.lasts,
  /** What a restless plant gives them, times what a ripe one does. */
  restlessYield: RESTLESS_MULT,
  /** What the plants they water stay restless for, and what each unit they give to the beast feeds it: times what its crop says. */
  patience: 1,
  ration: 1,
};

export type PlayerStats = Readonly<Record<keyof typeof BASE, number>>;

/**
 * Those counted in ticks are whole and at least 1: the client receives the time left as a whole number, so with a
 * fraction it would predict something else. The enemies that a grain hurts are too, and the units of a harvest.
 */
const WHOLE: Record<keyof PlayerStats, boolean> = {
  speed: false,
  dashSpeed: false,
  dashTicks: true,
  dashCooldown: true,
  fireCooldown: true,
  useCooldown: true,
  stoneDamage: true,
  kernelHits: true,
  flameDamage: true,
  burnTicks: true,
  bombRadius: false,
  tearTicks: true,
  restlessYield: true,
  patience: false,
  ration: false,
};
const NAMES = Object.keys(WHOLE) as (keyof PlayerStats)[];

/** Each player asks for theirs in every tick, and a list of upgrades never changes: whoever takes one gets a new list. */
const known = new WeakMap<readonly UpgradeId[], PlayerStats>();

/** The only place that knows what the upgrades do. The server and the client that predicts call it with the same ids. */
export function computeStats(upgrades: readonly UpgradeId[]): PlayerStats {
  const before = known.get(upgrades);
  if (before) return before;
  const stats: Record<keyof PlayerStats, number> = { ...BASE };
  for (const id of upgrades) for (const name of NAMES) stats[name] *= UPGRADES[id].stats[name] ?? 1;
  for (const name of NAMES) if (WHOLE[name]) stats[name] = Math.max(1, Math.round(stats[name]));
  known.set(upgrades, stats);
  return stats;
}
