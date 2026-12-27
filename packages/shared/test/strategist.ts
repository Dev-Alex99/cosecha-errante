import {
  BARN,
  BEAST,
  BOMB,
  Btn,
  CHILI_CONE,
  CORN_SHOT,
  CROPS,
  Crop,
  DAY_TICKS,
  EnemyKind,
  MOUTH,
  NESTS,
  Nest,
  PLOTS,
  Stage,
  angleDiff,
  hunger,
  nightBudget,
  sec,
  type CropKind,
  type Enemy,
  type Player,
  type PlayerInput,
  type World,
} from '../src/index.ts';
import { canBeBroken } from './bot.ts';
import { seeded } from './random.ts';
import type { Policy } from './strategies.ts';

/** What a person of average skill does worse than a machine. */
const SKILL = {
  /** Ticks between one decision and the next. */
  decide: 2,
  /** Ticks until they notice an enemy or a fallen teammate. */
  react: 12,
  /** Radians they miss by, at most. */
  aim: 0.14,
  /** Ticks they take after each action on the farm. */
  pause: 9,
  /** Chance of dodging a blow they see coming. */
  dodge: 0.6,
};

/** Seconds of food, in the beast and in the store, under which `worth` saves its shots. */
const SHORT = 30;
/** Plants one player looks after at the same time. */
const HANDS = 8;
/** Seconds one of them takes: walking to it, planting, watering and harvesting. Measured: from 3.4 to 5.5. */
const CARE = 4;
/** With the store full, seconds before a restless plant wakes up at which it is harvested anyway. */
const LAST = 4;
/** Seconds of food that must be left over to wait for a ripe plant. */
const HOLD = 12;
/** Seconds of food and units in the store that must be left over to break a nest. */
const CALM = 22;
const ARMED = 3;
/** Plants waiting for one player over which some of them would wake up. */
const PILE = 3;
/** Seconds of food that `missing` plants for. */
const FORESEEN = 60;
/** Damage each crop must do to be worth it. */
const WORTH = { [Crop.Corn]: 24, [Crop.Chili]: 38, [Crop.Pumpkin]: 70 };
/** Farthest it shoots corn, and how wide a small enemy is for the pellets, which spread out on the way. */
const CORN_REACH = 170;
const CORN_WIDTH = 24;

interface Point {
  x: number;
  y: number;
}

interface Foe {
  e: Enemy;
  d: number;
}

/** The states in which an enemy is about to do something. */
const WARNINGS: ReadonlySet<string> = new Set(['warn', 'brace', 'raise', 'eat']);

/** Several times faster than `Math.hypot`, and a report spends most of its time here. */
const length = (x: number, y: number): number => Math.sqrt(x * x + y * y);
const distance = (a: Point, b: Point): number => length(a.x - b.x, a.y - b.y);
const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const storedFood = (w: World): number => sum(CROPS.map((c, i) => c.food * w.stock[i]));
/** How long the beast lasts with what there is. Anyone sees it in the two bars. */
const secondsOfFood = (w: World): number => (w.food + storedFood(w)) / hunger(w.activePlayers());

/** The plots each one looks after, the ones near the mouth first. */
const ORDER = [...PLOTS.keys()].sort((a, b) => Number(PLOTS[a].x < 0) - Number(PLOTS[b].x < 0) || a - b);

/** A team that shares the plots out, takes turns to feed the beast and follows one policy. */
export class Team {
  private readonly members = new Map<number, Strategist>();
  readonly policy: Policy;
  private readonly seed: number;
  /** Tick at which each enemy was first there. */
  private seen = new Map<number, number>();
  private noticed: Enemy[] = [];
  private tick = -1;

  constructor(policy: Policy, seed: number) {
    this.policy = policy;
    this.seed = seed;
  }

  input(w: World, p: Player, seq: number): PlayerInput {
    let bot = this.members.get(p.id);
    if (!bot) this.members.set(p.id, (bot = new Strategist(this.policy, seeded(this.seed * 31 + p.id * 977 + 5))));
    if (w.tick !== this.tick) this.notice(w);
    return bot.input(w, p, seq, this.noticed);
  }

  /** All of them take the same time to notice an enemy, so it is worked out once for the team. */
  private notice(w: World): void {
    const before = this.seen;
    this.tick = w.tick;
    this.seen = new Map(w.enemies.map(({ id }) => [id, before.get(id) ?? w.tick]));
    this.noticed = w.enemies.filter(({ id, kind }) => kind !== Nest.Nest && w.tick - this.seen.get(id)! >= SKILL.react);
  }
}

