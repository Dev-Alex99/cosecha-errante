import { BED_PLOTS, DT, NIGHT_TICKS, PLAYER, PLOTS, Stage, sec } from '../../config.ts';
import { Ev, NO_OWNER, type Enemy } from '../../entities.ts';
import { hypot } from '../../hypot.ts';
import { clampToArena } from '../../movement.ts';
import type { World } from '../../world.ts';
import type { BossMind, EnemyState } from '../defs.ts';
import { CHILI_CONE } from '../crops/chili.ts';
import { QUEEN, statesOf, type QueenState, type Reign } from '../enemies/queen.ts';
import { Nest, Shot } from '../ids.ts';
import { biteHeart, enter, isAtHeart, isCrowded, losesPart, moveTo, strikeAround, wearOut } from './moves.ts';
import { lay } from './queen-brood.ts';

// What both Queens do: the one of the forest and the one that ends the journey. First she eats, then she also lays nests, and
// without her gown she charges.

type State = QueenState;

/** Without her gown she goes for whoever hurt her last, always in a straight line. */
export const DASH = {
  /** Pixels per second, and how fast she goes from one charge to the next. */
  speed: 300,
  runs: 58,
  /** From the middle of her way to its sides. */
  wide: 26,
  /** How far beyond her prey she goes, and the least and the most of the whole way. */
  past: 70,
  least: 130,
  most: 320,
  /** Life that each ripe plant in her way gives back, as a part of all that she has. */
  heals: 0.03,
  /**
   * What it does to her to run into an awakened plant, which stops her dead. She loses twice as much, 52, because by then
   * she is stuck: see `frail` in her states.
   */
  crash: 26,
  /** Ticks from the end of one to the warning of the next. */
  rests: sec(1.6),
} as const;

const canEat = ({ stage }: { stage: number }): boolean => stage === Stage.Ripe || stage === Stage.Restless;

/** The next one she goes for, or -1: the closest of the bed that has the most, unless another is much nearer. */
export function tastiest({ plots }: Pick<World, 'plots'>, { x, y }: { x: number; y: number }): number {
  let best = -1,
    most = -Infinity;
  for (let bed = 0; bed < plots.length; bed += BED_PLOTS) {
    let count = 0,
      first = -1,
      near = Infinity;
    for (let i = bed; i < bed + BED_PLOTS; i++) {
      if (!canEat(plots[i])) continue;
      count++;
      const d = hypot(PLOTS[i].x - x, PLOTS[i].y - y);
      if (d < near) [near, first] = [d, i];
    }
    const worth = count * QUEEN.lure - near;
    if (worth > most) [most, best] = [worth, first];
  }
  return best;
}

/** Whether she has that plot under her jaws. */
const isAt = ({ x, y }: Enemy, plot: number): boolean =>
  hypot(PLOTS[plot].x - x, PLOTS[plot].y - QUEEN.behind - y) <= QUEEN.reach;

/** She burns, and somebody has set her on fire. */
const isLit = (e: Enemy): boolean => e.burn > 0 && e.lastHitBy !== NO_OWNER;

/** That part of all her life. */
const gets = (e: Enemy, part: number): void => void (e.hp = Math.min(e.maxHp, e.hp + part * e.maxHp));

/** What she eats is gone, and gives her that part of her life. */
function devour(w: World, e: Enemy, i: number, heals: number): void {
  const plot = w.plots[i];
  Object.assign(plot, { stage: Stage.Empty, t: 0 });
  w.emit(Ev.Eaten, PLOTS[i].x, PLOTS[i].y, plot.crop);
  gets(e, heals);
}

function eat(w: World, e: Enemy<State>, lasts: number, heals: number, done: boolean): void {
  const at = w.plots.findIndex((plot, i) => canEat(plot) && isAt(e, i));
  // Somebody took it from her mouth, or it woke up in it.
  if (at < 0 || done) return enter(e, 'reel');
  if (e.age < lasts) return;
  devour(w, e, at, heals);
  enter(e, 'swallow');
}

/** Whoever hurt her last, so that somebody can call her on purpose. If they are down, whoever is closest. */
function preyOf(w: World, e: Enemy): { x: number; y: number } | null {
  const by = w.players.get(e.lastHitBy);
  if (by && !by.downed && !by.absent) return by.mover;
  return w.nearestPlayer(e.x, e.y).p?.mover ?? null;
}

