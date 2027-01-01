import { LANTERNS, LANTERN_REACH, forTeam, sec } from '../../config.ts';
import { Ev, NO_OWNER, type Enemy } from '../../entities.ts';
import { isWithin } from '../../hypot.ts';
import type { World } from '../../world.ts';
import type { BossMind, EnemyState } from '../defs.ts';
import { HUNGER_BLOWS, STATES } from '../enemies/white-hunger.ts';
import {
  LARDER,
  callFrost,
  callOff,
  freezeAround,
  freezeStore,
  lushest,
  thawAll,
  thawStore,
  unitsOf,
} from './hunger-ice.ts';
import { swallow, temptOf } from './lure.ts';
import {
  biteHeart,
  crushAround,
  enter,
  isAtHeart,
  isCrowded,
  losesPart,
  moveTo,
  rage,
  strikeAround,
  wearOut,
} from './moves.ts';

export const HUNGER = {
  ...HUNGER_BLOWS,
  /**
   * With these parts of its life left it does something else for a moment, and no blow goes past one. Three make a phase:
   * the frost, the blizzard and the hunger.
   */
  steps: [0.9, 0.8, 0.69, 0.57, 0.46, 0.35, 0.23, 0.11],
  /** Units that fall out of it each time, with 1, 2, 3 and 4 players. */
  drops: [7, 9, 13, 16],
  /** Any blow stronger than this, armour already taken, cuts its breath short: a flame or a pumpkin, and neither corn nor stones. */
  grip: 12,
  /** And so does a turnip stuck in the ground as close as it blows, which it breathes in. Ticks that it takes to get to it. */
  gulps: sec(0.5),
  /** With somebody this close it warns and strikes the ground, as far as `slam`. */
  near: 54,
  /** Life that each blow, also at the heart, takes from the plants and the parasites that are as close as that. */
  crushes: 34,
  /** Ticks from one breath to the next, and how far it blows. */
  breathes: sec(10),
  blows: 120,
  /** In the snow: times what it walks, how close it comes to somebody, and ticks that it follows them for. */
  glides: 2,
  comes: 26,
  stalks: sec(5),
  /** Ticks that it is in the snow before a lantern can find it, and how close to one. */
  settles: sec(0.8),
  lit: LANTERN_REACH,
  /** Ticks from one time that it breathes the store in to the next. What is still under the ice then, it eats. */
  craves: sec(11),
  /** Life that each unit gives back, as a part of all that it has. It never gets back what it lost before its last step. */
  feeds: 0.012,
  /** Life of the beast that each blow at its heart takes, and ticks from one to the next warning. */
  bite: 2,
  rests: sec(2),
  /**
   * After the length of any other night its blows grow, slowly at first: by one more of themselves after these ticks, by
   * four after twice as long and by nine after three times.
   */
  rages: sec(100),
} as const;

type State = keyof typeof STATES;
/** Those that lead to going on. */
type Way = 'walk' | 'stalk' | 'starve';

/** What it does with each of the parts of its life that it loses, in order. */
const BREAKS: readonly State[] = ['crack', 'crack', 'scatter', 'gust', 'gust', 'hollow', 'crave', 'crave'];
/** Its breath, while it is still coming in: a blow cuts it short, and what comes then. */
const CHOKES: Partial<Record<State, State>> = { inhale: 'choke', crave: 'retch' };

/** Nothing comes of that breath. */
function choke(w: World, e: Enemy<State>, how: State): void {
  callOff(w);
  enter(e, how);
}

/** What comes once each of these has lasted what it lasts. */
const NEXT: Partial<Record<State, State>> = {
  inhale: 'exhale',
  rear: 'stomp',
  lash: 'crash',
  loom: 'rake',
  gape: 'bite',
  maw: 'gnash',
  lurk: 'snap',
  rake: 'fade',
  snap: 'fade',
  bared: 'fade',
  crave: 'gorge',
};

const wayOf = ({ brood }: Enemy): Way => (brood < 3 ? 'walk' : brood < 6 ? 'stalk' : 'starve');

/** It has lost another part of its life, if it has. */
function breaks(w: World, e: Enemy<State>): void {
  if (!losesPart(e, HUNGER.steps)) return;
  callOff(w);
  e.dy = 0;
  enter(e, BREAKS[e.brood - 1]);
  // What it had eaten on other nights falls out of its ice.
  for (let i = Math.round(forTeam(HUNGER.drops, w.activePlayers())); i > 0; i--)
    w.dropPickup(w.seeds[Math.floor(w.random() * w.seeds.length)], e.x, e.y);
}

function strike(w: World, e: Enemy<State>): void {
  // Which boss it is: that of the Queen is 1.
  w.emit(Ev.Slam, e.x, e.y, 2);
  strikeAround(w, e, HUNGER.slam);
  crushAround(w, e, HUNGER.slam, HUNGER.crushes * rage(w, HUNGER.rages));
  e.cooldown = sec(3.2);
}

function chew(w: World, e: Enemy<State>): void {
  biteHeart(w, e, HUNGER.bite * rage(w, HUNGER.rages));
  // Her cold does not tell those that came with her from the rest.
  crushAround(w, e, HUNGER.slam, HUNGER.crushes * rage(w, HUNGER.rages));
  e.cooldown = HUNGER.rests;
}

/** The ground whitens under the bed with the most to lose. With nothing growing, under whoever is closest. */
function blow(w: World, e: Enemy): void {
  const at = lushest(w, e) ?? w.nearestPlayer(e.x, e.y).p?.mover;
  if (at) callFrost(w, at);
}

