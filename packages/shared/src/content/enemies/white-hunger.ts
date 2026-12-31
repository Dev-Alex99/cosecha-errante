import { HEART_RADIUS, LANTERNS, LANTERN_REACH, forTeam, sec } from '../../config.ts';
import type { Enemy } from '../../entities.ts';
import { hypot, isWithin } from '../../hypot.ts';
import type { World } from '../../world.ts';
import type { BossDef, EnemyState } from '../defs.ts';
import { Crop } from '../ids.ts';
import {
  FROST,
  LARDER,
  callFrost,
  callOff,
  freezeAround,
  freezeStore,
  lushest,
  thawAll,
  thawStore,
} from './hunger-ice.ts';
import { biteHeart, crushAround, enter, moveTo, strikeAround } from './moves.ts';

export const HUNGER = {
  /**
   * With these parts of its life left it does something else for a moment, and no blow goes past one. Three make a phase:
   * the frost, the blizzard and the hunger.
   */
  steps: [0.9, 0.8, 0.69, 0.57, 0.46, 0.35, 0.23, 0.11],
  /** Units that fall out of it each time, with 1, 2, 3 and 4 players. */
  drops: [7, 9, 13, 16],
  /** Any blow stronger than this, armour already taken, cuts its breath short: a flame or a pumpkin, and neither corn nor stones. */
  grip: 12,
  /** With somebody this close it warns and strikes the ground, as far as `slam`. */
  near: 54,
  slam: 66,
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
  rages: sec(45),
} as const;

const FUR = { armour: 3 } as const;
/** Nothing finds it in the snow but fire, the light of a lantern and the awakened plants, which smell it. */
const HIDDEN = { armour: 255 } as const;
/** Out of the snow before its time, or with its breath cut short. */
const BARE = { armour: 0, frail: 1.5 } as const;

const STATES = {
  climb: { ticks: sec(3.3), untouchable: true },
  walk: FUR,
  /** It breathes in, and the ground of the beds that it looks at whitens. */
  inhale: { ticks: FROST.warns, ...FUR },
  exhale: { ticks: sec(0.9), ...FUR },
  /** Its breath has been cut short. */
  choke: { ticks: sec(1.5), ...BARE },
  rear: { ticks: sec(1), ...FUR },
  stomp: { ticks: sec(0.8), ...FUR },
  gape: { ticks: sec(1), ...FUR },
  bite: { ticks: sec(0.8), ...FUR },
  /** Some of its ice breaks off, and it shuts itself in the rest: a moment to pick up what falls and to look after the farm. */
  crack: { ticks: sec(3), untouchable: true },

  /** The wind takes it. */
  scatter: { ticks: sec(2), untouchable: true },
  stalk: HIDDEN,
  /** Its eyes and its antlers come out of the snow: each one is the warning of a blow. */
  loom: { ticks: sec(1.1), ...FUR },
  rake: { ticks: sec(0.8), ...FUR },
  lurk: { ticks: sec(1.1), ...FUR },
  snap: { ticks: sec(0.8), ...FUR },
  /** Something has found it: it does nothing until it is snow again. */
  bared: { ticks: sec(3.4), ...BARE },
  fade: { ticks: sec(0.7), ...FUR },

  /** The same with the snow that it is made of now: it howls, and the storm grows. */
  gust: { ticks: sec(3), untouchable: true },

  /** The storm is over, and only hunger is left of it. */
  hollow: { ticks: sec(2), untouchable: true },
  starve: FUR,
  /** It breathes in what there is in the store. */
  crave: { ticks: sec(1.8), ...FUR },
  gorge: { ticks: sec(1), ...FUR },
  retch: { ticks: sec(1.8), ...BARE },
  lash: { ticks: sec(1), ...FUR },
  crash: { ticks: sec(0.8), ...FUR },
  maw: { ticks: sec(0.9), ...FUR },
  gnash: { ticks: sec(0.8), ...FUR },
} as const;
type State = keyof typeof STATES;
/** Those that lead to going on. */
type Way = 'walk' | 'stalk' | 'starve';

