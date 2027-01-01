import {
  BEAST,
  Btn,
  CHILI_CONE,
  CORN_SHOT,
  Crop,
  EnemyKind,
  LAST_NIGHT,
  Leg,
  MOUTH,
  PLOTS,
  Stage,
  WAY,
  angleDiff,
  computeStats,
  isInTears,
  isStop,
  nearestPlot,
  sec,
  type CropKind,
  type Enemy,
  type Player,
  type PlayerInput,
  type World,
} from '../src/index.ts';
import { isRow, rows, throws } from './crafty.ts';
import { Errand, isLingering } from './errand.ts';
import { takes } from './harvest.ts';
import { isTreat, meal, missing, secondsOfFood, sum } from './larder.ts';
import {
  berth,
  burns,
  dangerAt,
  fearsFire,
  hurts,
  isBoss,
  isDeaf,
  savedFrom,
  toFight,
  urgencyOf,
  widthOf,
} from './bosses.ts';
import { flamesFor, hasCrust, isCold, isEmber, outOf } from './ember.ts';
import { THAW, isHunger, isWarming, shelter } from './hunger.ts';
import { WATERED, canCry, drought, dryUnder, held, soaked, inReach } from './onions.ts';
import { laidNest, shutNest, type Opening } from './openings.ts';
import { Charges, isInTheWay, outOfWay } from './queen.ts';
import { keepSilent, sing } from './singing.ts';
import { DRY, EMPTY, ORDER, distance, feederOf, go, length, nearest, teamOf, thirst, type Point } from './ground.ts';
import type { Policy } from './strategies.ts';

