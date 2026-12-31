import { DT, HEART_RADIUS, NIGHT_TICKS, forTeam, sec } from '../../config.ts';
import { Ev, NO_OWNER, type Enemy } from '../../entities.ts';
import { hypot } from '../../hypot.ts';
import type { World } from '../../world.ts';
import type { BossDef, EnemyState } from '../defs.ts';
import { callLava, middleOf, richest } from './ember-lava.ts';
import { biteHeart, enter, moveTo } from './moves.ts';

export const EMBER = {
  /**
   * With these parts of its life left something of it breaks, and no blow goes past one. Three make a phase: first it has
   * a crust, then lava, and then its heart is in the open. Those of the crust are smaller, because little gets through it.
   */
  steps: [0.93, 0.86, 0.79, 0.66, 0.53, 0.4, 0.27, 0.13],
  /** Life that a blow has to take from its crust, red hot, to tear a whole plate off: that of a pumpkin. */
  cracks: 40,
  /** Without its crust, what no awakened plant takes from each part of its life: it needs a shot, and any will do. */
  holds: 1,
  /** With somebody this close it warns and strikes the ground, as far as `slam`. */
  near: 58,
  slam: 72,
  /** Each plate that it loses throws it back from the heart: pixels per second, and ticks. */
  back: 90,
  thrown: 15,
  /** From how far behind a bed it calls the lava, so that nobody loses sight of the plants. */
  behind: 40,
  /** Life that each of its blows on the ground takes from an awakened plant. */
  crushes: 34,
  /** The three blows that it chains with its heart in the open: each one lands between two of these. */
  chain: [58, 104, 150],
  /** Whoever gets this close to its open heart burns, every so many ticks. */
  aura: 42,
  sears: 5,
  every: 15,
  /** Ticks between two calls of the lava, and beds that it goes to with 1, 2, 3 and 4 players. */
  calls: sec(11),
  beds: [1, 1, 2, 2],
  /** In the last phase it also comes up under whoever is further than this from it. */
  far: 130,
  /** Life of the beast that each blow at its heart takes, and ticks from one to the next warning. */
  bite: 2.2,
  rests: sec(2),
  /**
   * After the length of any other night its blows grow, slowly at first: by one more of themselves after these ticks, by
   * four after twice as long and by nine after three times.
   */
  rages: sec(45),
} as const;

/** Nothing goes through its cold crust but fire and the awakened plants. */
const COLD = { armour: 255 } as const;
/** While it recovers from its own blow, the cracks of the crust are open. */
const AJAR = { armour: 20 } as const;
/** Without its crust there is only rock. */
const ROCK = { armour: 3 } as const;
const BARE = { armour: 0, frail: 1.75 } as const;

const STATES = {
  climb: { ticks: sec(3.3), untouchable: true },
  walk: COLD,
  raise: { ticks: sec(1), ...COLD },
  slam: { ticks: sec(1), ...AJAR },
  gape: { ticks: sec(1), ...COLD },
  bite: { ticks: sec(0.9), ...AJAR },
  /** A flame has got it red hot: it does nothing else until it cools down. */
  glow: { ticks: sec(4), armour: 0 },
  /** A plate comes off. */
  crack: { ticks: sec(1.4), ...COLD },

  /** The rest of the crust falls. */
  shed: { ticks: sec(2), untouchable: true },
  flow: ROCK,
  heave: { ticks: sec(1), ...ROCK },
  pound: { ticks: sec(0.8), ...ROCK },
  /** It nails its fist to the shell, and the lava comes to it. */
  stoke: { ticks: sec(1.4), ...COLD },
  /** It stays there while the ground opens: nothing hides the plants that it goes for. */
  pour: { ticks: sec(2.4), ...ROCK },
  lunge: { ticks: sec(1), ...ROCK },
  gnaw: { ticks: sec(0.8), ...ROCK },

  /** Its chest opens. */
  open: { ticks: sec(2), untouchable: true },
  burn: BARE,
  /** Each one is the warning of a blow, which lands when it ends. */
  first: { ticks: sec(1), ...BARE },
  second: { ticks: sec(0.7), ...BARE },
  third: { ticks: sec(0.7), ...BARE },
  spent: { ticks: sec(2), ...BARE },
  kindle: { ticks: sec(1.2), ...BARE },
  reach: { ticks: sec(1), ...BARE },
  clutch: { ticks: sec(0.8), ...BARE },
} as const;
type State = keyof typeof STATES;
/** Those that lead to walking again. */
type Way = 'walk' | 'flow' | 'burn';