/** She decides where she goes, and it is told on the ground. */
function takeAim(w: World, e: Enemy<State>, prey: { x: number; y: number }, lasts: number): void {
  const dx = prey.x - e.x,
    dy = prey.y - e.y,
    d = hypot(dx, dy) || 1;
  const long = Math.min(DASH.most, Math.max(DASH.least, d + DASH.past)) / d;
  const end = { x: e.x + dx * long, y: e.y + dy * long };
  clampToArena(end, 24);
  Object.assign(e, { dx: end.x, dy: end.y });
  w.launch({ kind: Shot.Rush, owner: NO_OWNER, ...end, vx: 0, vy: 0, life: lasts, damage: 0, hits: 1 });
  enter(e, 'aim');
}

/** One tick of it. False when she has got to the end, or something has stopped her. */
function dash(w: World, e: Enemy<State>, { radius, rams }: Reign, rage: number): boolean {
  const dx = e.dx - e.x,
    dy = e.dy - e.y,
    d = hypot(dx, dy),
    part = Math.min(1, (DASH.speed * DT) / (d || 1));
  e.x += dx * part;
  e.y += dy * part;
  for (let i = 0; i < w.plots.length; i++) {
    if (hypot(PLOTS[i].x - e.x, PLOTS[i].y - e.y) >= DASH.wide) continue;
    // The ripe ones she swallows as she goes. Those that are about to wake up do it now, and stand in her way.
    if (w.plots[i].stage === Stage.Ripe) devour(w, e, i, DASH.heals);
    else if (w.plots[i].stage === Stage.Restless) w.scald(i);
  }
  for (const o of w.targets()) {
    const def = w.defOf(o);
    if (hypot(o.x - e.x, o.y - e.y) >= DASH.wide + def.radius) continue;
    // Her own nests break under her, before anybody comes out.
    if (o.kind === Nest.Brood) w.killEnemy(o);
    if (def.family !== 'awakened') continue;
    enter(e, 'stuck');
    w.hurtEnemy(o, QUEEN.crushes * rage, dx, dy, 160, NO_OWNER);
    w.trample(e, DASH.crash, -dx, -dy, 0);
    return false;
  }
  let caught = false;
  for (const p of w.players.values()) {
    const { hp } = p;
    if (hypot(p.mover.x - e.x, p.mover.y - e.y) < radius + PLAYER.radius) w.hurtPlayer(p, rams);
    if (p.hp < hp) caught = true;
  }
  if (caught) enter(e, 'skid');
  return !caught && part < 1;
}

