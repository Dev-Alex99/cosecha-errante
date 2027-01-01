import {
  BOMB,
  CORN_SHOT,
  Crop,
  DT,
  ENEMIES,
  PEBBLE,
  PLAYER,
  Shot,
  Upgrade,
  computeStats,
  sec,
  type Enemy,
  type PlayerStats,
  type World,
} from '../src/index.ts';
import { hypot } from '../src/hypot.ts';
import { hurts, widthOf } from './bosses.ts';
import { isOpen } from './queen.ts';
import { reaches } from './reach.ts';
import { distance, type Point } from './ground.ts';

// How whoever has something of the workshop shoots with it: what is thrown has a wick, and what is fired goes in a row.

/** Where those that walk to the heart stop. */
const THERE = 26;
interface Foe {
  e: Enemy;
  d: number;
}

/** What somebody who only throws stones takes in a second. */
const STONES = (PEBBLE.damage * sec(1)) / PLAYER.fireCooldown;
/** Of those that will not be where they were, the part that turns out to be where it was thought. */
const GUESSED = 0.6;

/** Where it will be after those ticks, if nobody stops it: what comes goes for the heart, and the rest stays. */
function later(e: Enemy, ticks: number): { at: Point; sure: number } {
  const { family, speed } = ENEMIES[e.kind],
    d = hypot(e.x, e.y);
  if (ticks === 0 || family === 'nest' || d <= THERE) return { at: e, sure: 1 };
  // Where one of those goes, nobody knows: it is only sure with its horns in the ground.
  if (family === 'boss') return { at: e, sure: isOpen(e) ? 1 : GUESSED };
  const left = Math.max(THERE, d - (speed * ticks) / sec(1)) / d;
  return { at: { x: e.x * left, y: e.y * left }, sure: GUESSED };
}

/** The wick of the workshop, for whoever throws as carefully without it. */
const LONG_WICK = computeStats([Upgrade.WickPumpkin]).wick;

/**
 * Where to throw a pumpkin, whom it will reach there and how sure that is. `saves`: with no wick, it is as hard to
 * convince as with one. Whoever throws fewer gives more to the beast, and alone that wins games whatever the card does.
 */
export function throws(w: World, me: Point, foes: readonly Foe[], { wick, bombRadius }: PlayerStats, saves: boolean) {
  const waits = wick > 1 ? BOMB.flight + wick : 0,
    doubts = waits > 0 || !saves ? waits : BOMB.flight + LONG_WICK;
  /** Where those that burn already are, or will be once they land. */
  const lying = (waits > 0 ? w.projectiles : [])
    .filter(({ kind }) => kind === Shot.Wick || kind === Shot.WickBomb)
    .map(({ x, y, vx, vy, life }) => ({ x: x + vx * life * DT, y: y + vy * life * DT }));
  // The others do not wait for it: meanwhile their stones share out what they do among all there are.
  const chipped = (STONES * w.activePlayers() * doubts * DT) / Math.max(1, foes.length);
  const all = foes.map((foe) => ({ foe, at: later(foe.e, waits).at, sure: later(foe.e, doubts).sure }));
  // Whoever walks into one that already burns does not need another.
  const free = all.filter(({ at }) => !lying.some((s) => distance(s, at) < bombRadius));
  return all
    .filter(({ foe, at }) => reaches(Crop.Pumpkin, foe.e, distance(at, me)))
    .map(({ at }) => {
      // At the feet of whoever is a little too far.
      const k = Math.min(1, BOMB.range / (distance(at, me) || 1)),
        falls = { x: me.x + (at.x - me.x) * k, y: me.y + (at.y - me.y) * k };
      const hit = free.filter((one) => distance(one.at, falls) < bombRadius);
      return {
        at,
        chipped,
        hit: hit.map(({ foe }) => foe),
        sure: hit.reduce((sum, one) => sum + one.sure, 0) / hit.length || 0,
      };
    });
}

/** Whom to fire a row at, and what its grains do: all of them go for the same one. */
export function rows(foes: readonly Foe[], { kernelDamage, kernelSpread, kernelLife }: PlayerStats, reach: number) {
  return foes
    .filter(({ d }) => d < (reach * kernelLife) / CORN_SHOT.life)
    .map(({ e, d }) => ({
      at: e,
      damage: Math.min(e.hp, CORN_SHOT.pellets * hurts(e, kernelDamage) * Math.min(1, widthOf(e) / (kernelSpread * d))),
    }));
}

export const isRow = ({ kernelSpread }: ReturnType<typeof computeStats>): boolean => kernelSpread < CORN_SHOT.spread;