class Strategist {
  private readonly policy: Policy;
  private readonly random: () => number;
  /** Whether it dodges each blow, decided once. */
  private readonly luck = new Map<string, boolean>();
  private miss = 0;
  private last: PlayerInput | null = null;
  private busyUntil = 0;
  private feeding = false;

  constructor(policy: Policy, random: () => number) {
    this.policy = policy;
    this.random = random;
  }

  input(w: World, p: Player, seq: number, noticed: readonly Enemy[]): PlayerInput {
    if (this.last && seq % SKILL.decide !== 0) return { ...this.last, seq, buttons: this.last.buttons & Btn.Fire };
    return (this.last = this.decide(w, p, seq, noticed));
  }

  private decide(w: World, p: Player, seq: number, noticed: readonly Enemy[]): PlayerInput {
    const { x, y } = p.mover;
    const input: PlayerInput = {
      seq,
      mx: 0,
      my: 0,
      ax: Math.round(x + 10),
      ay: Math.round(y),
      buttons: 0,
      crop: p.crop,
    };
    if (p.downed) return input;
    if (w.tick % 10 < SKILL.decide) this.miss = (this.random() + this.random() - 1) * SKILL.aim;

    const foes = noticed.map((e) => ({ e, d: distance(e, p.mover) }));
    this.attack(w, p, foes, input);
    // The first one with something to do decides where to go.
    const tasks = [
      () => (this.policy.careful ? this.avoid(w, p.mover, foes, input) : this.charge(p.mover, foes, input)),
      () => this.help(w, p, input),
      () => this.defend(w, p, foes, input),
      () => this.feed(w, p, input),
      () => this.collect(w, p.mover, input),
      () => this.farm(w, p, foes, input),
      () => this.breakNest(w, p, input),
      () => this.approach(p.mover, foes, input),
    ];
    tasks.some((starts) => starts());
    return input;
  }

  private dodges(blow: string): boolean {
    let lucky = this.luck.get(blow);
    if (lucky === undefined) this.luck.set(blow, (lucky = this.random() < SKILL.dodge));
    return lucky;
  }

  // ------------------------------------------------------------------ fighting

  private attack(w: World, p: Player, foes: readonly Foe[], input: PlayerInput): void {
    let target: Enemy | null = null,
      best = Infinity;
    for (const { e, d } of foes) {
      const urgency = (distance(e, { x: 0, y: 0 }) < 60 ? 70 : 0) + (e.kind === EnemyKind.Locust ? 15 : 0);
      if (d < 200 && d - urgency < best) {
        best = d - urgency;
        target = e;
      }
    }
    if (!target) return;
    this.aim(p.mover, target, input);
    input.buttons |= Btn.Fire;
    if (this.policy.shoot !== 'never' && p.mover.useCd === 0) this.shootCrop(w, p.mover, foes, target, input);
  }

  private aim(me: Point, to: Point, input: PlayerInput): void {
    const d = distance(to, me),
      a = Math.atan2(to.y - me.y, to.x - me.x) + this.miss;
    input.ax = Math.round(me.x + Math.cos(a) * d);
    input.ay = Math.round(me.y + Math.sin(a) * d);
  }

