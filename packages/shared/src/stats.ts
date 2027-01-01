import { AWAKENED, MOUTH, PEBBLE, PLAYER, RESTLESS_MULT } from './config.ts';
import {
  BOMB,
  CHILI_CONE,
  CORN_SHOT,
  GUESTS,
  Guest,
  TEARS,
  UPGRADES,
  type GuestId,
  type UpgradeId,
} from './content/index.ts';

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
  kernelDamage: CORN_SHOT.damage,
  /** How far apart the grains leave, and the ticks that they fly. */
  kernelSpread: CORN_SHOT.spread,
  kernelLife: CORN_SHOT.life,
  /** The blow of the flame, and what whoever it reaches burns for. */
  flameDamage: CHILI_CONE.damage,
  burnTicks: CHILI_CONE.burnTicks,
  bombRadius: BOMB.radius,
  bombDamage: BOMB.damage,
  /** Ticks that it lies on the ground before it bursts. With one, it bursts as it lands. */
  wick: 1,
  tearTicks: TEARS.lasts,
  /** What a restless plant gives them, times what a ripe one does. */
  restlessYield: RESTLESS_MULT,
  /** What the plants they water stay restless for, and what each unit they give to the beast feeds it: times what its crop says. */
  patience: 1,
  ration: 1,
  /** From how far of the mouth of the beast they can feed it. */
  mouthReach: MOUTH.r as number,
  /** What a crop does to the beast besides that, times what its file says, and what those that do something feed it. */
  spice: 1,
  spicyFood: 1,
  /** With more than 1, what they water is `wild`. */
  wild: 1,
  /** From how far an awakened plant goes for them. With more than usual, before anybody else. */
  leash: AWAKENED.leash as number,
  /** With any, they eat too: see `Meal`. */
  appetite: 0,
  /** Life they get back in each second of the day. */
  regen: PLAYER.dayRegenPerSec as number,
  /** With more than 1, they pull out everything that is ready in a bed at once: see `BARROW`. */
  barrow: 1,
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
  kernelDamage: true,
  kernelSpread: false,
  kernelLife: true,
  flameDamage: true,
  burnTicks: true,
  bombRadius: false,
  bombDamage: true,
  wick: true,
  tearTicks: true,
  restlessYield: true,
  patience: false,
  ration: false,
  mouthReach: false,
  spice: false,
  spicyFood: false,
  wild: false,
  leash: false,
  appetite: false,
  regen: false,
  barrow: false,
};
const NAMES = Object.keys(WHOLE) as (keyof PlayerStats)[];

/** Each player asks for theirs in every tick, and a list of upgrades never changes: whoever takes one gets a new list. By guest. */
const known = new Map<GuestId, WeakMap<readonly UpgradeId[], PlayerStats>>();
const NONE: readonly UpgradeId[] = [];

/** The only place that knows what the upgrades do, and what each guest has in place of what everybody has. The server and the client that predicts call it with the same ids. */
export function computeStats(upgrades = NONE, guest: GuestId = Guest.Usual): PlayerStats {
  let mine = known.get(guest);
  if (!mine) known.set(guest, (mine = new WeakMap()));
  const before = mine.get(upgrades);
  if (before) return before;
  const stats: Record<keyof PlayerStats, number> = { ...BASE, ...GUESTS[guest].stats };
  for (const id of upgrades) for (const name of NAMES) stats[name] *= UPGRADES[id].stats[name] ?? 1;
  for (const name of NAMES) if (WHOLE[name]) stats[name] = Math.max(1, Math.round(stats[name]));
  mine.set(upgrades, stats);
  return stats;
}