/** What it does with each of the parts of its life that it loses, in order. */
const BREAKS: readonly State[] = ['crack', 'crack', 'shed', 'stoke', 'stoke', 'open', 'kindle', 'kindle'];
const PHASES = {
  walk: { raise: 'raise', gape: 'gape' },
  flow: { raise: 'heave', gape: 'lunge' },
  burn: { raise: 'first', gape: 'reach' },
} as const satisfies Record<Way, { raise: State; gape: State }>;
/** Whether the crust can be heated: it has one, and it is not already coming off. */
const HEATS: ReadonlySet<State> = new Set(['walk', 'raise', 'slam', 'gape', 'bite', 'glow']);
/** In the second phase and the third, while its heart is not covered. */
const SEARS: ReadonlySet<State> = new Set(['burn', 'first', 'second', 'third', 'spent', 'kindle', 'reach', 'clutch']);

/** Parts of its life that its crust lasts. */
const CRUST = 3;
const wayOf = ({ brood }: Enemy): Way => (brood < CRUST ? 'walk' : brood < 6 ? 'flow' : 'burn');

/** Times what its blows do. */
const rage = ({ overtime }: World): number => 1 + (overtime / EMBER.rages) ** 2;

/** It has lost another part of its life, if it has. */
function breaks(e: Enemy<State>): void {
  const left = EMBER.steps[e.brood] * e.maxHp;
  if (!(e.hp <= left)) return;
  const next = BREAKS[e.brood];
  Object.assign(e, { hp: left, burn: 0, brood: e.brood + 1 });
  enter(e, next);
}

/** Everybody between two circles around it, and the awakened plants. */
function quake(w: World, e: Enemy, from: number, to: number): void {
  w.emit(Ev.Slam, e.x, e.y, to);
  for (const p of w.players.values()) {
    const d = hypot(p.mover.x - e.x, p.mover.y - e.y);
    if (d >= from && d < to) w.hurtPlayer(p, emberColossus.damage);
  }
  for (const o of w.targets()) {
    const { family, radius } = w.defOf(o),
      d = hypot(o.x - e.x, o.y - e.y);
    if (family === 'awakened' && d + radius >= from && d < to + radius)
      w.hurtEnemy(o, EMBER.crushes * rage(w), o.x - e.x, o.y - e.y, 120, NO_OWNER);
  }
}

const isCrowded = (w: World, e: Enemy): boolean =>
  w.nearestPlayer(e.x, e.y).d < EMBER.near ||
  w.enemies.some((o) => w.defOf(o).family === 'awakened' && hypot(o.x - e.x, o.y - e.y) < EMBER.near);

/** The ground swells under the beds with the most to lose, and in the last phase under whoever keeps away. */
function call(w: World, e: Enemy): void {
  e.dx = EMBER.calls;
  const most = Math.round(forTeam(EMBER.beds, w.activePlayers()));
  for (let i = 0; i < most; i++) {
    const bed = richest(w, e.x, e.y);
    if (bed >= 0) callLava(w, middleOf(bed));
    else if (i === 0 && wayOf(e) === 'flow') {
      // With nothing growing, it goes for whoever is close.
      const { p } = w.nearestPlayer(e.x, e.y);
      if (p) callLava(w, p.mover);
    }
  }
  if (wayOf(e) !== 'burn') return;
  for (const { mover, downed, absent } of w.players.values())
    if (!downed && !absent && hypot(mover.x - e.x, mover.y - e.y) > EMBER.far) callLava(w, mover);
}