  /** Shoots the crop that does the most damage, if the policy finds it worth it. */
  private shootCrop(w: World, me: Point, foes: readonly Foe[], target: Enemy, input: PlayerInput): void {
    const price = this.price(w, foes);
    const facing = Math.atan2(target.y - me.y, target.x - me.x);
    const ahead = (e: Enemy, halfAngle: number): boolean =>
      Math.abs(angleDiff(Math.atan2(e.y - me.y, e.x - me.x), facing)) < halfAngle;
    const total = (hit: readonly Foe[], most: (d: number) => number): number =>
      sum(hit.map(({ e, d }) => Math.min(e.hp, most(d))));

    const flame = CHILI_CONE.damage + (CHILI_CONE.burnPerSec * CHILI_CONE.burnTicks) / sec(1);
    const pellets = CORN_SHOT.pellets * CORN_SHOT.damage;
    const options = [
      ...foes
        .filter(({ d }) => d <= BOMB.range)
        .map(({ e }) => ({
          crop: Crop.Pumpkin,
          at: e,
          damage: total(
            foes.filter((f) => distance(f.e, e) < BOMB.radius),
            () => BOMB.damage,
          ),
        })),
      {
        crop: Crop.Chili,
        at: target,
        damage: total(
          foes.filter(({ e, d }) => d < CHILI_CONE.range && ahead(e, CHILI_CONE.halfAngle)),
          () => flame,
        ),
      },
      {
        crop: Crop.Corn,
        at: target,
        damage: total(
          foes.filter(({ e, d }) => d < CORN_REACH && ahead(e, CORN_SHOT.spread / 2)),
          // From afar only some of the pellets hit.
          (d) => pellets * Math.min(1, CORN_WIDTH / (CORN_SHOT.spread * d)),
        ),
      },
    ];
    let best = null;
    for (const option of options) {
      const { crop, damage } = option;
      if (w.stock[crop] === 0 || damage <= WORTH[crop] * price) continue;
      if (!best || damage > best.damage) best = option;
    }
    if (!best) return;
    input.crop = best.crop;
    input.buttons |= Btn.Use;
    this.aim(me, best.at, input);
  }

  /** How much more than usual a shot must be worth now. */
  private price(w: World, foes: readonly Foe[]): number {
    if (this.policy.shoot === 'always') return 0;
    if (w.room() <= 2) return 0.4;
    const siege = foes.some(({ e }) => length(e.x, e.y) < 60);
    return this.policy.feed && secondsOfFood(w) < SHORT ? (siege ? 1.5 : 3) : siege ? 0.7 : 1;
  }

  private avoid(w: World, me: Point, foes: readonly Foe[], input: PlayerInput): boolean {
    for (const s of w.projectiles) {
      if (w.players.has(s.owner) || distance(s, me) > 55 || !this.dodges(`shot ${s.id}`)) continue;
      const v = length(s.vx, s.vy),
        side = ((me.x - s.x) * s.vy - (me.y - s.y) * s.vx) / v,
        ahead = ((me.x - s.x) * s.vx + (me.y - s.y) * s.vy) / v;
      if (ahead <= 0 || Math.abs(side) >= 14) continue;
      const k = side >= 0 ? 40 : -40;
      go(me, { x: me.x + (s.vy / v) * k, y: me.y - (s.vx / v) * k }, 0, input);
      return true;
    }
    let threat: Enemy | null = null,
      closest = 0;
    for (const { e, d } of foes) {
      const margin = d - (e.kind === EnemyKind.Pumpkin ? 60 : e.kind === EnemyKind.Chili ? 50 : 34);
      if (margin < closest) {
        closest = margin;
        threat = e;
      }
    }
    if (!threat) return false;
    // Away from it, and a little towards the centre so as not to end up against the edge.
    go(me, { x: me.x * 1.85 - threat.x, y: me.y * 1.85 - threat.y }, 0, input);
    if (WARNINGS.has(threat.state) && this.dodges(`blow ${threat.id}`)) input.buttons |= Btn.Dash;
    return true;
  }

  private charge(me: Point, foes: readonly Foe[], input: PlayerInput): boolean {
    const close = foes.filter(({ d }) => d < 120);
    return close.length > 0 && !go(me, close.reduce((a, b) => (b.d < a.d ? b : a)).e, 0, input);
  }

  private help(w: World, p: Player, input: PlayerInput): boolean {
    for (const o of w.players.values()) {
      if (!o.downed || o.absent || o === p || o.downT < SKILL.react) continue;
      if (nearest(w, o.mover) !== p) continue;
      go(p.mover, o.mover, 14, input);
      return true;
    }
    return false;
  }

  /** Half the team, or everybody when there are many, stays near the heart while something goes for it. */
  private defend(w: World, p: Player, foes: readonly Foe[], input: PlayerInput): boolean {
    const siege = foes.filter(({ e }) => e.kind === EnemyKind.Tick || length(e.x, e.y) < 70).length;
    const team = teamOf(w);
    const guard = team.indexOf(p.id) < Math.ceil(team.length / 2);
    return siege > 0 && (guard || siege > 6) && !go(p.mover, { x: 0, y: 0 }, 90, input);
  }

  private approach(me: Point, foes: readonly Foe[], input: PlayerInput): boolean {
    if (foes.length === 0 || foes.some(({ d }) => d < 200)) return false;
    return !go(me, foes.reduce((a, b) => (b.d < a.d ? b : a)).e, 150, input);
  }