/** What it does with each of the parts of its life that it loses, in order. */
const BREAKS: readonly State[] = ['crack', 'crack', 'scatter', 'gust', 'gust', 'hollow', 'crave', 'crave'];
/** Its breath, while it is still coming in: a blow cuts it short, and what comes then. */
const CHOKES: Partial<Record<State, State>> = { inhale: 'choke', crave: 'retch' };

const wayOf = ({ brood }: Enemy): Way => (brood < 3 ? 'walk' : brood < 6 ? 'stalk' : 'starve');

/** Times what its blows do. */
const rage = ({ overtime }: World): number => 1 + (overtime / HUNGER.rages) ** 2;

/** It has lost another part of its life, if it has. */
function breaks(w: World, e: Enemy<State>): void {
  const left = HUNGER.steps[e.brood] * e.maxHp;
  if (!(e.hp <= left)) return;
  const next = BREAKS[e.brood];
  callOff(w);
  Object.assign(e, { hp: left, burn: 0, brood: e.brood + 1, dy: 0 });
  enter(e, next);
  // What it had eaten on other nights falls out of its ice.
  const crops = Object.values(Crop);
  for (let i = Math.round(forTeam(HUNGER.drops, w.activePlayers())); i > 0; i--)
    w.dropPickup(crops[Math.floor(w.random() * crops.length)], e.x, e.y);
}

function strike(w: World, e: Enemy<State>): void {
  strikeAround(w, e, HUNGER.slam);
  crushAround(w, e, HUNGER.slam, HUNGER.crushes * rage(w));
  e.cooldown = sec(3.2);
}

function chew(w: World, e: Enemy<State>): void {
  biteHeart(w, HUNGER.bite * rage(w));
  // Her cold does not tell those that came with her from the rest.
  crushAround(w, e, HUNGER.slam, HUNGER.crushes * rage(w));
  e.cooldown = HUNGER.rests;
}

/** The ground whitens under the bed with the most to lose. With nothing growing, under whoever is closest. */
function blow(w: World, e: Enemy): void {
  const at = lushest(w, e.x, e.y) ?? w.nearestPlayer(e.x, e.y).p?.mover;
  if (at) callFrost(w, at);
}

/** It eats what is still under the ice since the last time, and puts more there. */
function gorge(w: World, e: Enemy): void {
  let units = 0;
  for (const n of w.iced) units += n;
  w.iced.fill(0);
  const most = (HUNGER.steps[e.brood - 1] ?? 1) * e.maxHp;
  e.hp = Math.min(Math.max(e.hp, most), e.hp + units * HUNGER.feeds * e.maxHp);
  freezeStore(w);
}

const isAtHeart = ({ x, y }: Enemy): boolean => hypot(x, y) <= HEART_RADIUS + whiteHunger.radius + 3;

const isCrowded = (w: World, e: Enemy): boolean =>
  w.nearestPlayer(e.x, e.y).d < HUNGER.near ||
  w.enemies.some((o) => w.defOf(o).family === 'awakened' && isWithin(o.x - e.x, o.y - e.y, HUNGER.near));

/** The first and the last phase: it strikes whoever is close, and bites the heart. After each blow at one comes the other. */
function fight(w: World, e: Enemy<State>, raise: State, gape: State): void {
  const isThere = isAtHeart(e);
  if (e.cooldown === 0 && isCrowded(w, e) && !(isThere && e.dy === 1)) {
    e.dy = 1;
    return enter(e, raise);
  }
  if (!isThere) return moveTo(w, e, 0, 0);
  if (e.cooldown > 0) return;
  e.dy = 0;
  enter(e, gape);
}