/** What a person of average skill does worse than a machine. */
export const SKILL = {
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
/** Plants waiting for one player over which some of them would wake up. */
const PILE = 3;
/** Damage each crop must do to be worth it. */
const WORTH = { [Crop.Corn]: 24, [Crop.Chili]: 38, [Crop.Pumpkin]: 70, [Crop.Onion]: 60 };
/** Radians to each side that each shot takes, with what they miss by. */
const WIDE = {
  [Crop.Corn]: CORN_SHOT.spread / 2 + 0.14,
  [Crop.Chili]: CHILI_CONE.halfAngle + 0.14,
  [Crop.Pumpkin]: 0.5,
  [Crop.Onion]: 0.5,
};
/** The two of the Rescoldo whose blow has a safe place inside. */
const isRing = (state: string): boolean => state === 'second' || state === 'third';
/** Farthest it shoots corn. */
const CORN_REACH = 170;

interface Foe {
  e: Enemy;
  d: number;
}

/** The states in which an enemy is about to do something. */
const WARNINGS: ReadonlySet<string> = new Set(['warn', 'brace', 'raise', 'eat']);

export class Strategist {
  private readonly policy: Policy;
  private readonly random: () => number;
  /** Whether it dodges each blow, decided once. */
  private readonly luck = new Map<string, boolean>();
  private miss = 0;
  private last: PlayerInput | null = null;
  private busyUntil = 0;
  private feeding = false;
  private readonly errand = new Errand();
  private readonly charges = new Charges();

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

    const foes = toFight(w, noticed, this.policy).map((e) => ({ e, d: distance(e, p.mover) }));
    if (this.policy.sings === 'always' && sing(w, p, this.policy, foes, input)) return input;
    this.attack(w, p, foes, input);
    this.cry(w, p, input);
    this.work(w, p, foes, noticed, input);
    keepSilent(w, p, this.policy, foes, input);
    return input;
  }

  /** The first of these with something to do decides where to go. */
  private work(w: World, p: Player, foes: readonly Foe[], noticed: readonly Enemy[], input: PlayerInput): boolean {
    return (
      (this.policy.careful ? this.avoid(w, p.mover, foes, input) : this.charge(p.mover, foes, input)) ||
      this.help(w, p, input) ||
      this.heat(w, p, foes, input) ||
      (this.policy.melts && shelter(w, p, input)) ||
      this.open(p, laidNest(w, p, this.policy, noticed), input) ||
      this.defend(w, p, foes, input) ||
      this.feed(w, p, foes, input) ||
      this.handOver(w, p, input) ||
      this.linger(w, p, input) ||
      this.collect(w, p.mover, input) ||
      sing(w, p, this.policy, foes, input) ||
      this.farm(w, p, foes, input) ||
      this.open(p, shutNest(w, this.policy), input) ||
      this.approach(p.mover, foes, input)
    );
  }

  private dodges(blow: string): boolean {
    let lucky = this.luck.get(blow);
    if (lucky === undefined) this.luck.set(blow, (lucky = this.random() < SKILL.dodge));
    return lucky;
  }

  // ------------------------------------------------------------------ fighting

  private attack(w: World, p: Player, foes: readonly Foe[], input: PlayerInput): void {
    if (!this.policy.fights && w.enemies.some(isBoss)) return;
    let target: Enemy | null = null,
      best = Infinity;
    const flames = this.flames(w);
    for (const { e, d } of foes) {
      if (isDeaf(e) && !(flames && fearsFire(e) && d < 100)) continue;
      if (!this.policy.crossfire && isInTheWay(w, p.mover, e, SKILL.aim)) continue;
      const urgency =
        (distance(e, { x: 0, y: 0 }) < 60 ? 70 : 0) + (e.kind === EnemyKind.Locust ? 15 : 0) + urgencyOf(e);
      if (d < 200 && d - urgency < best) {
        best = d - urgency;
        target = e;
      }
    }
    if (!target || (this.policy.spares && this.isCalm(w, target))) return;
    this.aim(p.mover, target, input);
    input.buttons |= Btn.Fire;
    if (this.policy.shoot !== 'never' && p.mover.useCd === 0) this.shootCrop(w, p, foes, target, input);
  }

  /** An onion for what is dry, if it waters and there was nothing better to shoot. */
  private cry(w: World, p: Player, input: PlayerInput): void {
    const at = p.mover.useCd === 0 && this.policy.waters && !(input.buttons & Btn.Use) ? drought(w, p) : null;
    if (!at) return;
    input.crop = Crop.Onion;
    input.buttons |= Btn.Use;
    this.aim(p.mover, at, input);
  }

  /** Of the last night: with these few alive no other assault comes before its time, and none is at the heart. */
  private isCalm(w: World, target: Enemy): boolean {
    const few = w.enemies.length <= (LAST_NIGHT.clear + 1) * w.activePlayers();
    return w.leg === Leg.LastNight && few && distance(target, { x: 0, y: 0 }) > 60;
  }

  private aim(me: Point, to: Point, input: PlayerInput): void {
    const d = distance(to, me),
      a = Math.atan2(to.y - me.y, to.x - me.x) + this.miss;
    input.ax = Math.round(me.x + Math.cos(a) * d);
    input.ay = Math.round(me.y + Math.sin(a) * d);
  }

  /** Shoots the crop that does the most damage, if the policy finds it worth it. */
  private shootCrop(w: World, p: Player, foes: readonly Foe[], target: Enemy, input: PlayerInput): void {
    const { mover: me, upgrades } = p;
    const stats = computeStats(upgrades, p.guest),
      { flameDamage, burnTicks } = stats;
    const price = this.price(w, foes);
    const facing = Math.atan2(target.y - me.y, target.x - me.x);
    const ahead = (e: Enemy, halfAngle: number, to = facing): boolean =>
      Math.abs(angleDiff(Math.atan2(e.y - me.y, e.x - me.x), to)) < halfAngle;
    const crust = this.policy.keepsFlames && w.enemies.find(hasCrust),
      kept = this.policy.keepsFlames ? flamesFor(w) : 0;
    /** Slow fire goes to whoever does not burn yet, as soon as they are within reach. The usual one, to the nearest danger. */
    const lights = flameDamage < CHILI_CONE.damage ? foes.filter(({ e, d }) => d < CHILI_CONE.range && !e.embers) : [];
    const total = (crop: CropKind, hit: readonly Foe[], most: (foe: Foe) => number): number =>
      sum(hit.map((foe) => Math.min(foe.e.hp, most(foe)) + savedFrom(foe.e, crop)));

    // Over the embers that somebody already has, a flame only starts again.
    const fire = (e: Enemy): number => (CHILI_CONE.burnPerSec * (burnTicks - (e.embers ? e.burn : 0))) / sec(1);
    const options = [
      ...throws(w, me, foes, stats).map(({ at, hit, sure, chipped }) => ({
        crop: Crop.Pumpkin,
        at,
        damage:
          sure * total(Crop.Pumpkin, hit, ({ e }) => Math.min(hurts(e, stats.bombDamage), Math.max(0, e.hp - chipped))),
      })),
      ...foes.filter(inReach).map(({ e }) => {
        const hit = foes.filter((f) => isInTears(e, f.e)),
          rain = stats.tearWater > 1 ? WATERED * dryUnder(w, e) : 0;
        return { crop: Crop.Onion, at: e, damage: total(Crop.Onion, hit, soaked) + sum(hit.map(held)) + rain };
      }),
      ...(crust ? [crust] : lights.length > 0 ? lights.map(({ e }) => e) : [target]).map((at) => ({
        crop: Crop.Chili,
        at,
        damage: total(
          Crop.Chili,
          foes.filter(
            ({ e, d }) => d < CHILI_CONE.range && ahead(e, CHILI_CONE.halfAngle, Math.atan2(at.y - me.y, at.x - me.x)),
          ),
          ({ e }) => hurts(e, flameDamage) + fire(e),
        ),
      })),
      ...(isRow(stats) ? rows(foes, stats, CORN_REACH) : []).map((row) => ({ crop: Crop.Corn, ...row })),
      {
        crop: Crop.Corn,
        at: target,
        damage: total(
          Crop.Corn,
          foes.filter(({ e, d }) => !isRow(stats) && d < CORN_REACH && ahead(e, CORN_SHOT.spread / 2)),
          // From afar only some of the pellets hit.
          ({ e, d }) =>
            CORN_SHOT.pellets * hurts(e, CORN_SHOT.damage) * Math.min(1, widthOf(e) / (CORN_SHOT.spread * d)),
        ),
      },
    ];
    const boss = this.policy.drowns && w.stock[Crop.Onion] > 0 && foes.filter(canCry(w)).find(({ e }) => isBoss(e));
    if (boss) {
      input.crop = Crop.Onion;
      input.buttons |= Btn.Use;
      this.aim(me, boss.e, input);
      return;
    }
    let best = null;
    for (const option of options) {
      const { crop, damage } = option;
      if (crop === Crop.Chili && w.stock[crop] <= kept && !(crust && isCold(crust))) continue;
      if (w.stock[crop] === 0 || damage <= WORTH[crop] * price) continue;
      if (!this.policy.crossfire && isInTheWay(w, me, option.at, WIDE[crop])) continue;
      if (crop === Crop.Chili && (this.policy.gives === 'chili' || !this.policy.flames)) continue;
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
      // The lava stays where it is.
      if ((s.vx === 0 && s.vy === 0) || w.players.has(s.owner) || distance(s, me) > 55 || !this.dodges(`shot ${s.id}`))
        continue;
      const v = length(s.vx, s.vy),
        side = ((me.x - s.x) * s.vy - (me.y - s.y) * s.vx) / v,
        ahead = ((me.x - s.x) * s.vx + (me.y - s.y) * s.vy) / v;
      if (ahead <= 0 || Math.abs(side) >= 14) continue;
      const k = side >= 0 ? 40 : -40;
      go(me, { x: me.x + (s.vy / v) * k, y: me.y - (s.vx / v) * k }, 0, input);
      return true;
    }
    const aside = this.policy.sidesteps ? outOfWay(w, me, 14) : null;
    if (aside && this.dodges(`charge ${this.charges.now(w)}`)) {
      go(me, aside, 0, input);
      return true;
    }
    const under = dangerAt(w, me, 8);
    if (under && burns(under, sec(1))) {
      go(me, outOf(under, me), 0, input);
      return true;
    }
    let threat: Enemy | null = null,
      closest = 0;
    for (const { e, d } of foes) {
      const safe = berth(e, d),
        margin = -Math.abs(d - safe);
      if ((d < safe || isRing(e.state)) && margin < closest) {
        closest = margin;
        threat = e;
      }
    }
    if (!threat) return false;
    if (berth(threat, distance(threat, me)) < distance(threat, me)) return !go(me, threat, 0, input);
    // Away from it, and a little towards the centre so as not to end up against the edge.
    go(me, { x: me.x * 1.85 - threat.x, y: me.y * 1.85 - threat.y }, 0, input);
    if (WARNINGS.has(threat.state) && this.dodges(`blow ${threat.id}`)) input.buttons |= Btn.Dash;
    return true;
  }

  /** Of what there is to shoot, whether there is chilli. */
  private flames(w: World): boolean {
    return (
      w.stock[Crop.Chili] > 0 && this.policy.shoot !== 'never' && this.policy.flames && this.policy.gives !== 'chili'
    );
  }

  /** Whoever is closest gets the cold crust of the Rescoldo red hot. */
  private heat(w: World, p: Player, foes: readonly Foe[], input: PlayerInput): boolean {
    const cold = this.flames(w) && foes.find(({ e }) => isCold(e));
    // The rest stop a little further than their flame gets, and wait for it to come closer.
    const stop = CHILI_CONE.range + (this.policy.keepsFlames ? -6 : 10);
    return cold ? nearest(w, cold.e) === p && !go(p.mover, cold.e, stop, input) : false;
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
    // Two of the bosses stay there for as long as they live, and meanwhile somebody has to look after the rest.
    const siege = foes.filter(
      ({ e }) => e.kind === EnemyKind.Tick || (length(e.x, e.y) < 70 && !isEmber(e) && !isHunger(e)),
    ).length;
    const team = teamOf(w);
    const guard = team.indexOf(p.id) < Math.ceil(team.length / 2);
    return siege > 0 && (guard || siege > 6) && !go(p.mover, { x: 0, y: 0 }, 90, input);
  }

  private approach(me: Point, foes: readonly Foe[], input: PlayerInput): boolean {
    if (foes.length === 0 || foes.some(({ d }) => d < 200)) return false;
    return !go(me, foes.reduce((a, b) => (b.d < a.d ? b : a)).e, 150, input);
  }

  // ------------------------------------------------------------------- farming

  private feed(w: World, p: Player, foes: readonly Foe[], input: PlayerInput): boolean {
    if (!this.policy.feed) return false;
    const [from, to] = w.leg === Leg.Road ? this.policy.feed : this.policy.rests;
    const crop = meal(w, this.policy, foes.length > 0);
    const iced = this.policy.melts && isWarming(w);
    if (this.feeding && ((w.food >= to && !iced) || crop === null)) this.feeding = false;
    const wants = iced || w.food < from || (w.food < to && crop !== null && isTreat(w, this.policy, crop));
    if (!this.feeding && wants && crop !== null && feederOf(w, crop) === p) this.feeding = !this.plantCanNotWait(w, p);
    if (!this.feeding || crop === null) return false;
    input.buttons &= ~Btn.Use;
    input.crop = crop;
    // At a plot the key does what there is to do there.
    const reach = w.statsOf(p.id).mouthReach,
      throws = reach > MOUTH.r && nearestPlot(w.plots, p.mover.x, p.mover.y) < 0;
    if (go(p.mover, MOUTH, throws ? reach - 10 : 24, input)) this.act(w, SKILL.pause / 2, input);
    return true;
  }

  private handOver(w: World, p: Player, input: PlayerInput): boolean {
    const crop = this.errand.takes(w, this.policy.village, nearest(w, Errand.door(w)) === p);
    if (crop === null) return false;
    input.buttons &= ~Btn.Use;
    input.crop = crop;
    if (go(p.mover, Errand.door(w), 12, input)) this.act(w, SKILL.pause / 2, input);
    return true;
  }

  private linger(w: World, p: Player, input: PlayerInput): boolean {
    if (!isLingering(w, this.policy)) return false;
    input.buttons &= ~Btn.Use;
    go(p.mover, WAY.to, 12, input);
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
      bestD = Infinity;
    for (const pickup of w.pickups) {
      const d = distance(pickup, me);
      // At the village there is time to go for what a boss left, wherever it is.
      if (d < bestD && (d < 110 || (pickup.stays && isStop(w)))) {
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
    const open = ORDER.filter((i) => i < w.plots.length);
    const mine = open.slice(
      Math.ceil((turn * open.length) / team.length),
      Math.ceil(((turn + 1) * open.length) / team.length),
    );
    const piling = mine.filter((i) => w.plots[i].stage >= Stage.Ripe).length > PILE;
    const planted = mine.filter((i) => w.plots[i].stage !== Stage.Empty).length;
    let best = -1,
      score = Infinity;
    for (const i of mine) {
      const { stage, frozen } = w.plots[i],
        doomed = dangerAt(w, PLOTS[i]);
      if (frozen) {
        const cost = THAW + distance(PLOTS[i], p.mover);
        if (this.policy.melts && !doomed && cost < score) [score, best] = [cost, i];
        continue;
      }
      if (
        stage === Stage.Growing ||
        (stage === Stage.Dry && !this.policy.waters) ||
        (stage >= Stage.Ripe && !takes(w, p, i, this.policy, { foes: foes.length, piling, lost: doomed !== undefined }))
      )
        continue;
      if (doomed && (burns(doomed) || stage < Stage.Ripe)) continue;
      if (stage === Stage.Empty && planted >= HANDS) continue;
      const dry = planted < HANDS ? thirst(w, i) : DRY;
      const wait = stage === Stage.Restless ? 0 : stage === Stage.Ripe ? 40 : stage === Stage.Dry ? dry : EMPTY;
      const cost = (doomed ? -80 : wait) + distance(PLOTS[i], p.mover);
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

  /** Goes to that nest, and the first of them to arrive breaks it. */
  private open(p: Player, opening: Opening | null, input: PlayerInput): boolean {
    if (!opening) return false;
    const { nest, crop, team } = opening,
      reach = CHILI_CONE.range - 5;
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