  // ------------------------------------------------------------------- farming

  private feed(w: World, p: Player, input: PlayerInput): boolean {
    if (!this.policy.feed) return false;
    const [from, to] = this.policy.feed;
    const empty = sum(w.stock) === 0;
    if (this.feeding && (w.food >= to || empty)) this.feeding = false;
    if (!this.feeding && w.food < from && !empty && nearest(w, MOUTH) === p) this.feeding = !this.plantCanNotWait(w, p);
    if (!this.feeding) return false;
    // Whatever there is most of, and pumpkins before the rest: they feed the most with a single action.
    const value = CROPS.map((c, i) => c.food * Math.min(4, w.stock[i]) * (i === Crop.Pumpkin ? 1.5 : 1));
    input.buttons &= ~Btn.Use;
    input.crop = value.indexOf(Math.max(...value));
    if (go(p.mover, MOUTH, 24, input)) this.act(w, SKILL.pause / 2, input);
    return true;
  }

  private plantCanNotWait(w: World, p: Player): boolean {
    if (this.policy.harvest === 'awaken' || w.food < BEAST.foodMax / 3) return false;
    return w.plots.some(({ stage }, i) => stage === Stage.Restless && distance(PLOTS[i], p.mover) < 150);
  }

  private collect(w: World, me: Point, input: PlayerInput): boolean {
    // A full store takes nothing, and what is on the ground waits a while.
    if (w.room() === 0) return false;
    let best: Point | null = null,
      bestD = 110;
    for (const pickup of w.pickups) {
      const d = distance(pickup, me);
      if (d < bestD) {
        bestD = d;
        best = pickup;
      }
    }
    if (!best) return false;
    go(me, best, 2, input);
    return true;
  }

  private farm(w: World, p: Player, foes: readonly Foe[], input: PlayerInput): boolean {
    const { plants } = this.policy;
    if (plants.length === 0) return false;
    const team = teamOf(w);
    const turn = team.indexOf(p.id);
    const mine = ORDER.slice(
      Math.ceil((turn * ORDER.length) / team.length),
      Math.ceil(((turn + 1) * ORDER.length) / team.length),
    );
    const piling = mine.filter((i) => w.plots[i].stage >= Stage.Ripe).length > PILE;
    const planted = mine.filter((i) => w.plots[i].stage !== Stage.Empty).length;
    let best = -1,
      score = Infinity;
    for (const i of mine) {
      const { stage } = w.plots[i];
      if (stage === Stage.Growing || (stage >= Stage.Ripe && !this.takes(w, i, foes, piling))) continue;
      if (stage === Stage.Empty && planted >= HANDS) continue;
      const wait = stage === Stage.Restless ? 0 : stage === Stage.Ripe ? 40 : stage === Stage.Dry ? 60 : 75;
      const cost = wait + distance(PLOTS[i], p.mover);
      if (cost < score) {
        score = cost;
        best = i;
      }
    }
    if (best < 0) return false;
    if (w.plots[best].stage === Stage.Empty) {
      input.buttons &= ~Btn.Use;
      input.crop = plants === 'missing' ? missing(w, this.policy) : plants[(best + w.day) % plants.length];
    }
    // The key acts on the closest plot, so it has to be really close.
    if (go(p.mover, PLOTS[best], 5, input)) this.act(w, SKILL.pause, input);
    return true;
  }

  /** Whether to harvest that plant, ripe or restless, now. */
  private takes(w: World, i: number, foes: readonly Foe[], piling: boolean): boolean {
    const { harvest } = this.policy;
    const { stage, crop, t } = w.plots[i];
    const restless = stage === Stage.Restless;
    if (harvest !== 'adapt') return restless ? harvest !== 'awaken' : harvest === 'ripe';
    const { yield: units, ripe, restless: patience } = CROPS[crop];
    // With the store full a plant is one more shelf, until it is about to wake up.
    if (restless) return w.room() >= units || t > patience - sec(LAST);
    if (w.room() < units) return false;
    const wait = ripe - t;
    const dark = w.night ? foes.length > 2 * w.activePlayers() : DAY_TICKS - w.clock < wait + sec(5);
    const unarmed = w.night && sum(w.stock) < 3;
    return piling || dark || unarmed || secondsOfFood(w) * sec(1) < wait + sec(HOLD);
  }