/** A lantern that is lit finds it, and goes out. */
function isFound(w: World, e: Enemy): boolean {
  if (e.age < HUNGER.settles) return false;
  const at = LANTERNS.findIndex(({ x, y }, i) => !w.dimmed.includes(i) && isWithin(e.x - x, e.y - y, HUNGER.lit));
  if (at < 0) return false;
  w.dimmed = [...w.dimmed, at];
  return true;
}

/** In the snow it goes by turns for somebody, and for the heart: `dy` says whom, and 0 is the heart. */
function stalk(w: World, e: Enemy<State>): void {
  if (isFound(w, e)) return enter(e, 'bared');
  const prey = w.players.get(e.dy - 1);
  if (!prey || prey.downed || prey.absent || e.age > HUNGER.stalks) e.dy = 0;
  const { x, y } = e.dy > 0 ? prey!.mover : { x: 0, y: 0 };
  if (e.dy > 0 ? isWithin(e.x - x, e.y - y, HUNGER.comes) : isAtHeart(e)) {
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

export const whiteHunger: BossDef<State> = {
  family: 'boss',
  name: 'El Hambre Blanca',
  states: STATES,
  takes: 0.8,
  hp: 50,
  toughness: [
    [2.3, 2.1, 2, 1.9],
    [0.65, 0.85, 1.1, 1.15],
  ],
  late: [
    [0.6, 0.5, 0.5, 0.5],
    [0.7, 0.7, 0.7, 0.7],
  ],
  armour: FUR.armour,
  speed: 30,
  radius: 22,
  tall: 56,
  damage: 24,
  flies: false,
  rooted: true,
  struck(e, damage, w) {
    const cut = CHOKES[e.state];
    if (cut && damage > HUNGER.grip) {
      callOff(w);
      enter(e, cut);
    }
    // Only what finds it hurts it there.
    if (e.state === 'stalk') enter(e, 'bared');
    breaks(w, e);
  },
  falls: thawAll,
  think(w, e) {
    if (e.state === 'stalk' && e.burn > 0) enter(e, 'bared');
    // Fire takes life without a blow.
    breaks(w, e);
    if (w.tick % LARDER.melts === 0) thawStore(w, 1);
    if (e.dx > 0) e.dx--;
    const { ticks = 0 }: EnemyState = STATES[e.state];
    if (e.age < ticks) return;
    switch (e.state) {
      case 'inhale':
        return enter(e, 'exhale');
      case 'rear':
        strike(w, e);
        return enter(e, 'stomp');
      case 'lash':
        strike(w, e);
        return enter(e, 'crash');
      case 'loom':
        strike(w, e);
        // The wind that it brings freezes what is around.
        freezeAround(w, e, HUNGER.slam);
        e.dy = 0;
        return enter(e, 'rake');
      case 'gape':
        chew(w, e);
        return enter(e, 'bite');
      case 'maw':
        chew(w, e);
        return enter(e, 'gnash');
      case 'lurk':
        chew(w, e);
        e.dy = pick(w);
        return enter(e, 'snap');
      case 'rake':
      case 'snap':
      case 'bared':
        return enter(e, 'fade');
      case 'crave':
        gorge(w, e);
        blow(w, e);
        e.dx = HUNGER.craves;
        return enter(e, 'gorge');
    }
    const way = wayOf(e);
    if (e.state !== way) enter(e, way);
    if (way === 'stalk') return stalk(w, e);
    if (way === 'starve') {
      if (e.dx === 0) return enter(e, 'crave');
      return fight(w, e, 'lash', 'maw');
    }
    if (e.dx > 0) return fight(w, e, 'rear', 'gape');
    const bed = lushest(w, e.x, e.y);
    if (bed && !isWithin(bed.x - e.x, bed.y - e.y, HUNGER.blows)) return moveTo(w, e, bed.x, bed.y);
    // With nobody to breathe at either, it does not wait for them.
    if (!bed && w.nearestPlayer(e.x, e.y).d > HUNGER.blows) return fight(w, e, 'rear', 'gape');
    blow(w, e);
    e.dx = HUNGER.breathes;
    enter(e, 'inhale');
  },
};