/** It eats what is still under the ice since the last time, and puts more there. */
function gorge(w: World, e: Enemy): void {
  const units = unitsOf(w.iced);
  w.iced.fill(0);
  e.hp = Math.min(HUNGER.steps[e.brood - 1] * e.maxHp, e.hp + units * HUNGER.feeds * e.maxHp);
  freezeStore(w);
}

/** The first and the last phase: it strikes whoever is close, and bites the heart. After each blow at one comes the other. */
function fight(w: World, e: Enemy<State>, way: Way): void {
  const [raise, gape]: State[] = way === 'walk' ? ['rear', 'gape'] : ['lash', 'maw'];
  const isThere = isAtHeart(w, e);
  if (e.cooldown === 0 && isCrowded(w, e, HUNGER.near) && !(isThere && e.dy === 1)) {
    e.dy = 1;
    return enter(e, raise);
  }
  if (!isThere) return moveTo(w, e, 0, 0);
  if (e.cooldown > 0) return;
  e.dy = 0;
  enter(e, gape);
}

/** A lantern that is lit finds it, and goes out. So does an onion, which stays. */
function isFound(w: World, e: Enemy): boolean {
  if (e.age < HUNGER.settles) return false;
  // Tears melt what hides it.
  if (e.crying > 0) return true;
  const at = LANTERNS.findIndex(({ x, y }, i) => !w.dimmed.includes(i) && isWithin(e.x - x, e.y - y, HUNGER.lit));
  if (at < 0) return false;
  w.dimmed = [...w.dimmed, at];
  return true;
}

/** In the snow it goes by turns for somebody, and for the heart: `dy` says whom, and 0 is the heart. */
function stalk(w: World, e: Enemy<State>): void {
  // So does a turnip, which it swallows.
  const lure = e.age < HUNGER.settles ? null : temptOf(w, e, HUNGER.lit);
  if (lure) return swallow(w, e, lure, 'bared');
  if (isFound(w, e)) return enter(e, 'bared');
  const prey = w.players.get(e.dy - 1);
  if (!prey || prey.downed || prey.absent || e.age > HUNGER.stalks) e.dy = 0;
  const { x, y } = e.dy > 0 ? prey!.mover : { x: 0, y: 0 };
  if (e.dy > 0 ? isWithin(e.x - x, e.y - y, HUNGER.comes) : isAtHeart(w, e)) {
    if (e.cooldown === 0) enter(e, e.dy > 0 ? 'loom' : 'lurk');
    return;
  }
  for (let i = 0; i < HUNGER.glides; i++) moveTo(w, e, x, y);
}

/** Whom it goes for next, any of those standing, or 0. */
function pick(w: World): number {
  const standing = [...w.players.values()].filter((p) => !p.downed && !p.absent);
  return standing.length === 0 ? 0 : standing[Math.floor(w.random() * standing.length)].id + 1;
}

export const whiteHungerMind: BossMind<State> = {
  struck(e, damage, by, w) {
    if (by === NO_OWNER) wearOut(e, damage, HUNGER.steps[e.brood]);
    const cut = CHOKES[e.state];
    if (cut && damage > HUNGER.grip) choke(w, e, cut);
    // Only what finds it hurts it there.
    if (e.state === 'stalk') enter(e, 'bared');
    breaks(w, e);
  },
  think(w, e) {
    if (e.state === 'stalk' && e.burn > 0) enter(e, 'bared');
    // Fire takes life without a blow.
    breaks(w, e);
    if (w.tick % LARDER.melts === 0) thawStore(w, 1);
    if (e.dx > 0) e.dx--;
    if (e.state === 'crave' && e.age === 1) blow(w, e);
    const cut = CHOKES[e.state],
      lure = cut && e.age >= HUNGER.gulps ? temptOf(w, e, HUNGER.blows) : null;
    if (cut && lure) {
      callOff(w);
      return swallow(w, e, lure, cut);
    }
    const { ticks = 0 }: EnemyState = STATES[e.state];
    if (e.age < ticks) return;
    switch (e.state) {
      case 'rear':
      case 'lash':
        strike(w, e);
        break;
      case 'loom':
        strike(w, e);
        // The wind that it brings freezes what is around.
        freezeAround(w, e, HUNGER.slam);
        e.dy = 0;
        break;
      case 'gape':
      case 'maw':
        chew(w, e);
        break;
      case 'lurk':
        chew(w, e);
        e.dy = pick(w);
        break;
      case 'crave':
        gorge(w, e);
        e.dx = HUNGER.craves;
    }
    const next = NEXT[e.state];
    if (next) return enter(e, next);
    const way = wayOf(e);
    if (e.state !== way) enter(e, way);
    if (way === 'stalk') return stalk(w, e);
    if (e.dx === 0) {
      if (way === 'starve') return enter(e, 'crave');
      const bed = lushest(w, e);
      if (bed && !isWithin(bed.x - e.x, bed.y - e.y, HUNGER.blows)) return moveTo(w, e, bed.x, bed.y);
      // With nobody to breathe at either, it does not wait for them.
      if (bed || w.nearestPlayer(e.x, e.y).d <= HUNGER.blows) {
        blow(w, e);
        e.dx = HUNGER.breathes;
        return enter(e, 'inhale');
      }
    }
    fight(w, e, way);
  },
  falls: thawAll,
};