  /** The team goes for one, the closest to all of them, and whoever gets there first breaks it. */
  private breakNest(w: World, p: Player, input: PlayerInput): boolean {
    const { nests } = this.policy;
    const shut = w.enemies.filter(canBeBroken);
    const fighting = w.enemies.length > shut.length;
    if (nests === 'never' || w.night || shut.length === 0 || fighting) return false;
    const crop = w.stock[Crop.Chili] > 0 ? Crop.Chili : Crop.Pumpkin;
    if (w.stock[crop] === 0) return false;
    const team = [...w.players.values()].filter((q) => !q.absent);
    const ready = team.every((q) => !q.downed) && sum(w.stock) >= ARMED && secondsOfFood(w) >= CALM;
    if (nests === 'spare' && !ready) return false;
    const walk = (nest: Point): number => sum(team.map((q) => distance(q.mover, nest)));
    const nest = shut.reduce((a, b) => (walk(b) < walk(a) ? b : a));
    const reach = CHILI_CONE.range - 5;
    if (!go(p.mover, nest, reach - 5, input)) return true;
    const first = team.find((q) => !q.downed && distance(q.mover, nest) <= reach);
    if (first !== p || p.mover.useCd > 0 || nest.burn > 0) return true;
    input.crop = crop;
    input.buttons |= Btn.Use;
    this.aim(p.mover, nest, input);
    return true;
  }

  private act(w: World, pause: number, input: PlayerInput): void {
    if (w.tick < this.busyUntil) return;
    input.buttons |= Btn.Interact;
    this.busyUntil = w.tick + pause;
  }
}

/** Walks to a point. True when it is already there. */
function go(from: Point, to: Point, stop: number, input: PlayerInput): boolean {
  const d = distance(from, to);
  if (d <= stop) return true;
  input.mx = Math.round(((to.x - from.x) / d) * 127);
  input.my = Math.round(((to.y - from.y) / d) * 127);
  return false;
}

/** What a unit of each crop does to the enemies, more or less. */
const HARM = { [Crop.Corn]: 28, [Crop.Chili]: 35, [Crop.Pumpkin]: 55 };
/** Life of an enemy for each point of the budget of a night, and the part of it that the crops should take. */
const LIFE_PER_COST = 24;
const CROPS_SHARE = 0.5;

/**
 * What the team will lack first, counting what already grows: food for a minute, weapons for the coming night, or what
 * breaks the nests.
 */
function missing(w: World, { nests }: Policy): CropKind {
  const units = CROPS.map(({ yield: units }, crop) => {
    const growing = w.plots.filter((plot) => plot.stage !== Stage.Empty && plot.crop === crop).length;
    return w.stock[crop] + growing * units;
  });
  const players = w.activePlayers();
  const food = (w.food + sum(CROPS.map((c, i) => c.food * units[i]))) / (FORESEEN * hunger(players));
  const life = nightBudget(w.day, players, w.difficulty) * LIFE_PER_COST * CROPS_SHARE;
  const harm = sum(units.map((n, crop) => n * HARM[crop as CropKind])) / life;
  const lack = (have: number): number => Math.max(0.05, 1 - have / 2);
  // At night, those of the next day.
  const shut = w.enemies.filter(canBeBroken).length || players;
  const keys = (units[Crop.Chili] + units[Crop.Pumpkin]) / shut;
  const breaks = (crop: number): number =>
    nests === 'never' || crop === Crop.Corn ? 0 : (NESTS.share * lack(keys)) / shut;
  const free = Math.max(1, BARN * (0.6 + 0.7 * players) - sum(units));
  const value = CROPS.map(
    (c, crop) =>
      (Math.min(free, c.yield) *
        ((lack(food) * c.food) / hunger(players) / FORESEEN +
          (lack(harm) * HARM[crop as CropKind]) / life +
          breaks(crop))) /
      // With few plots each, what is scarce is the ground; with many, the hands.
      ((c.grow * players) / PLOTS.length + sec(CARE)),
  );
  return value.indexOf(Math.max(...value)) as CropKind;
}

/** The ids of those who are connected: whoever is not has no part of the work. */
const teamOf = (w: World): number[] => [...w.players.values()].filter((p) => !p.absent).map((p) => p.id);

/** Of those standing. */
function nearest(w: World, to: Point): Player | null {
  let best: Player | null = null;
  for (const p of w.players.values())
    if (!p.absent && !p.downed && (!best || distance(p.mover, to) < distance(best.mover, to))) best = p;
  return best;
}