export function queenMind(reign: Reign): BossMind<State> {
  const { steps, aims, chain, mends } = reign,
    parts = steps.map(([part]) => part);
  const states = statesOf(aims),
    lasts = (state: State): number => (states[state] as EnemyState).ticks ?? 0;

  const isDone = ({ clock, overtime }: World): boolean => clock >= NIGHT_TICKS && overtime >= reign.patience;
  /** Times what her blows do. */
  const rage = ({ overtime }: World): number => 1 + Math.max(0, overtime - reign.patience) / QUEEN.rages;

  /** `brood` counts the steps she has gone down and, without her gown, also the charges of a chain. */
  const isBare = ({ brood }: Enemy): boolean => brood >= steps.length;

  function hide(e: Enemy<State>): void {
    if (!losesPart(e, parts)) return;
    Object.assign(e, { dx: 0, dy: 0 });
    enter(e, steps[e.brood - 1][1]);
  }

  /** She has got to the end of a charge and hit nobody. */
  function arrive(w: World, e: Enemy<State>): void {
    const prey = preyOf(w, e);
    e.brood++;
    if (prey && e.brood < steps.length + chain) return takeAim(w, e, prey, lasts('aim'));
    enter(e, 'stuck');
  }

  function chargeAround(w: World, e: Enemy<State>): void {
    if (e.state === 'charge') {
      if (!dash(w, e, reign, rage(w)) && e.state === 'charge') arrive(w, e);
      return;
    }
    if (e.age < lasts(e.state)) return;
    switch (e.state) {
      case 'aim':
        return enter(e, 'charge');
      case 'gnash':
        biteHeart(w, e, reign.bite * rage(w));
        // Now she can charge again.
        Object.assign(e, { dx: 0, dy: 0, cooldown: QUEEN.chews });
        return enter(e, 'rend');
      case 'run':
        break;
      default:
        if (e.state === 'stuck' || e.state === 'skid') Object.assign(e, { brood: steps.length, cooldown: DASH.rests });
        enter(e, 'run');
    }
    const prey = preyOf(w, e);
    // Once the night is over she goes to the heart after each charge, whoever calls her, and in the end she stays there.
    const owes = isDone(w) && (e.dx !== 0 || e.dy !== 0 || rage(w) >= 2);
    if (prey && !owes) {
      if (e.cooldown === 0) return takeAim(w, e, prey, lasts('aim'));
    }
    if (!isAtHeart(w, e)) moveTo(w, e, 0, 0, DASH.runs);
    else if (e.cooldown === 0) enter(e, 'gnash');
  }

  /** Whoever hurts her keeps her from mending, also with fire: her gown is of paper. */
  function bother(e: Enemy<State>, damage: number): void {
    if (e.state === 'mend') {
      e.alone = 0;
      enter(e, 'torn');
    } else if (mends) e.alone = Math.max(0, e.alone - (damage / e.maxHp / mends.minds) * mends.alone);
  }

  return {
    struck(e, damage, by) {
      if (by === NO_OWNER) wearOut(e, damage, parts[e.brood]);
      else bother(e, damage);
      if (e.state === 'eat' && damage > QUEEN.grip) enter(e, 'reel');
      hide(e);
    },
    think(w, e) {
      const isAway = e.state === 'dive' || e.state === 'climb';
      // Fire takes life without a blow.
      if (!isAway) hide(e);
      if (isBare(e)) return chargeAround(w, e);
      if (e.state === 'dive') {
        // Where she comes back is known as soon as she hides.
        if (e.dx === 0 && e.dy === 0) {
          const { x, y } = w.edge();
          Object.assign(e, { dx: x, dy: y });
          w.emit(Ev.Assault, x, y, e.kind);
        }
        if (e.age < lasts('dive')) return;
        enter(e, 'climb');
        Object.assign(e, { x: e.dx, y: e.dy, dx: 0, dy: 0 });
      }
      // Until she lays the next one.
      else if (e.dx > 0) e.dx--;
      // While nobody can reach her, nobody leaves her alone.
      if (!isAway && mends) e.alone = Math.min(e.alone + 1, mends.alone);
      // However long she has waited, while she burns she never gets to the end of it.
      if (isLit(e)) bother(e, CHILI_CONE.burnPerSec * DT);
      if (e.state === 'eat') return eat(w, e, lasts('eat'), reign.heals, isDone(w));
      if (e.age < lasts(e.state)) return;
      switch (e.state) {
        case 'raise':
          enter(e, 'slam');
          e.cooldown = sec(2.5);
          w.emit(Ev.Slam, e.x, e.y, 1);
          strikeAround(w, e, QUEEN.slam);
          for (const o of w.targets())
            if (w.defOf(o).family === 'awakened' && hypot(o.x - e.x, o.y - e.y) < QUEEN.slam + w.defOf(o).radius)
              w.hurtEnemy(o, QUEEN.crushes * rage(w), o.x - e.x, o.y - e.y, 160, NO_OWNER);
          return;
        case 'gape':
          enter(e, 'bite');
          e.cooldown = QUEEN.chews;
          return biteHeart(w, e, reign.bite * rage(w));
        case 'mend':
          gets(e, mends!.part);
          e.alone = 0;
          // Of the parts of her life, those that she gets back she has to lose again.
          e.brood = parts.filter((left) => e.hp <= left * e.maxHp).length;
          break;
        case 'lay':
          e.dx = QUEEN.lays;
          // On the side of the heart, where it can be seen and nothing covers it.
          lay(w, e.x + (e.x > 0 ? -QUEEN.beside : QUEEN.beside), e.y + 8);
      }
      if (e.state !== 'walk') enter(e, 'walk');
      if (mends && e.hp < e.maxHp && e.alone >= mends.alone) return enter(e, 'mend');
      const plot = isDone(w) ? -1 : tastiest(w, e);
      // Once she has lost her patience, nobody stops her.
      if (e.cooldown === 0 && !isDone(w) && isCrowded(w, e, QUEEN.near)) return enter(e, 'raise');
      if (e.brood > 0 && e.dx === 0) return enter(e, 'lay');
      if (plot < 0) {
        if (!isAtHeart(w, e)) moveTo(w, e, 0, 0);
        else if (e.cooldown === 0) enter(e, 'gape');
        return;
      }
      const { x, y } = PLOTS[plot];
      if (!isAt(e, plot)) moveTo(w, e, x, y - QUEEN.behind);
      else enter(e, 'eat');
    },
  };
}