export const emberColossus: BossDef<State> = {
  family: 'boss',
  name: 'El Rescoldo',
  states: STATES,
  takes: 0.8,
  hp: 80,
  toughness: [
    [0.7, 0.95, 0.68, 0.84],
    [1.1, 1, 0.9, 1],
  ],
  armour: 3,
  speed: 22,
  radius: 26,
  tall: 62,
  damage: 24,
  flies: false,
  rooted: true,
  struck(e, damage, by) {
    if (by === NO_OWNER && e.brood >= CRUST) {
      // Plants wear it out, but a team that does nothing else does not see it fall.
      const left = (EMBER.steps[e.brood] ?? 0) * e.maxHp + EMBER.holds;
      e.hp = Math.max(e.hp, Math.min(left, e.hp + damage));
    }
    if (e.state === 'glow' && damage >= EMBER.cracks) e.hp = Math.min(e.hp, EMBER.steps[e.brood] * e.maxHp);
    breaks(e);
  },
  think(w, e) {
    if (e.burn > 0 && HEATS.has(e.state)) {
      // It is the crust that holds the heat, and not the flame.
      e.burn = 0;
      return enter(e, 'glow');
    }
    // Fire takes life without a blow.
    breaks(e);
    const { ticks = 0 }: EnemyState = STATES[e.state];
    if (SEARS.has(e.state) && w.tick % EMBER.every === 0)
      for (const p of w.players.values())
        if (hypot(p.mover.x - e.x, p.mover.y - e.y) < EMBER.aura) w.hurtPlayer(p, EMBER.sears);
    // Each plate that comes off sends it back.
    if (e.state === 'crack' && e.age < EMBER.thrown) {
      const d = hypot(e.x, e.y) || 1;
      e.x += (e.x / d) * EMBER.back * DT;
      e.y += (e.y / d) * EMBER.back * DT;
    }
    if (e.dx > 0) e.dx--;
    if (e.age < ticks) return;
    const way = wayOf(e);
    switch (e.state) {
      case 'raise':
      case 'heave':
        quake(w, e, 0, EMBER.slam);
        e.cooldown = sec(2.5) + STATES.slam.ticks;
        return enter(e, e.state === 'raise' ? 'slam' : 'pound');
      case 'first':
        quake(w, e, 0, EMBER.chain[0]);
        return enter(e, 'second');
      case 'second':
        quake(w, e, EMBER.chain[0], EMBER.chain[1]);
        return enter(e, 'third');
      case 'third':
        quake(w, e, EMBER.chain[1], EMBER.chain[2]);
        e.cooldown = sec(2) + STATES.spent.ticks;
        return enter(e, 'spent');
      case 'gape':
      case 'lunge':
      case 'reach':
        biteHeart(w, EMBER.bite * rage(w));
        e.cooldown = EMBER.rests;
        return enter(e, e.state === 'gape' ? 'bite' : e.state === 'lunge' ? 'gnaw' : 'clutch');
      case 'stoke':
        call(w, e);
        return enter(e, 'pour');
      case 'kindle':
        call(w, e);
        return enter(e, 'burn');
    }
    if (e.state !== way) enter(e, way);
    // What it does while it walks, the most urgent first.
    if (way !== 'walk' && e.dx === 0) return enter(e, way === 'flow' ? 'stoke' : 'kindle');
    // Among its lava it goes to the plants, as long as the night lasts, and with none left or later, to the heart.
    const bed = way === 'flow' && w.clock < NIGHT_TICKS ? richest(w, e.x, e.y) : -1;
    const isThere = bed < 0 && hypot(e.x, e.y) <= HEART_RADIUS + emberColossus.radius + 3;
    // At the heart, after a blow on the ground comes one at it: nobody holds it there by standing next to it.
    if (e.cooldown === 0 && isCrowded(w, e) && !(isThere && e.dy === 1)) {
      e.dy = 1;
      return enter(e, PHASES[way].raise);
    }
    if (bed >= 0) {
      const { x, y } = middleOf(bed);
      return moveTo(w, e, x, y - EMBER.behind);
    }
    if (!isThere) return moveTo(w, e, 0, 0);
    if (e.cooldown > 0) return;
    e.dy = 0;
    enter(e, PHASES[way].gape);
  },
};
